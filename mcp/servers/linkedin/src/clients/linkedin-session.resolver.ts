import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { config } from '../config.js';
import { bootstrapLinkedInSessionViaPlaywright } from './linkedin-playwright-bootstrap.js';

export type SessionSource =
  | 'env'
  | 'session_file'
  | 'cdp'
  | 'firefox'
  | 'playwright_headless'
  | 'playwright_interactive';

export interface ResolvedSession {
  liAt: string;
  jsessionId: string;
  userAgent: string;
  source: SessionSource;
}

interface PersistedSessionFile {
  liAt: string;
  jsessionId: string;
  userAgent?: string;
  source: SessionSource;
  updatedAt: string;
}

interface CdpCookie {
  name?: string;
  value?: string;
  domain?: string;
}

interface CdpMessage {
  id?: number;
  result?: {
    cookies?: CdpCookie[];
  };
  error?: {
    message?: string;
  };
}

let inMemorySession: ResolvedSession | undefined;

function stripQuotes(value: string): string {
  return value.trim().replace(/^["']+|["']+$/g, '');
}

function isPlaceholder(value: string): boolean {
  const trimmed = value.trim();
  return !trimmed || (trimmed.startsWith('<YOUR_') && trimmed.endsWith('>'));
}

function generateJsessionId(): string {
  return `ajax:${crypto.randomInt(1000000000, 9999999999)}${crypto.randomInt(100000000, 999999999)}`;
}

function getSessionFilePath(): string {
  return path.join(config.LINKEDIN_DATA_DIR, 'session.json');
}

function isAutoImportEnabled(): boolean {
  const flag = (config.LINKEDIN_AUTO_IMPORT_SESSION || 'true').trim().toLowerCase();
  return flag !== 'false' && flag !== '0' && flag !== 'no';
}

function parseRawCookieString(raw: string): { liAt: string; jsessionId?: string } {
  let liAt = raw.trim();
  let jsessionId: string | undefined;

  if (raw.includes('li_at=')) {
    const parts = raw.split(';').map((part) => part.trim());
    for (const part of parts) {
      if (part.startsWith('li_at=')) {
        liAt = stripQuotes(part.slice('li_at='.length));
      } else if (part.startsWith('JSESSIONID=')) {
        jsessionId = stripQuotes(part.slice('JSESSIONID='.length));
      }
    }
  } else {
    liAt = stripQuotes(raw);
  }

  return { liAt, jsessionId };
}

function readPersistedSession(): ResolvedSession | undefined {
  try {
    const filePath = getSessionFilePath();
    if (!fs.existsSync(filePath)) return undefined;
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedSessionFile>;
    if (!parsed.liAt || parsed.liAt.length < 10) return undefined;

    return {
      liAt: stripQuotes(parsed.liAt),
      jsessionId: parsed.jsessionId ? stripQuotes(parsed.jsessionId) : generateJsessionId(),
      userAgent: parsed.userAgent || config.LINKEDIN_USER_AGENT,
      source: 'session_file',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(`[mcp-linkedin:session] Could not read persisted session: ${msg}\n`);
    return undefined;
  }
}

export function persistSession(session: ResolvedSession): void {
  inMemorySession = session;
  try {
    const filePath = getSessionFilePath();
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const payload: PersistedSessionFile = {
      liAt: session.liAt,
      jsessionId: session.jsessionId,
      userAgent: session.userAgent,
      source: session.source,
      updatedAt: new Date().toISOString(),
    };
    fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), { encoding: 'utf8', mode: 0o600 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(`[mcp-linkedin:session] Could not persist session: ${msg}\n`);
  }
}

export function clearPersistedSession(): void {
  inMemorySession = undefined;
  try {
    const filePath = getSessionFilePath();
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore cleanup failures
  }
}

export function updateRotatedCookie(newLiAt: string): void {
  const cleaned = stripQuotes(newLiAt);
  if (!cleaned || cleaned.toLowerCase() === 'delete me' || cleaned.length < 20) return;

  if (inMemorySession) {
    if (inMemorySession.liAt === cleaned) return;
    persistSession({
      ...inMemorySession,
      liAt: cleaned,
    });
  }
}

async function sendCdpCommand(wsUrl: string, method: string, params: Record<string, unknown> = {}): Promise<CdpMessage> {
  const WebSocketCtor = (globalThis as unknown as { WebSocket?: new (url: string) => WebSocket }).WebSocket;
  if (!WebSocketCtor) {
    throw new Error('Global WebSocket is not available in this Node.js runtime.');
  }

  return await new Promise<CdpMessage>((resolve, reject) => {
    let settled = false;
    const ws = new WebSocketCtor(wsUrl);
    const requestId = 1;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        try {
          ws.close();
        } catch {
          // Ignore close errors
        }
        reject(new Error(`CDP command ${method} timed out.`));
      }
    }, 2500);

    const finish = (err?: Error, msg?: CdpMessage) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        ws.close();
      } catch {
        // Ignore close errors
      }
      if (err) reject(err);
      else resolve(msg || {});
    };

    ws.addEventListener('open', () => {
      ws.send(JSON.stringify({ id: requestId, method, params }));
    });

    ws.addEventListener('message', (event) => {
      try {
        const text = typeof event.data === 'string' ? event.data : String(event.data);
        const parsed = JSON.parse(text) as CdpMessage;
        if (parsed.id === requestId) {
          finish(undefined, parsed);
        }
      } catch {
        // Ignore unrelated frames
      }
    });

    ws.addEventListener('error', () => {
      finish(new Error('CDP WebSocket connection failed.'));
    });

    ws.addEventListener('close', () => {
      if (!settled) {
        finish(new Error('CDP WebSocket closed before responding.'));
      }
    });
  });
}

