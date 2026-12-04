import fs from 'fs';
import path from 'path';
import { config } from '../config.js';

export interface PlaywrightBootstrapResult {
  liAt: string;
  jsessionId?: string;
  userAgent?: string;
  mode: 'playwright_headless' | 'playwright_interactive';
}

interface PlaywrightCookie {
  name: string;
  value: string;
  domain: string;
}

interface PlaywrightPage {
  goto: (url: string, options?: { waitUntil?: string; timeout?: number }) => Promise<unknown>;
  evaluate: <T, A = void>(fn: (arg: A) => T | Promise<T>, arg?: A) => Promise<T>;
  isClosed: () => boolean;
}

export interface HeadlessVoyagerBundle {
  liAt: string;
  jsessionId: string;
  meStatus: number;
  mePayload?: Record<string, unknown>;
  dashStatus?: number;
  dashPayload?: Record<string, unknown>;
  skillsPayload?: Record<string, unknown>;
  warnings: string[];
}

interface PlaywrightContext {
  cookies: (urls?: string | string[]) => Promise<PlaywrightCookie[]>;
  pages: () => PlaywrightPage[];
  newPage: () => Promise<PlaywrightPage>;
  close: () => Promise<void>;
}

interface PlaywrightChromium {
  launchPersistentContext: (
    userDataDir: string,
    options?: {
      headless?: boolean;
      channel?: string;
      args?: string[];
      viewport?: { width: number; height: number } | null;
    }
  ) => Promise<PlaywrightContext>;
}

interface PlaywrightModule {
  chromium?: PlaywrightChromium;
}

