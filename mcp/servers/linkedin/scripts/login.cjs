#!/usr/bin/env node

/**
 * Interactive One-Time LinkedIn Session Login Script
 * Captures li_at + JSESSIONID into $PLUGIN_DATA/session.json so get_my_profile
 * runs purely over lightweight HTTP (zero background browser overhead).
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

function loadEnvCascade() {
  const candidates = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(__dirname, '..', '.env'),
    path.resolve(__dirname, '..', '..', '..', '.env'),
  ];
  for (const envPath of candidates) {
    if (!fs.existsSync(envPath)) continue;
    try {
      const raw = fs.readFileSync(envPath, 'utf8');
      for (const line of raw.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx <= 0) continue;
        const k = trimmed.slice(0, eqIdx).trim();
        const v = trimmed.slice(eqIdx + 1).trim();
        if (!v || (v.startsWith('<YOUR_') && v.endsWith('>'))) continue;
        if (!process.env[k]) process.env[k] = v;
      }
    } catch {
      // Ignore unreadable env files
    }
  }
}

loadEnvCascade();

function stripQuotes(value) {
  return String(value || '')
    .trim()
    .replace(/^["']+|["']+$/g, '');
}

function generateJsessionId() {
  return `ajax:${crypto.randomInt(1000000000, 9999999999)}${crypto.randomInt(100000000, 999999999)}`;
}

function resolvePlaywright() {
  const searchPaths = [
    process.cwd(),
    __dirname,
    path.resolve(__dirname, '..'),
    path.resolve(__dirname, '..', '..', 'playwright'),
    path.resolve(__dirname, '..', '..', '..', 'mcp', 'servers', 'playwright'),
    path.resolve(process.cwd(), 'mcp', 'servers', 'playwright'),
  ];
  for (const mod of ['playwright', 'playwright-core']) {
    try {
      const resolved = require.resolve(mod, { paths: searchPaths });
      const loaded = require(resolved);
      if (loaded && loaded.chromium) return loaded;
    } catch {
      // Try next candidate
    }
  }
  return null;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function verifySessionInsideBrowser(page, jsessionId) {
  try {
    return await page.evaluate(async (csrfToken) => {
      const res = await fetch('https://www.linkedin.com/voyager/api/me', {
        method: 'GET',
        credentials: 'include',
        headers: {
          Accept: 'application/vnd.linkedin.normalized+json+2.1',
          'x-restli-protocol-version': '2.0.0',
          'csrf-token': csrfToken,
        },
      });
      if (!res.ok) return null;
      const payload = await res.json();
      const included = Array.isArray(payload.included) ? payload.included : [];
      const mini = included.find(
        (item) => typeof item.publicIdentifier === 'string' && item.publicIdentifier
      );
      if (!mini) return null;
      return {
        name: `${mini.firstName || ''} ${mini.lastName || ''}`.trim() || mini.publicIdentifier,
        publicIdentifier: mini.publicIdentifier,
      };
    }, jsessionId);
  } catch {
    return null;
  }
}

async function main() {
  const pw = resolvePlaywright();
  if (!pw) {
    console.error('[linkedin:login] Playwright runtime was not found in the workspace.');
    console.error('[linkedin:login] Run "pnpm install" first, or set LINKEDIN_SESSION_COOKIE in your .env file.');
    process.exit(1);
  }

  const homeDir = process.env.HOME || process.env.USERPROFILE || '.';
  const dataDir = process.env.LINKEDIN_DATA_DIR || process.env.PLUGIN_DATA || path.join(homeDir, '.antigravity', 'data', 'linkedin');
  const profileDir = process.env.LINKEDIN_USER_DATA_DIR || path.join(dataDir, 'browser-profile');
  const sessionFile = path.join(dataDir, 'session.json');

  if (!fs.existsSync(profileDir)) {
    fs.mkdirSync(profileDir, { recursive: true });
  }

  const preferredChannel = (process.env.PLAYWRIGHT_CHANNEL || '').trim().toLowerCase();
  const attempts = [];
  if (preferredChannel && preferredChannel !== 'chromium') {
    attempts.push({ channel: preferredChannel });
  }
  for (const ch of ['chrome', 'msedge']) {
    if (!attempts.some((a) => a.channel === ch)) {
      attempts.push({ channel: ch });
    }
  }
  attempts.push({});

  let context = null;
  let usedChannel = 'chromium';
  let lastErr = null;

  for (const attempt of attempts) {
    try {
      context = await pw.chromium.launchPersistentContext(profileDir, {
        headless: false,
        viewport: null,
        args: ['--disable-blink-features=AutomationControlled', '--no-first-run', '--no-default-browser-check'],
        ...(attempt.channel ? { channel: attempt.channel } : {}),
      });
      usedChannel = attempt.channel || 'chromium';
      break;
    } catch (err) {
      lastErr = err;
    }
  }

  if (!context) {
    console.error(`[linkedin:login] Failed to launch browser: ${lastErr ? lastErr.message : 'unknown error'}`);
    process.exit(1);
  }

  console.log(`[linkedin:login] Opened ${usedChannel} at https://www.linkedin.com/login`);
  console.log('[linkedin:login] Sign in to your LinkedIn account in the browser window. The window will close automatically once login succeeds...');

  const timeoutMs = Number(process.env.LINKEDIN_PLAYWRIGHT_LOGIN_TIMEOUT_MS) || 300000;
  const deadline = Date.now() + timeoutMs;

  try {
    const pages = context.pages();
    const page = pages.length > 0 ? pages[0] : await context.newPage();
    await page.goto('https://www.linkedin.com/login', { waitUntil: 'domcontentloaded', timeout: 30000 });
    if (typeof page.bringToFront === 'function') {
      try {
        await page.bringToFront();
      } catch {
        // Non-fatal
      }
    }

    while (Date.now() < deadline) {
      if (page.isClosed() && context.pages().length === 0) {
        console.error('[linkedin:login] Browser window was closed before login completed.');
        process.exit(1);
      }

      const allCookies = await context.cookies();
      const liCookies = allCookies.filter(
        (c) => typeof c.domain === 'string' && c.domain.toLowerCase().includes('linkedin.com')
      );
      const liAtCookie = liCookies.find((c) => c.name === 'li_at' && c.value);

      if (liAtCookie && liAtCookie.value) {
        const jsessionCookie = liCookies.find((c) => c.name === 'JSESSIONID' && c.value);
        let userAgent =
          process.env.LINKEDIN_USER_AGENT ||
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
        try {
          userAgent = await page.evaluate(() => navigator.userAgent);
        } catch {
          // Use fallback UA
        }

        const liAt = stripQuotes(liAtCookie.value);
        const jsessionId = jsessionCookie && jsessionCookie.value ? stripQuotes(jsessionCookie.value) : generateJsessionId();

        if (!fs.existsSync(dataDir)) {
          fs.mkdirSync(dataDir, { recursive: true });
        }

        const sessionPayload = {
          liAt,
          jsessionId,
          userAgent,
          source: 'playwright_interactive',
          updatedAt: new Date().toISOString(),
        };

        fs.writeFileSync(sessionFile, JSON.stringify(sessionPayload, null, 2), { encoding: 'utf8', mode: 0o600 });

        const verified = await verifySessionInsideBrowser(page, jsessionId);
        await context.close();
        context = null;

        console.log(`[linkedin:login] Session saved locally to ${sessionFile}`);
        if (verified) {
          console.log(`[linkedin:login] Verified profile: ${verified.name} (https://www.linkedin.com/in/${verified.publicIdentifier})`);
        } else {
          console.log('[linkedin:login] Session saved. Run get_my_profile to fetch your full profile.');
        }
        return;
      }

      await sleep(1000);
    }

    console.error('[linkedin:login] Timed out waiting for LinkedIn login.');
    process.exit(1);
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

main().catch((err) => {
  console.error(`[linkedin:login] Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