async function tryImportFromCdp(): Promise<ResolvedSession | undefined> {
  const baseUrl = (config.LINKEDIN_CDP_URL || config.PLAYWRIGHT_CDP_URL || 'http://127.0.0.1:9222').replace(
    /\/+$/,
    ''
  );

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1500);
    let versionData: { webSocketDebuggerUrl?: string; 'User-Agent'?: string } | undefined;

    try {
      const res = await fetch(`${baseUrl}/json/version`, { signal: controller.signal });
      if (!res.ok) return undefined;
      versionData = (await res.json()) as { webSocketDebuggerUrl?: string; 'User-Agent'?: string };
    } finally {
      clearTimeout(timeout);
    }

    const wsUrl = versionData?.webSocketDebuggerUrl;
    if (!wsUrl) return undefined;

    let cookies: CdpCookie[] = [];

    try {
      const storageRes = await sendCdpCommand(wsUrl, 'Storage.getCookies', {});
      if (Array.isArray(storageRes.result?.cookies)) {
        cookies = storageRes.result.cookies;
      }
    } catch {
      // Fall back to page target Network.getCookies below
    }

    if (cookies.length === 0) {
      const listController = new AbortController();
      const listTimeout = setTimeout(() => listController.abort(), 1500);
      try {
        const listRes = await fetch(`${baseUrl}/json/list`, { signal: listController.signal });
        if (listRes.ok) {
          const targets = (await listRes.json()) as Array<{ type?: string; webSocketDebuggerUrl?: string }>;
          const pageTarget = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
          if (pageTarget?.webSocketDebuggerUrl) {
            const netRes = await sendCdpCommand(pageTarget.webSocketDebuggerUrl, 'Network.getCookies', {
              urls: ['https://www.linkedin.com'],
            });
            if (Array.isArray(netRes.result?.cookies)) {
              cookies = netRes.result.cookies;
            }
          }
        }
      } finally {
        clearTimeout(listTimeout);
      }
    }

    const linkedInCookies = cookies.filter(
      (c) => typeof c.domain === 'string' && c.domain.toLowerCase().includes('linkedin.com')
    );

    const liAtCookie = linkedInCookies.find((c) => c.name === 'li_at' && c.value);
    if (!liAtCookie?.value) return undefined;

    const jsessionCookie = linkedInCookies.find((c) => c.name === 'JSESSIONID' && c.value);
    const session: ResolvedSession = {
      liAt: stripQuotes(liAtCookie.value),
      jsessionId: jsessionCookie?.value ? stripQuotes(jsessionCookie.value) : generateJsessionId(),
      userAgent: versionData?.['User-Agent'] || config.LINKEDIN_USER_AGENT,
      source: 'cdp',
    };

    persistSession(session);
    process.stderr.write('[mcp-linkedin:session] Imported LinkedIn session automatically via browser CDP.\n');
    return session;
  } catch {
    return undefined;
  }
}

function getFirefoxProfileRoots(): string[] {
  const home = os.homedir();
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
    return [path.join(appData, 'Mozilla', 'Firefox', 'Profiles')];
  }
  if (process.platform === 'darwin') {
    return [path.join(home, 'Library', 'Application Support', 'Firefox', 'Profiles')];
  }
  return [
    path.join(home, '.mozilla', 'firefox'),
    path.join(home, 'snap', 'firefox', 'common', '.mozilla', 'firefox'),
  ];
}