function stripQuotes(value: string): string {
  return value.trim().replace(/^["']+|["']+$/g, '');
}

function isEnabled(flag: string | undefined, defaultValue: boolean): boolean {
  if (!flag || !flag.trim()) return defaultValue;
  const normalized = flag.trim().toLowerCase();
  return normalized !== 'false' && normalized !== '0' && normalized !== 'no';
}

function loadPlaywrightDynamically(): PlaywrightModule | undefined {
  const searchPaths = [
    process.cwd(),
    __dirname,
    path.resolve(__dirname, '..'),
    path.resolve(__dirname, '..', '..'),
    path.resolve(__dirname, '..', '..', 'playwright'),
    path.resolve(__dirname, '..', '..', '..', 'mcp', 'servers', 'playwright'),
    path.resolve(process.cwd(), 'mcp', 'servers', 'playwright'),
  ];

  const moduleNames = ['playwright', 'playwright-core'];
  for (const modName of moduleNames) {
    try {
      const resolved = require.resolve(modName, { paths: searchPaths });
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const loaded = require(resolved) as PlaywrightModule;
      if (loaded?.chromium) return loaded;
    } catch {
      // Try next candidate
    }
  }
  return undefined;
}

async function launchPersistentBrowser(
  chromium: PlaywrightChromium,
  userDataDir: string,
  headless: boolean
): Promise<PlaywrightContext> {
  if (!fs.existsSync(userDataDir)) {
    fs.mkdirSync(userDataDir, { recursive: true });
  }

  const baseOptions = {
    headless,
    args: ['--disable-blink-features=AutomationControlled', '--no-first-run', '--no-default-browser-check'],
    viewport: headless ? { width: 1280, height: 800 } : null,
  };

  const preferredChannel = (process.env.PLAYWRIGHT_CHANNEL || '').trim().toLowerCase();
  const attempts: Array<{ channel?: string }> = [];
  if (preferredChannel && preferredChannel !== 'chromium') {
    attempts.push({ channel: preferredChannel });
  }
  for (const ch of ['chrome', 'msedge']) {
    if (!attempts.some((a) => a.channel === ch)) {
      attempts.push({ channel: ch });
    }
  }
  attempts.push({});

  let lastErr: unknown;
  for (const attempt of attempts) {
    try {
      return await chromium.launchPersistentContext(userDataDir, {
        ...baseOptions,
        ...(attempt.channel ? { channel: attempt.channel } : {}),
      });
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr instanceof Error
    ? lastErr
    : new Error('Unable to launch Playwright browser context (bundled Chromium, Edge, and Chrome all failed).');
}

async function extractSessionFromContext(
  context: PlaywrightContext
): Promise<{ liAt?: string; jsessionId?: string; userAgent?: string }> {
  const allCookies = await context.cookies();
  const cookies = allCookies.filter((c) => typeof c.domain === 'string' && c.domain.toLowerCase().includes('linkedin.com'));
  const liAtCookie = cookies.find((c) => c.name === 'li_at' && c.value);
  if (!liAtCookie?.value) {
    return {};
  }

  const jsessionCookie = cookies.find((c) => c.name === 'JSESSIONID' && c.value);
  let userAgent: string | undefined;

  try {
    const pages = context.pages();
    const page = pages.length > 0 ? pages[0] : await context.newPage();
    userAgent = await page.evaluate(() => navigator.userAgent);
  } catch {
    // Fallback to configured userAgent
  }

  return {
    liAt: stripQuotes(liAtCookie.value),
    jsessionId: jsessionCookie?.value ? stripQuotes(jsessionCookie.value) : undefined,
    userAgent,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function bootstrapLinkedInSessionViaPlaywright(): Promise<PlaywrightBootstrapResult | undefined> {
  if (!isEnabled(config.LINKEDIN_PLAYWRIGHT_BOOTSTRAP, true)) {
    return undefined;
  }

  const pw = loadPlaywrightDynamically();
  if (!pw?.chromium) {
    process.stderr.write(
      '[mcp-linkedin:bootstrap] Playwright runtime not found; skipping headless browser bootstrap.\n'
    );
    return undefined;
  }

  const profileDir = config.LINKEDIN_USER_DATA_DIR || path.join(config.LINKEDIN_DATA_DIR, 'browser-profile');

  // Phase 1: Fast headless check against persistent browser profile (zero visible window)
  let headlessContext: PlaywrightContext | undefined;
  try {
    headlessContext = await launchPersistentBrowser(pw.chromium, profileDir, true);
    const extracted = await extractSessionFromContext(headlessContext);
    if (extracted.liAt) {
      process.stderr.write(
        '[mcp-linkedin:bootstrap] Captured LinkedIn session via Playwright headless persistent profile.\n'
      );
      return {
        liAt: extracted.liAt,
        jsessionId: extracted.jsessionId,
        userAgent: extracted.userAgent,
        mode: 'playwright_headless',
      };
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(`[mcp-linkedin:bootstrap] Headless check skipped: ${msg}\n`);
  } finally {
    if (headlessContext) {
      try {
        await headlessContext.close();
      } catch {
        // Ignore close errors
      }
    }
  }

  // Phase 2: One-time interactive sign-in if the persistent profile has never logged into LinkedIn
  if (!isEnabled(config.LINKEDIN_PLAYWRIGHT_INTERACTIVE, true)) {
    return undefined;
  }

  let interactiveContext: PlaywrightContext | undefined;
  try {
    process.stderr.write(
      '[mcp-linkedin:bootstrap] No saved LinkedIn session in persistent profile. Opening one-time login window...\n'
    );
    interactiveContext = await launchPersistentBrowser(pw.chromium, profileDir, false);
    const pages = interactiveContext.pages();
    const page = pages.length > 0 ? pages[0] : await interactiveContext.newPage();
    await page.goto('https://www.linkedin.com/login', { waitUntil: 'domcontentloaded', timeout: 30000 });

    const deadline = Date.now() + Math.max(15000, config.LINKEDIN_PLAYWRIGHT_LOGIN_TIMEOUT_MS);
    while (Date.now() < deadline) {
      if (page.isClosed() && interactiveContext.pages().length === 0) {
        break;
      }

      const extracted = await extractSessionFromContext(interactiveContext);
      if (extracted.liAt) {
        process.stderr.write(
          '[mcp-linkedin:bootstrap] LinkedIn login detected; session saved for future headless/HTTP calls.\n'
        );
        return {
          liAt: extracted.liAt,
          jsessionId: extracted.jsessionId,
          userAgent: extracted.userAgent,
          mode: 'playwright_interactive',
        };
      }

      await sleep(1000);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(`[mcp-linkedin:bootstrap] Interactive login window aborted: ${msg}\n`);
  } finally {
    if (interactiveContext) {
      try {
        await interactiveContext.close();
      } catch {
        // Ignore close errors
      }
    }
  }

  return undefined;
}

export async function fetchMyProfilePayloadsViaHeadlessChrome(
  decorationIds: string[]
): Promise<HeadlessVoyagerBundle | undefined> {
  if (!isEnabled(config.LINKEDIN_PLAYWRIGHT_BOOTSTRAP, true)) {
    return undefined;
  }

  const profileDir = config.LINKEDIN_USER_DATA_DIR || path.join(config.LINKEDIN_DATA_DIR, 'browser-profile');
  if (!fs.existsSync(profileDir)) {
    return undefined;
  }

  const pw = loadPlaywrightDynamically();
  if (!pw?.chromium) {
    return undefined;
  }

  let context: PlaywrightContext | undefined;
  try {
    context = await launchPersistentBrowser(pw.chromium, profileDir, true);
    const extracted = await extractSessionFromContext(context);
    if (!extracted.liAt) {
      return undefined;
    }

    const jsessionId = extracted.jsessionId || `ajax:${Date.now()}`;
    const pages = context.pages();
    const page = pages.length > 0 ? pages[0] : await context.newPage();

    // Load a minimal same-origin document so fetch() runs inside Chrome's real TLS/cookie stack
    await page.goto('https://www.linkedin.com/robots.txt', { waitUntil: 'domcontentloaded', timeout: 15000 });

    const bundle = await page.evaluate(
      async ({ csrfToken, decos }: { csrfToken: string; decos: string[] }) => {
        const headers: Record<string, string> = {
          Accept: 'application/vnd.linkedin.normalized+json+2.1',
          'x-restli-protocol-version': '2.0.0',
          'x-li-lang': 'en_US',
          'csrf-token': csrfToken,
        };

        const warnings: string[] = [];
        const meRes = await fetch('https://www.linkedin.com/voyager/api/me', {
          method: 'GET',
          credentials: 'include',
          headers,
        });

        if (!meRes.ok) {
          return { meStatus: meRes.status, warnings };
        }

        const mePayload = (await meRes.json()) as Record<string, unknown>;
        const included = Array.isArray(mePayload.included)
          ? (mePayload.included as Array<Record<string, unknown>>)
          : [];
        const mini = included.find((item) => typeof item.publicIdentifier === 'string' && item.publicIdentifier);
        const publicIdentifier = typeof mini?.publicIdentifier === 'string' ? mini.publicIdentifier : '';

        if (!publicIdentifier) {
          return { meStatus: meRes.status, mePayload, warnings };
        }

        let dashStatus: number | undefined;
        let dashPayload: Record<string, unknown> | undefined;

        for (const deco of decos) {
          const dashUrl = `https://www.linkedin.com/voyager/api/identity/dash/profiles?q=memberIdentity&memberIdentity=${encodeURIComponent(
            publicIdentifier
          )}&decorationId=${encodeURIComponent(deco)}`;
          const dashRes = await fetch(dashUrl, {
            method: 'GET',
            credentials: 'include',
            headers,
          });
          dashStatus = dashRes.status;
          if (dashRes.ok) {
            dashPayload = (await dashRes.json()) as Record<string, unknown>;
            break;
          }
          if (dashRes.status !== 410 && dashRes.status !== 400) {
            warnings.push(`Dash profile request returned HTTP ${dashRes.status}.`);
            break;
          }
        }

        let skillsPayload: Record<string, unknown> | undefined;
        try {
          const skillsUrl = `https://www.linkedin.com/voyager/api/identity/profiles/${encodeURIComponent(
            publicIdentifier
          )}/skills?count=50&start=0`;
          const skillsRes = await fetch(skillsUrl, {
            method: 'GET',
            credentials: 'include',
            headers,
          });
          if (skillsRes.ok) {
            skillsPayload = (await skillsRes.json()) as Record<string, unknown>;
          }
        } catch {
          // Optional backfill
        }

        return {
          meStatus: meRes.status,
          mePayload,
          dashStatus,
          dashPayload,
          skillsPayload,
          warnings,
        };
      },
      { csrfToken: jsessionId, decos: decorationIds }
    );

    return {
      liAt: extracted.liAt,
      jsessionId,
      meStatus: bundle.meStatus,
      mePayload: bundle.mePayload,
      dashStatus: bundle.dashStatus,
      dashPayload: bundle.dashPayload,
      skillsPayload: bundle.skillsPayload,
      warnings: bundle.warnings || [],
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(`[mcp-linkedin:bootstrap] Headless Chrome Voyager fetch failed: ${msg}\n`);
    return undefined;
  } finally {
    if (context) {
      try {
        await context.close();
      } catch {
        // Ignore close errors
      }
    }
  }
}
