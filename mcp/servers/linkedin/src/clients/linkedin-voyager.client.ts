import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { config } from '../config.js';
import { CandidateProfile } from '../types.js';
import {
  clearPersistedSession,
  ResolvedSession,
  resolveSessionCredentials,
  SessionSource,
  updateRotatedCookie,
} from './linkedin-session.resolver.js';
import { fetchMyProfilePayloadsViaHeadlessChrome } from './linkedin-playwright-bootstrap.js';

export type VoyagerErrorCode =
  | 'session_missing'
  | 'session_expired'
  | 'session_challenged'
  | 'csrf_mismatch'
  | 'endpoint_retired'
  | 'rate_limited'
  | 'upstream_blocked'
  | 'profile_not_found'
  | 'upstream_error';

export class VoyagerError extends Error {
  public readonly code: VoyagerErrorCode;
  public readonly status?: number;
  public readonly remediation: string;

  constructor(code: VoyagerErrorCode, message: string, remediation: string, status?: number) {
    super(message);
    this.name = 'VoyagerError';
    this.code = code;
    this.status = status;
    this.remediation = remediation;
  }
}

export interface ProfileFetchResult {
  profile: CandidateProfile;
  source: 'linkedin_voyager_http';
  sessionSource: SessionSource;
  cached: boolean;
  fetchedAt: string;
  warnings: string[];
}

interface DiskCacheEntry {
  expiresAt: number;
  fetchedAt: string;
  profile: CandidateProfile;
  warnings: string[];
}

type DiskCacheStore = Record<string, DiskCacheEntry>;

interface VoyagerEntity {
  entityUrn?: string;
  $id?: string;
  $type?: string;
  [key: string]: unknown;
}

interface VoyagerNormalizedPayload {
  data?: Record<string, unknown>;
  included?: VoyagerEntity[];
}

const DASH_DECORATION_IDS = [
  'com.linkedin.voyager.dash.deco.identity.profile.FullProfileWithEntities-93',
  'com.linkedin.voyager.dash.deco.identity.profile.FullProfileWithEntities-91',
  'com.linkedin.voyager.dash.deco.identity.profile.WebTopCardCore-16',
];

const memoryProfileCache = new Map<string, DiskCacheEntry>();