function tryImportFromFirefox(): ResolvedSession | undefined {
  interface SqliteStatement {
    all: () => Array<{ name?: string; value?: string }>;
  }
  interface SqliteDatabase {
    prepare: (sql: string) => SqliteStatement;
    close: () => void;
  }
  interface NodeSqliteModule {
    DatabaseSync: new (filePath: string, options?: { readOnly?: boolean }) => SqliteDatabase;
  }

  let sqlite: NodeSqliteModule | undefined;
  try {
    // Dynamic string avoids bundler static resolution while using Node 22.5+/24 built-in node:sqlite
    const modName = 'node:' + 'sqlite';
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    sqlite = require(modName) as NodeSqliteModule;
  } catch {
    return undefined;
  }

  if (!sqlite?.DatabaseSync) return undefined;

  const candidateDbs: Array<{ filePath: string; mtimeMs: number }> = [];
  for (const root of getFirefoxProfileRoots()) {
    if (!fs.existsSync(root)) continue;
    try {
      const entries = fs.readdirSync(root, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const dbPath = path.join(root, entry.name, 'cookies.sqlite');
        if (fs.existsSync(dbPath)) {
          const stat = fs.statSync(dbPath);
          candidateDbs.push({ filePath: dbPath, mtimeMs: stat.mtimeMs });
        }
      }
    } catch {
      // Ignore unreadable directories
    }
  }

  candidateDbs.sort((a, b) => b.mtimeMs - a.mtimeMs);

  for (const candidate of candidateDbs) {
    const tmpBase = path.join(os.tmpdir(), `mcp-linkedin-ff-${crypto.randomBytes(6).toString('hex')}.sqlite`);
    const walSrc = `${candidate.filePath}-wal`;
    const shmSrc = `${candidate.filePath}-shm`;
    const tmpWal = `${tmpBase}-wal`;
    const tmpShm = `${tmpBase}-shm`;

    try {
      fs.copyFileSync(candidate.filePath, tmpBase);
      if (fs.existsSync(walSrc)) fs.copyFileSync(walSrc, tmpWal);
      if (fs.existsSync(shmSrc)) fs.copyFileSync(shmSrc, tmpShm);

      const db = new sqlite.DatabaseSync(tmpBase, { readOnly: true });
      try {
        const rows = db
          .prepare(
            "SELECT name, value FROM moz_cookies WHERE host LIKE '%linkedin.com' AND name IN ('li_at', 'JSESSIONID')"
          )
          .all();

        const liAtRow = rows.find((r) => r.name === 'li_at' && r.value);
        if (liAtRow?.value) {
          const jsessionRow = rows.find((r) => r.name === 'JSESSIONID' && r.value);
          const session: ResolvedSession = {
            liAt: stripQuotes(liAtRow.value),
            jsessionId: jsessionRow?.value ? stripQuotes(jsessionRow.value) : generateJsessionId(),
            userAgent: config.LINKEDIN_USER_AGENT,
            source: 'firefox',
          };
          persistSession(session);
          process.stderr.write('[mcp-linkedin:session] Imported LinkedIn session automatically from Firefox.\n');
          return session;
        }
      } finally {
        db.close();
      }
    } catch {
      // Try next Firefox profile
    } finally {
      for (const f of [tmpBase, tmpWal, tmpShm]) {
        try {
          if (fs.existsSync(f)) fs.unlinkSync(f);
        } catch {
          // Ignore temp cleanup errors
        }
      }
    }
  }

  return undefined;
}

export async function resolveSessionCredentials(options?: {
  forceRefresh?: boolean;
  allowPlaywrightBootstrap?: boolean;
}): Promise<ResolvedSession | undefined> {
  if (!options?.forceRefresh) {
    if (inMemorySession) {
      return inMemorySession;
    }

    // Tier 1a: Explicit LINKEDIN_SESSION_COOKIE in environment
    if (!isPlaceholder(config.LINKEDIN_SESSION_COOKIE)) {
      const parsed = parseRawCookieString(config.LINKEDIN_SESSION_COOKIE);
      if (parsed.liAt && parsed.liAt.length >= 10) {
        const configuredJsession = !isPlaceholder(config.LINKEDIN_JSESSIONID)
          ? stripQuotes(config.LINKEDIN_JSESSIONID)
          : undefined;

        const session: ResolvedSession = {
          liAt: parsed.liAt,
          jsessionId: configuredJsession || parsed.jsessionId || generateJsessionId(),
          userAgent: config.LINKEDIN_USER_AGENT,
          source: 'env',
        };
        inMemorySession = session;
        return session;
      }
    }

    // Tier 1b: Persisted session in $PLUGIN_DATA/session.json
    const persisted = readPersistedSession();
    if (persisted) {
      inMemorySession = persisted;
      return persisted;
    }
  }

  if (!isAutoImportEnabled()) {
    return undefined;
  }

  // Tier 2: Auto-import via CDP from an already-running browser (Chrome, Edge, Vivaldi, Brave)
  const cdpSession = await tryImportFromCdp();
  if (cdpSession) {
    return cdpSession;
  }

  // Tier 3: Auto-import via native node:sqlite from Firefox profile
  const firefoxSession = tryImportFromFirefox();
  if (firefoxSession) {
    return firefoxSession;
  }

  // Tier 4 (Scoped strictly to get_my_profile): Lazy Playwright headless bootstrap
  if (options?.allowPlaywrightBootstrap) {
    const bootstrapped = await bootstrapLinkedInSessionViaPlaywright();
    if (bootstrapped?.liAt) {
      const session: ResolvedSession = {
        liAt: bootstrapped.liAt,
        jsessionId: bootstrapped.jsessionId || generateJsessionId(),
        userAgent: bootstrapped.userAgent || config.LINKEDIN_USER_AGENT,
        source: bootstrapped.mode,
      };
      persistSession(session);
      return session;
    }
  }

  return undefined;
}