function stripQuotes(value: string): string {
  return value.trim().replace(/^["']+|["']+$/g, '');
}

async function requireSession(options?: {
  forceRefresh?: boolean;
  allowPlaywrightBootstrap?: boolean;
}): Promise<ResolvedSession> {
  const session = await resolveSessionCredentials(options);
  if (!session) {
    throw new VoyagerError(
      'session_missing',
      'No LinkedIn session cookie found automatically (checked LINKEDIN_SESSION_COOKIE, $PLUGIN_DATA/session.json, browser CDP, Firefox profiles, and Playwright headless profile).',
      'Run "pnpm linkedin:login" once in your terminal to sign in via Chrome and save your local session to $PLUGIN_DATA/session.json (or set LINKEDIN_SESSION_COOKIE=<li_at> in your .env file).'
    );
  }
  return session;
}

function getCredentialNamespace(liAt: string): string {
  return crypto.createHash('sha256').update(liAt).digest('hex').slice(0, 12);
}

function getCacheFilePath(): string {
  return path.join(config.LINKEDIN_DATA_DIR, 'profile-cache.json');
}

function readCachedProfile(cacheKey: string): DiskCacheEntry | undefined {
  const mem = memoryProfileCache.get(cacheKey);
  if (mem) {
    if (Date.now() < mem.expiresAt) {
      return mem;
    }
    memoryProfileCache.delete(cacheKey);
  }

  try {
    const cacheFile = getCacheFilePath();
    if (!fs.existsSync(cacheFile)) return undefined;
    const raw = fs.readFileSync(cacheFile, 'utf8');
    const store = JSON.parse(raw) as DiskCacheStore;
    const entry = store[cacheKey];
    if (entry && Date.now() < entry.expiresAt) {
      memoryProfileCache.set(cacheKey, entry);
      return entry;
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(`[mcp-linkedin:voyager] Cache read skipped: ${msg}\n`);
  }

  return undefined;
}

function writeCachedProfile(cacheKey: string, profile: CandidateProfile, warnings: string[]): DiskCacheEntry {
  const entry: DiskCacheEntry = {
    expiresAt: Date.now() + config.LINKEDIN_PROFILE_CACHE_TTL_MS,
    fetchedAt: new Date().toISOString(),
    profile,
    warnings,
  };

  memoryProfileCache.set(cacheKey, entry);

  try {
    const cacheFile = getCacheFilePath();
    const dir = path.dirname(cacheFile);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    let store: DiskCacheStore = {};
    if (fs.existsSync(cacheFile)) {
      try {
        store = JSON.parse(fs.readFileSync(cacheFile, 'utf8')) as DiskCacheStore;
      } catch {
        store = {};
      }
    }

    const now = Date.now();
    for (const key of Object.keys(store)) {
      if (store[key].expiresAt <= now) {
        delete store[key];
      }
    }
    store[cacheKey] = entry;

    fs.writeFileSync(cacheFile, JSON.stringify(store, null, 2), 'utf8');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(`[mcp-linkedin:voyager] Cache write skipped: ${msg}\n`);
  }

  return entry;
}

function maybeRotateSessionCookie(response: Response): void {
  const setCookies: string[] = [];
  if (typeof response.headers.getSetCookie === 'function') {
    setCookies.push(...response.headers.getSetCookie());
  } else {
    const single = response.headers.get('set-cookie');
    if (single) setCookies.push(single);
  }

  for (const header of setCookies) {
    const match = header.match(/(?:^|,\s*)li_at=([^;]+)/i);
    if (match && match[1]) {
      const candidate = stripQuotes(match[1]);
      if (candidate && candidate.toLowerCase() !== 'delete me' && candidate.length > 20) {
        updateRotatedCookie(candidate);
      }
    }
  }
}

async function voyagerGetJson(url: string, session: ResolvedSession): Promise<VoyagerNormalizedPayload> {
  const { liAt, jsessionId, userAgent } = session;

  const headers: Record<string, string> = {
    'User-Agent': userAgent || config.LINKEDIN_USER_AGENT,
    Accept: 'application/vnd.linkedin.normalized+json+2.1',
    'Accept-Language': 'en-US,en;q=0.9,pt-BR;q=0.8',
    'x-restli-protocol-version': '2.0.0',
    'x-li-lang': 'en_US',
    'csrf-token': jsessionId,
    Cookie: `li_at=${liAt}; JSESSIONID="${jsessionId}"`,
    'sec-ch-ua': '"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
    'sec-ch-ua-mobile': '?0',
    'sec-ch-ua-platform': '"Windows"',
    'sec-fetch-dest': 'empty',
    'sec-fetch-mode': 'cors',
    'sec-fetch-site': 'same-origin',
    Referer: 'https://www.linkedin.com/feed/',
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.LINKEDIN_REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers,
      redirect: 'manual',
      signal: controller.signal,
    });

    maybeRotateSessionCookie(response);

    if (response.status >= 300 && response.status < 400) {
      const location = (response.headers.get('location') || '').toLowerCase();
      if (location.includes('checkpoint') || location.includes('challenge')) {
        throw new VoyagerError(
          'session_challenged',
          'LinkedIn redirected the session to a security verification challenge.',
          'Your li_at cookie is valid, but LinkedIn requires a human verification check. Open linkedin.com in your browser, complete the challenge, and retry.',
          response.status
        );
      }
      throw new VoyagerError(
        'session_expired',
        'LinkedIn session cookie is expired or invalidated (redirected to login).',
        'Log into linkedin.com in your browser, copy a fresh "li_at" cookie value, and update LINKEDIN_SESSION_COOKIE in your .env file.',
        response.status
      );
    }

    if (response.status === 401) {
      throw new VoyagerError(
        'session_expired',
        'LinkedIn rejected the session cookie (HTTP 401).',
        'Refresh LINKEDIN_SESSION_COOKIE with a valid "li_at" cookie from your active browser session.',
        401
      );
    }

    if (response.status === 403) {
      throw new VoyagerError(
        'csrf_mismatch',
        'LinkedIn rejected the request with HTTP 403 (CSRF token or session mismatch).',
        'Ensure LINKEDIN_JSESSIONID matches your browser JSESSIONID cookie (or leave it unset so the client mints one) and verify your li_at cookie is active.',
        403
      );
    }

    if (response.status === 404) {
      throw new VoyagerError(
        'profile_not_found',
        'Requested LinkedIn profile was not found (HTTP 404).',
        'Verify that the LinkedIn public identifier / vanity slug is correct.',
        404
      );
    }

    if (response.status === 410) {
      throw new VoyagerError(
        'endpoint_retired',
        'LinkedIn Voyager endpoint or decorationId returned HTTP 410 Gone.',
        'The client will attempt fallback decorationIds; if all fail, update DASH_DECORATION_IDS.',
        410
      );
    }

    if (response.status === 429) {
      throw new VoyagerError(
        'rate_limited',
        'LinkedIn rate-limited this session (HTTP 429).',
        'Wait several minutes before retrying; rely on cached profile responses.',
        429
      );
    }

    if (response.status === 999) {
      throw new VoyagerError(
        'upstream_blocked',
        'LinkedIn edge firewall blocked the request (HTTP 999).',
        'Set LINKEDIN_USER_AGENT to match the exact browser where you copied li_at and retry.',
        999
      );
    }

    if (!response.ok) {
      throw new VoyagerError(
        'upstream_error',
        `LinkedIn Voyager API returned HTTP ${response.status} ${response.statusText}.`,
        'Retry later or verify your session cookie.',
        response.status
      );
    }

    return (await response.json()) as VoyagerNormalizedPayload;
  } finally {
    clearTimeout(timeout);
  }
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function asNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

function formatVoyagerDate(dateObj: unknown): string {
  if (!dateObj || typeof dateObj !== 'object') return '';
  const rec = dateObj as Record<string, unknown>;
  const year = asNumber(rec.year);
  const month = asNumber(rec.month);
  if (!year) return '';
  if (month && month >= 1 && month <= 12) {
    return `${year}-${String(month).padStart(2, '0')}`;
  }
  return String(year);
}

function buildEntityIndex(included: VoyagerEntity[]): Map<string, VoyagerEntity> {
  const index = new Map<string, VoyagerEntity>();
  for (const entity of included) {
    if (typeof entity.entityUrn === 'string' && entity.entityUrn) {
      index.set(entity.entityUrn, entity);
    }
    if (typeof entity.$id === 'string' && entity.$id) {
      index.set(entity.$id, entity);
    }
  }
  return index;
}

function extractUrnReferences(container: VoyagerEntity | undefined, index: Map<string, VoyagerEntity>): string[] {
  if (!container) return [];
  const directElements = asStringArray(container['*elements']);
  if (directElements.length > 0) return directElements;
  const elements = asStringArray(container.elements);
  if (elements.length > 0) return elements;

  for (const [key, val] of Object.entries(container)) {
    if (key.startsWith('*') && typeof val === 'string') {
      const target = index.get(val);
      if (target) {
        const nested = asStringArray(target['*elements']);
        if (nested.length > 0) return nested;
      }
    }
  }
  return [];
}

function resolveCollectionByRef(
  profileEntity: VoyagerEntity,
  refKeys: string[],
  index: Map<string, VoyagerEntity>
): VoyagerEntity[] {
  for (const key of refKeys) {
    const ref = profileEntity[key];
    if (typeof ref === 'string') {
      const collection = index.get(ref);
      const urns = extractUrnReferences(collection, index);
      if (urns.length > 0) {
        return urns.map((urn) => index.get(urn)).filter((e): e is VoyagerEntity => Boolean(e));
      }
    } else if (Array.isArray(ref)) {
      const resolved = asStringArray(ref)
        .map((urn) => index.get(urn))
        .filter((e): e is VoyagerEntity => Boolean(e));
      if (resolved.length > 0) return resolved;
    }
  }
  return [];
}

interface MiniProfileInfo {
  publicIdentifier: string;
  firstName: string;
  lastName: string;
  headline: string;
  entityUrn?: string;
}

function parseMiniProfile(payload: VoyagerNormalizedPayload): MiniProfileInfo {
  const included = Array.isArray(payload.included) ? payload.included : [];
  const index = buildEntityIndex(included);

  const miniProfileRef = payload.data && typeof payload.data['*miniProfile'] === 'string'
    ? payload.data['*miniProfile']
    : undefined;

  let mini = miniProfileRef ? index.get(miniProfileRef) : undefined;
  if (!mini) {
    mini = included.find(
      (item) =>
        typeof item.$type === 'string' &&
        item.$type.endsWith('MiniProfile') &&
        typeof item.publicIdentifier === 'string'
    );
  }
  if (!mini) {
    mini = included.find((item) => typeof item.publicIdentifier === 'string');
  }

  const publicIdentifier = asString(mini?.publicIdentifier);
  if (!publicIdentifier) {
    throw new VoyagerError(
      'upstream_error',
      'Unable to resolve publicIdentifier from /voyager/api/me response.',
      'Ensure your LINKEDIN_SESSION_COOKIE is from an active logged-in LinkedIn session.'
    );
  }

  return {
    publicIdentifier,
    firstName: asString(mini?.firstName),
    lastName: asString(mini?.lastName),
    headline: asString(mini?.occupation),
    entityUrn: asString(mini?.dashEntityUrn || mini?.entityUrn) || undefined,
  };
}

function parseDashProfile(
  payload: VoyagerNormalizedPayload,
  fallbackMini?: MiniProfileInfo
): CandidateProfile {
  const included = Array.isArray(payload.included) ? payload.included : [];
  const index = buildEntityIndex(included);

  const dataElements = payload.data ? asStringArray(payload.data['*elements']) : [];
  let profileEntity: VoyagerEntity | undefined;

  for (const urn of dataElements) {
    const candidate = index.get(urn);
    if (candidate) {
      profileEntity = candidate;
      break;
    }
  }

  if (!profileEntity) {
    profileEntity = included.find(
      (item) =>
        typeof item.$type === 'string' &&
        item.$type.endsWith('.Profile') &&
        (typeof item.firstName === 'string' || typeof item.publicIdentifier === 'string')
    );
  }

  const firstName = asString(profileEntity?.firstName) || fallbackMini?.firstName || '';
  const lastName = asString(profileEntity?.lastName) || fallbackMini?.lastName || '';
  const fullName = `${firstName} ${lastName}`.trim() || fallbackMini?.publicIdentifier || 'Unknown';
  const publicIdentifier = asString(profileEntity?.publicIdentifier) || fallbackMini?.publicIdentifier || '';
  const headline = asString(profileEntity?.headline) || fallbackMini?.headline || '';
  const summary = asString(profileEntity?.summary);

  let location = asString(profileEntity?.locationName);
  if (!location && profileEntity?.geoLocation && typeof profileEntity.geoLocation === 'object') {
    const geoLoc = profileEntity.geoLocation as Record<string, unknown>;
    const geoUrn = asString(geoLoc['*geo'] || geoLoc.geoUrn);
    const geoEntity = geoUrn ? index.get(geoUrn) : undefined;
    location =
      asString(geoEntity?.defaultLocalizedName) ||
      asString(geoEntity?.defaultLocalizedNameWithoutCountryName) ||
      '';
  }
  if (!location) {
    const anyGeo = included.find(
      (item) => typeof item.$type === 'string' && item.$type.endsWith('.Geo') && typeof item.defaultLocalizedName === 'string'
    );
    location = asString(anyGeo?.defaultLocalizedName);
  }

  // Experience: resolve via URN references first to preserve display order
  const positionEntities: VoyagerEntity[] = [];
  if (profileEntity) {
    const groups = resolveCollectionByRef(
      profileEntity,
      ['*profilePositionGroups', 'profilePositionGroups'],
      index
    );
    for (const group of groups) {
      const groupPositions = resolveCollectionByRef(
        group,
        ['*profilePositionInPositionGroup', 'profilePositionInPositionGroup'],
        index
      );
      positionEntities.push(...groupPositions);
    }

    if (positionEntities.length === 0) {
      const directPositions = resolveCollectionByRef(
        profileEntity,
        ['*profilePositions', 'profilePositions'],
        index
      );
      positionEntities.push(...directPositions);
    }
  }

  if (positionEntities.length === 0) {
    for (const item of included) {
      if (typeof item.$type === 'string' && item.$type.endsWith('.Position') && typeof item.title === 'string') {
        positionEntities.push(item);
      }
    }
  }

  const seenPositions = new Set<string>();
  const experience: CandidateProfile['experience'] = [];
  for (const pos of positionEntities) {
    const title = asString(pos.title);
    if (!title) continue;
    const dedupKey = asString(pos.entityUrn) || `${title}|${asString(pos.companyName)}`;
    if (seenPositions.has(dedupKey)) continue;
    seenPositions.add(dedupKey);

    let company = asString(pos.companyName);
    if (!company && typeof pos['*company'] === 'string') {
      company = asString(index.get(pos['*company'])?.name);
    }

    const dateRange = pos.dateRange as Record<string, unknown> | undefined;
    const startDate = formatVoyagerDate(dateRange?.start);
    const endDate = formatVoyagerDate(dateRange?.end) || (startDate ? 'Present' : undefined);

    experience.push({
      title,
      company: company || 'Unknown Company',
      startDate: startDate || 'Unknown',
      endDate,
      location: asString(pos.locationName) || undefined,
      description: asString(pos.description),
    });
  }

  // Education: resolve via URN references first
  let educationEntities: VoyagerEntity[] = [];
  if (profileEntity) {
    educationEntities = resolveCollectionByRef(
      profileEntity,
      ['*profileEducations', 'profileEducations'],
      index
    );
  }
  if (educationEntities.length === 0) {
    educationEntities = included.filter(
      (item) => typeof item.$type === 'string' && item.$type.endsWith('.Education') && typeof item.schoolName === 'string'
    );
  }

  const education: CandidateProfile['education'] = [];
  for (const edu of educationEntities) {
    const institution = asString(edu.schoolName);
    if (!institution) continue;
    const dateRange = edu.dateRange as Record<string, unknown> | undefined;
    const startObj = dateRange?.start as Record<string, unknown> | undefined;
    const endObj = dateRange?.end as Record<string, unknown> | undefined;

    education.push({
      institution,
      degree: asString(edu.degreeName),
      fieldOfStudy: asString(edu.fieldOfStudy),
      startYear: asNumber(startObj?.year),
      graduationYear: asNumber(endObj?.year),
    });
  }

  // Skills: resolve via URN references first
  let skillEntities: VoyagerEntity[] = [];
  if (profileEntity) {
    skillEntities = resolveCollectionByRef(profileEntity, ['*profileSkills', 'profileSkills'], index);
  }
  if (skillEntities.length === 0) {
    skillEntities = included.filter(
      (item) => typeof item.$type === 'string' && item.$type.endsWith('.Skill') && typeof item.name === 'string'
    );
  }

  const skillsSet = new Set<string>();
  for (const skill of skillEntities) {
    const name = asString(skill.name);
    if (name) skillsSet.add(name);
  }

  return {
    publicIdentifier: publicIdentifier || undefined,
    profileUrl: publicIdentifier ? `https://www.linkedin.com/in/${publicIdentifier}` : undefined,
    name: fullName,
    headline,
    summary,
    location,
    skills: Array.from(skillsSet),
    experience,
    education,
  };
}

async function backfillSkills(publicIdentifier: string, session: ResolvedSession): Promise<string[]> {
  try {
    const url = `https://www.linkedin.com/voyager/api/identity/profiles/${encodeURIComponent(publicIdentifier)}/skills?count=50&start=0`;
    const payload = await voyagerGetJson(url, session);
    const included = Array.isArray(payload.included) ? payload.included : [];
    const skills = new Set<string>();
    for (const item of included) {
      if (typeof item.name === 'string' && item.name.trim()) {
        skills.add(item.name.trim());
      }
    }
    return Array.from(skills);
  } catch {
    return [];
  }
}

async function fetchFullProfileByPublicIdInternal(
  publicIdentifier: string,
  session: ResolvedSession,
  fallbackMini?: MiniProfileInfo,
  options?: { includeSkillsBackfill?: boolean }
): Promise<{ profile: CandidateProfile; warnings: string[] }> {
  const warnings: string[] = [];
  let payload: VoyagerNormalizedPayload | undefined;
  let lastError: unknown;

  for (const decorationId of DASH_DECORATION_IDS) {
    const url = new URL('https://www.linkedin.com/voyager/api/identity/dash/profiles');
    url.searchParams.set('q', 'memberIdentity');
    url.searchParams.set('memberIdentity', publicIdentifier);
    url.searchParams.set('decorationId', decorationId);

    try {
      payload = await voyagerGetJson(url.toString(), session);
      break;
    } catch (err) {
      lastError = err;
      if (err instanceof VoyagerError && (err.code === 'endpoint_retired' || err.status === 400)) {
        continue;
      }
      throw err;
    }
  }

  if (!payload) {
    if (fallbackMini) {
      warnings.push(
        `Dash profile decoration endpoints were unavailable (${lastError instanceof Error ? lastError.message : String(lastError)}); returning MiniProfile identity from /voyager/api/me.`
      );
      return {
        profile: {
          publicIdentifier: fallbackMini.publicIdentifier,
          profileUrl: `https://www.linkedin.com/in/${fallbackMini.publicIdentifier}`,
          name: `${fallbackMini.firstName} ${fallbackMini.lastName}`.trim() || fallbackMini.publicIdentifier,
          headline: fallbackMini.headline,
          summary: '',
          location: '',
          skills: [],
          experience: [],
          education: [],
        },
        warnings,
      };
    }
    throw lastError instanceof Error
      ? lastError
      : new VoyagerError('upstream_error', 'Failed to fetch LinkedIn profile via Dash API.', 'Retry later.');
  }

  const profile = parseDashProfile(payload, fallbackMini);

  if (profile.skills.length === 0 && options?.includeSkillsBackfill !== false) {
    const backfilled = await backfillSkills(publicIdentifier, session);
    if (backfilled.length > 0) {
      profile.skills = backfilled;
    }
  }

  return { profile, warnings };
}

async function withAutoSessionRecovery<T>(
  operation: (session: ResolvedSession) => Promise<T>,
  options?: { allowPlaywrightBootstrap?: boolean }
): Promise<{ result: T; session: ResolvedSession }> {
  const initialSession = await requireSession({
    allowPlaywrightBootstrap: options?.allowPlaywrightBootstrap,
  });
  try {
    const result = await operation(initialSession);
    return { result, session: initialSession };
  } catch (err) {
    if (err instanceof VoyagerError && err.code === 'session_expired') {
      clearPersistedSession();
      const refreshed = await resolveSessionCredentials({
        forceRefresh: true,
        allowPlaywrightBootstrap: options?.allowPlaywrightBootstrap,
      });
      if (refreshed && refreshed.liAt !== initialSession.liAt) {
        const result = await operation(refreshed);
        return { result, session: refreshed };
      }
    }
    throw err;
  }
}

export function filterProfileSections(profile: CandidateProfile, sections?: string[]): Partial<CandidateProfile> {
  if (!sections || sections.length === 0) return profile;
  const normalized = new Set(sections.map((s) => s.trim().toLowerCase()));

  const result: Partial<CandidateProfile> = {
    publicIdentifier: profile.publicIdentifier,
    profileUrl: profile.profileUrl,
    name: profile.name,
  };

  if (normalized.has('headline')) result.headline = profile.headline;
  if (normalized.has('summary') || normalized.has('about')) result.summary = profile.summary;
  if (normalized.has('location')) result.location = profile.location;
  if (normalized.has('skills')) result.skills = profile.skills;
  if (normalized.has('experience')) result.experience = profile.experience;
  if (normalized.has('education')) result.education = profile.education;

  return result;
}

export async function fetchMyProfile(options?: {
  refresh?: boolean;
  sections?: string[];
}): Promise<ProfileFetchResult> {
  const initialSession = await requireSession({ allowPlaywrightBootstrap: true });
  const initialNamespace = getCredentialNamespace(initialSession.liAt);
  const initialCacheKey = `${initialNamespace}:me`;

  if (!options?.refresh) {
    const cached = readCachedProfile(initialCacheKey);
    if (cached) {
      return {
        profile: cached.profile,
        source: 'linkedin_voyager_http',
        sessionSource: initialSession.source,
        cached: true,
        fetchedAt: cached.fetchedAt,
        warnings: cached.warnings,
      };
    }
  }

  const shouldBackfillSkills =
    !options?.sections ||
    options.sections.length === 0 ||
    options.sections.some((s) => s.trim().toLowerCase() === 'skills');

  // Prefer Chrome headless TLS stack when a persistent browser profile exists so LinkedIn
  // never invalidates li_at due to a non-browser Node.js TLS fingerprint.
  const headlessBundle = await fetchMyProfilePayloadsViaHeadlessChrome(DASH_DECORATION_IDS);
  if (headlessBundle && headlessBundle.meStatus === 200 && headlessBundle.mePayload) {
    const mini = parseMiniProfile(headlessBundle.mePayload as VoyagerNormalizedPayload);
    const warnings = [...headlessBundle.warnings];
    let profile: CandidateProfile;

    if (headlessBundle.dashPayload) {
      profile = parseDashProfile(headlessBundle.dashPayload as VoyagerNormalizedPayload, mini);
    } else {
      warnings.push(
        `Dash profile decoration endpoints were unavailable (HTTP ${headlessBundle.dashStatus ?? 'unknown'}); returning MiniProfile identity from /voyager/api/me.`
      );
      profile = {
        publicIdentifier: mini.publicIdentifier,
        profileUrl: `https://www.linkedin.com/in/${mini.publicIdentifier}`,
        name: `${mini.firstName} ${mini.lastName}`.trim() || mini.publicIdentifier,
        headline: mini.headline,
        summary: '',
        location: '',
        skills: [],
        experience: [],
        education: [],
      };
    }

    if (profile.skills.length === 0 && shouldBackfillSkills && headlessBundle.skillsPayload) {
      const skillsIncluded = Array.isArray((headlessBundle.skillsPayload as VoyagerNormalizedPayload).included)
        ? ((headlessBundle.skillsPayload as VoyagerNormalizedPayload).included as VoyagerEntity[])
        : [];
      const extractedSkills = new Set<string>();
      for (const item of skillsIncluded) {
        if (typeof item.name === 'string' && item.name.trim()) {
          extractedSkills.add(item.name.trim());
        }
      }
      if (extractedSkills.size > 0) {
        profile.skills = Array.from(extractedSkills);
      }
    }

    const finalCacheKey = `${getCredentialNamespace(headlessBundle.liAt)}:me`;
    const entry = writeCachedProfile(finalCacheKey, profile, warnings);

    return {
      profile: entry.profile,
      source: 'linkedin_voyager_http',
      sessionSource: 'playwright_headless',
      cached: false,
      fetchedAt: entry.fetchedAt,
      warnings: entry.warnings,
    };
  }

  const { result, session } = await withAutoSessionRecovery(
    async (activeSession) => {
      const mePayload = await voyagerGetJson('https://www.linkedin.com/voyager/api/me', activeSession);
      const mini = parseMiniProfile(mePayload);
      return await fetchFullProfileByPublicIdInternal(mini.publicIdentifier, activeSession, mini, {
        includeSkillsBackfill: shouldBackfillSkills,
      });
    },
    { allowPlaywrightBootstrap: true }
  );

  const finalCacheKey = `${getCredentialNamespace(session.liAt)}:me`;
  const entry = writeCachedProfile(finalCacheKey, result.profile, result.warnings);

  return {
    profile: entry.profile,
    source: 'linkedin_voyager_http',
    sessionSource: session.source,
    cached: false,
    fetchedAt: entry.fetchedAt,
    warnings: entry.warnings,
  };
}

export async function fetchProfileByPublicId(
  profileIdOrUrl: string,
  options?: { refresh?: boolean; sections?: string[] }
): Promise<ProfileFetchResult> {
  const cleanedSlug = profileIdOrUrl
    .trim()
    .replace(/^https?:\/\/(?:[a-z0-9-]+\.)?linkedin\.com\/in\//i, '')
    .replace(/[/?#].*$/, '')
    .trim();

  if (!cleanedSlug) {
    throw new VoyagerError(
      'profile_not_found',
      `Invalid LinkedIn profile identifier: "${profileIdOrUrl}".`,
      'Provide a LinkedIn vanity slug (e.g. "williamhgates") or profile URL (https://www.linkedin.com/in/<slug>).'
    );
  }

  const initialSession = await requireSession();
  const initialCacheKey = `${getCredentialNamespace(initialSession.liAt)}:profile:${cleanedSlug.toLowerCase()}`;

  if (!options?.refresh) {
    const cached = readCachedProfile(initialCacheKey);
    if (cached) {
      return {
        profile: cached.profile,
        source: 'linkedin_voyager_http',
        sessionSource: initialSession.source,
        cached: true,
        fetchedAt: cached.fetchedAt,
        warnings: cached.warnings,
      };
    }
  }

  const shouldBackfillSkills =
    !options?.sections ||
    options.sections.length === 0 ||
    options.sections.some((s) => s.trim().toLowerCase() === 'skills');

  const { result, session } = await withAutoSessionRecovery(async (activeSession) => {
    return await fetchFullProfileByPublicIdInternal(cleanedSlug, activeSession, undefined, {
      includeSkillsBackfill: shouldBackfillSkills,
    });
  });

  const finalCacheKey = `${getCredentialNamespace(session.liAt)}:profile:${cleanedSlug.toLowerCase()}`;
  const entry = writeCachedProfile(finalCacheKey, result.profile, result.warnings);

  return {
    profile: entry.profile,
    source: 'linkedin_voyager_http',
    sessionSource: session.source,
    cached: false,
    fetchedAt: entry.fetchedAt,
    warnings: entry.warnings,
  };
}
