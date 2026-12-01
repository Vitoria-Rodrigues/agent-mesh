import { config } from '../config.js';
import {
  HiringPostSummary,
  JobDetails,
  JobPostingSummary,
  WorkplaceType,
} from '../types.js';

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();

const DEFAULT_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9,pt-BR;q=0.8',
  'Cache-Control': 'no-cache',
};

const KNOWN_SKILLS = [
  'TypeScript',
  'JavaScript',
  'Node.js',
  'React',
  'Next.js',
  'Vue',
  'Angular',
  'Python',
  'Go',
  'Golang',
  'Rust',
  'Java',
  'Spring',
  'C#',
  '.NET',
  'PHP',
  'Ruby',
  'Rails',
  'SQL',
  'PostgreSQL',
  'MySQL',
  'MongoDB',
  'Redis',
  'Kafka',
  'RabbitMQ',
  'GraphQL',
  'REST',
  'Fastify',
  'Express',
  'NestJS',
  'Docker',
  'Kubernetes',
  'AWS',
  'GCP',
  'Azure',
  'Terraform',
  'CI/CD',
  'Git',
  'Playwright',
  'MCP',
  'LLM',
  'AI',
  'Machine Learning',
  'Tailwind',
  'Microservices',
  'Linux',
];

function getCached<T>(key: string): T | undefined {
  const entry = memoryCache.get(key);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) {
    memoryCache.delete(key);
    return undefined;
  }
  return entry.value as T;
}

function setCached<T>(key: string, value: T, ttlMs = config.LINKEDIN_CACHE_TTL_MS): void {
  if (memoryCache.size > 200) {
    const firstKey = memoryCache.keys().next().value;
    if (firstKey) memoryCache.delete(firstKey);
  }
  memoryCache.set(key, {
    expiresAt: Date.now() + ttlMs,
    value,
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&#x2F;/g, '/')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)));
}

function stripHtml(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<li[^>]*>/gi, '\n- ')
      .replace(/<\/?(p|div|br|h[1-6]|ul|ol)[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractFirstMatch(html: string, regex: RegExp): string {
  const match = html.match(regex);
  return match && match[1] ? stripHtml(match[1]).replace(/\s+/g, ' ').trim() : '';
}

function extractSkillsFromText(text: string): string[] {
  const found: string[] = [];
  for (const skill of KNOWN_SKILLS) {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(?:^|[^A-Za-z0-9])${escaped}(?:$|[^A-Za-z0-9])`, 'i');
    if (regex.test(text)) {
      found.push(skill);
    }
  }
  return found;
}

function extractRequirementsFromDescription(plainText: string): string[] {
  const lines = plainText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const requirements: string[] = [];
  let inRequirementsSection = false;

  const startSectionRegex =
    /(requirements|qualifications|what you bring|must have|skills|requisitos|qualifica|perfil|conhecimentos|diferenciais|experi[eê]ncia)/i;
  const stopSectionRegex =
    /(benefits|perks|about us|who we are|benef[ií]cios|sobre a empresa|what we offer|o que oferecemos)/i;

  for (const line of lines) {
    if (startSectionRegex.test(line) && line.length < 90) {
      inRequirementsSection = true;
      continue;
    }
    if (inRequirementsSection && stopSectionRegex.test(line) && line.length < 90) {
      inRequirementsSection = false;
      continue;
    }

    const isBullet = /^[-*•]/.test(line);
    const cleaned = line.replace(/^[-*•]\s*/, '').trim();
    if (!cleaned || cleaned.length < 10) continue;

    if (inRequirementsSection && (isBullet || cleaned.length <= 220)) {
      requirements.push(cleaned);
      if (requirements.length >= 8) break;
    }
  }

  if (requirements.length === 0) {
    const bulletLines = lines
      .filter((l) => /^[-*•]/.test(l))
      .map((l) => l.replace(/^[-*•]\s*/, '').trim())
      .filter((l) => l.length >= 12 && l.length <= 220);

    for (const item of bulletLines.slice(0, 6)) {
      requirements.push(item);
    }
  }

  if (requirements.length === 0) {
    const skills = extractSkillsFromText(plainText);
    if (skills.length > 0) {
      requirements.push(`Key technologies mentioned: ${skills.join(', ')}`);
    }
  }

  return requirements;
}

function buildBriefDescription(plainText: string, maxLength = 320): string {
  const normalized = plainText.replace(/\s+/g, ' ').trim();
  if (!normalized) return 'No description available.';
  if (normalized.length <= maxLength) return normalized;
  const sliced = normalized.slice(0, maxLength);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > 120 ? sliced.slice(0, lastSpace) : sliced).trim()}...`;
}

function inferWorkplaceType(text: string): WorkplaceType {
  const lower = text.toLowerCase();
  if (lower.includes('remote') || lower.includes('remoto') || lower.includes('home office')) {
    return 'remote';
  }
  if (lower.includes('hybrid') || lower.includes('híbrido') || lower.includes('hibrido')) {
    return 'hybrid';
  }
  if (lower.includes('on-site') || lower.includes('onsite') || lower.includes('presencial')) {
    return 'on-site';
  }
  return 'unknown';
}

function mapWorkplaceFilter(workplaceType?: string): string | undefined {
  switch ((workplaceType || '').toLowerCase()) {
    case 'on-site':
    case 'onsite':
      return '1';
    case 'remote':
      return '2';
    case 'hybrid':
      return '3';
    default:
      return undefined;
  }
}

function mapDatePostedFilter(datePosted?: string): string | undefined {
  switch ((datePosted || '').toLowerCase()) {
    case 'past_24h':
    case '24h':
      return 'r86400';
    case 'past_week':
    case 'week':
      return 'r604800';
    case 'past_month':
    case 'month':
      return 'r2592000';
    default:
      return undefined;
  }
}

async function fetchTextWithTimeout(url: string, headers: Record<string, string> = DEFAULT_HEADERS): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.LINKEDIN_REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers,
      signal: controller.signal,
      redirect: 'follow',
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ${response.statusText} for ${url}`);
    }
    return await response.text();
  } finally {
    clearTimeout(timeout);
  }
}

export interface GuestJobSearchParams {
  keywords: string;
  location?: string;
  workplaceType?: 'remote' | 'hybrid' | 'on-site' | 'any';
  datePosted?: 'past_24h' | 'past_week' | 'past_month' | 'any';
  limit: number;
}

export async function fetchGuestJobs(params: GuestJobSearchParams): Promise<JobPostingSummary[]> {
  const safeLimit = Math.max(1, Math.min(params.limit, 50));
  const cacheKey = `guest_jobs:${JSON.stringify({ ...params, limit: safeLimit })}`;
  const cached = getCached<JobPostingSummary[]>(cacheKey);
  if (cached) return cached;

  const jobs: JobPostingSummary[] = [];
  const seenIds = new Set<string>();
  const maxPages = Math.min(Math.ceil(safeLimit / 25) + 1, 3);

  for (let page = 0; page < maxPages && jobs.length < safeLimit; page++) {
    const url = new URL('https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search');
    url.searchParams.set('keywords', params.keywords);
    if (params.location) {
      url.searchParams.set('location', params.location);
    }
    const wt = mapWorkplaceFilter(params.workplaceType);
    if (wt) url.searchParams.set('f_WT', wt);

    const tpr = mapDatePostedFilter(params.datePosted);
    if (tpr) url.searchParams.set('f_TPR', tpr);

    url.searchParams.set('start', String(page * 25));

    if (page > 0) {
      await sleep(350);
    }

    let html: string;
    try {
      html = await fetchTextWithTimeout(url.toString());
    } catch {
      break;
    }

    const cardBlocks = html.split(/<li[^>]*>/i).slice(1);
    if (cardBlocks.length === 0) break;

    for (const block of cardBlocks) {
      if (jobs.length >= safeLimit) break;

      const idMatch =
        block.match(/data-entity-urn="urn:li:jobPosting:(\d+)"/i) ||
        block.match(/linkedin\.com\/jobs\/view\/[^"/?]*-(\d+)/i) ||
        block.match(/linkedin\.com\/jobs\/view\/(\d+)/i);

      if (!idMatch?.[1]) continue;
      const jobId = idMatch[1];
      if (seenIds.has(jobId)) continue;
      seenIds.add(jobId);

      const title =
        extractFirstMatch(block, /<h3[^>]*base-search-card__title[^>]*>([\s\S]*?)<\/h3>/i) ||
        extractFirstMatch(block, /<span[^>]*sr-only[^>]*>([\s\S]*?)<\/span>/i) ||
        'Untitled Role';

      const company =
        extractFirstMatch(block, /<h4[^>]*base-search-card__subtitle[^>]*>([\s\S]*?)<\/h4>/i) ||
        'Unknown Company';

      const location =
        extractFirstMatch(block, /<span[^>]*job-search-card__location[^>]*>([\s\S]*?)<\/span>/i) ||
        params.location ||
        'Not specified';

      const postedDate =
        extractFirstMatch(block, /<time[^>]*>([\s\S]*?)<\/time>/i) || 'Recent';

      const linkedinUrl = `https://www.linkedin.com/jobs/view/${jobId}/`;
      const workplaceType =
        params.workplaceType && params.workplaceType !== 'any'
          ? params.workplaceType
          : inferWorkplaceType(`${title} ${location}`);

      jobs.push({
        jobId,
        source: 'linkedin_job',
        title,
        company,
        location,
        workplaceType,
        postedDate,
        applyUrl: linkedinUrl,
        linkedinUrl,
      });
    }
  }

  setCached(cacheKey, jobs);
  return jobs;
}

function cleanExternalApplyUrl(rawUrl: string): string | undefined {
  const decoded = decodeHtmlEntities(rawUrl).trim();
  if (!decoded.startsWith('http')) return undefined;
  try {
    const parsed = new URL(decoded);
    const redirectedUrl = parsed.searchParams.get('url');
    if (redirectedUrl && redirectedUrl.startsWith('http')) {
      return redirectedUrl;
    }
    return decoded;
  } catch {
    return decoded;
  }
}

export async function fetchGuestJobDetails(jobId: string): Promise<JobDetails> {
  const cacheKey = `guest_job_detail:${jobId}`;
  const cached = getCached<JobDetails>(cacheKey);
  if (cached) return cached;

  const url = `https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/${encodeURIComponent(jobId)}`;
  const html = await fetchTextWithTimeout(url);

  const title =
    extractFirstMatch(html, /<h2[^>]*top-card-layout__title[^>]*>([\s\S]*?)<\/h2>/i) ||
    extractFirstMatch(html, /<h1[^>]*>([\s\S]*?)<\/h1>/i) ||
    'Untitled Role';

  const company =
    extractFirstMatch(html, /<a[^>]*topcard__org-name-link[^>]*>([\s\S]*?)<\/a>/i) ||
    extractFirstMatch(html, /<span[^>]*topcard__flavor[^>]*>([\s\S]*?)<\/span>/i) ||
    'Unknown Company';

  const location =
    extractFirstMatch(html, /<span[^>]*topcard__flavor--bullet[^>]*>([\s\S]*?)<\/span>/i) ||
    'Not specified';

  const postedDate =
    extractFirstMatch(html, /<span[^>]*posted-time-ago__text[^>]*>([\s\S]*?)<\/span>/i) ||
    'Recent';

  const descriptionRaw =
    html.match(/<div[^>]*show-more-less-html__markup[^>]*>([\s\S]*?)<\/div>/i)?.[1] ||
    html.match(/<section[^>]*description[^>]*>([\s\S]*?)<\/section>/i)?.[1] ||
    '';

  const description = stripHtml(descriptionRaw);
  const briefDescription = buildBriefDescription(description);
  const requirements = extractRequirementsFromDescription(description);
  const requiredSkills = extractSkillsFromText(`${title}\n${description}`);

  const criteriaMatches = [...html.matchAll(/<h3[^>]*description__job-criteria-subheader[^>]*>([\s\S]*?)<\/h3>[\s\S]*?<span[^>]*description__job-criteria-text[^>]*>([\s\S]*?)<\/span>/gi)];
  let seniorityLevel: string | undefined;
  let employmentType: string | undefined;

  for (const match of criteriaMatches) {
    const label = stripHtml(match[1]).toLowerCase();
    const val = stripHtml(match[2]).trim();
    if (label.includes('seniority') || label.includes('nível')) {
      seniorityLevel = val;
    } else if (label.includes('employment') || label.includes('tipo de emprego')) {
      employmentType = val;
    }
  }

  const codeApplyMatch = html.match(/<code[^>]*id="applyUrl"[^>]*><!--"([^"]+)"--><\/code>/i);
  const anchorApplyMatch = html.match(/<a[^>]*data-tracking-control-name="public_jobs_apply-link[^"]*"[^>]*href="([^"]+)"/i);
  const externalApplyUrl =
    (codeApplyMatch?.[1] && cleanExternalApplyUrl(codeApplyMatch[1])) ||
    (anchorApplyMatch?.[1] && cleanExternalApplyUrl(anchorApplyMatch[1])) ||
    undefined;

  const linkedinUrl = `https://www.linkedin.com/jobs/view/${jobId}/`;
  const details: JobDetails = {
    jobId,
    source: 'linkedin_job',
    title,
    company,
    location,
    workplaceType: inferWorkplaceType(`${title} ${location} ${description}`),
    postedDate,
    applyUrl: externalApplyUrl || linkedinUrl,
    linkedinUrl,
    externalApplyUrl,
    briefDescription,
    description,
    requirements,
    requiredSkills,
    seniorityLevel,
    employmentType,
  };

  setCached(cacheKey, details);
  return details;
}

export async function fetchJobDetailsInBatches(
  summaries: JobPostingSummary[],
  maxConcurrency = config.LINKEDIN_MAX_CONCURRENCY
): Promise<JobDetails[]> {
  const concurrency = Math.max(1, Math.min(maxConcurrency, 4));
  const results: JobDetails[] = [];

  for (let i = 0; i < summaries.length; i += concurrency) {
    const batch = summaries.slice(i, i + concurrency);
    const settled = await Promise.all(
      batch.map(async (job) => {
        try {
          return await fetchGuestJobDetails(job.jobId);
        } catch {
          return {
            ...job,
            briefDescription: job.snippet || `${job.title} at ${job.company} (${job.location}).`,
            description: job.snippet || '',
            requirements: [],
            requiredSkills: extractSkillsFromText(job.title),
          } as JobDetails;
        }
      })
    );
    results.push(...settled);
    if (i + concurrency < summaries.length) {
      await sleep(300);
    }
  }

  return results;
}

export interface HiringPostsSearchParams {
  keywords: string;
  location?: string;
  language?: 'any' | 'pt' | 'en';
  limit: number;
}

export function buildLinkedInContentSearchUrl(keywords: string, location?: string): string {
  const query = [keywords, location].filter(Boolean).join(' ').trim();
  const encoded = encodeURIComponent(`${query} hiring OR vaga OR contratando`);
  return `https://www.linkedin.com/search/results/content/?keywords=${encoded}&sortBy=%22date_posted%22`;
}

function extractAuthorFromPostUrl(url: string, fallbackTitle: string): string {
  const match = url.match(/linkedin\.com\/posts\/([^_/?#]+)/i);
  if (match?.[1]) {
    return match[1]
      .split('-')
      .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ''))
      .join(' ')
      .trim();
  }
  const titlePrefix = fallbackTitle.split(/[:|\-–]/)[0]?.trim();
  return titlePrefix && titlePrefix.length <= 60 ? titlePrefix : 'LinkedIn Member';
}

function buildHiringPostQuery(params: HiringPostsSearchParams): string {
  const hiringTerms =
    params.language === 'pt'
      ? '("vaga" OR "estamos contratando" OR "vagas abertas" OR "oportunidade")'
      : params.language === 'en'
        ? '("hiring" OR "we\'re hiring" OR "open role" OR "join our team")'
        : '("hiring" OR "vaga" OR "contratando" OR "open role")';

  const locationPart =
    params.location && params.location.toLowerCase() !== 'any' ? ` ${params.location}` : '';

  return `site:linkedin.com/posts ${hiringTerms} ${params.keywords}${locationPart}`.trim();
}

async function searchPostsViaFirecrawl(
  query: string,
  limit: number
): Promise<HiringPostSummary[]> {
  if (!config.FIRECRAWL_API_KEY) return [];

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.LINKEDIN_REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch('https://api.firecrawl.dev/v1/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.FIRECRAWL_API_KEY}`,
      },
      body: JSON.stringify({
        query,
        limit,
        scrapeOptions: {
          formats: ['markdown'],
          onlyMainContent: true,
        },
      }),
      signal: controller.signal,
    });

    if (!response.ok) return [];
    const payload = (await response.json()) as {
      data?: Array<{
        url?: string;
        title?: string;
        description?: string;
        markdown?: string;
      }>;
    };

    const items = payload.data || [];
    const posts: HiringPostSummary[] = [];

    for (const item of items) {
      if (!item.url || !item.url.includes('linkedin.com/')) continue;
      const content = item.markdown || item.description || item.title || '';
      const requirements = extractRequirementsFromDescription(content);
      const skills = extractSkillsFromText(content);
      const mergedReqs =
        requirements.length > 0
          ? requirements
          : skills.length > 0
            ? [`Technologies mentioned in post: ${skills.join(', ')}`]
            : ['See original LinkedIn post for full role requirements and application instructions.'];

      posts.push({
        postId: Buffer.from(item.url).toString('base64url').slice(0, 16),
        source: 'linkedin_post',
        author: extractAuthorFromPostUrl(item.url, item.title || ''),
        title: (item.title || 'LinkedIn Hiring Post').replace(/\s*\|\s*LinkedIn\s*$/i, '').trim(),
        briefDescription: buildBriefDescription(item.description || content, 280),
        requirements: mergedReqs,
        applyUrl: item.url,
        discoveryProvider: 'firecrawl',
      });
      if (posts.length >= limit) break;
    }

    return posts;
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

function unwrapDuckDuckGoUrl(rawHref: string): string {
  const decoded = decodeHtmlEntities(rawHref);
  try {
    const parsed = new URL(decoded.startsWith('//') ? `https:${decoded}` : decoded);
    const uddg = parsed.searchParams.get('uddg');
    if (uddg) return decodeURIComponent(uddg);
    return parsed.toString();
  } catch {
    return decoded;
  }
}

async function searchPostsViaDuckDuckGoLite(
  query: string,
  limit: number
): Promise<HiringPostSummary[]> {
  const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
  let html: string;
  try {
    html = await fetchTextWithTimeout(url);
  } catch {
    return [];
  }

  const blocks = html.split(/class="result results_links/i).slice(1);
  const posts: HiringPostSummary[] = [];
  const seenUrls = new Set<string>();

  for (const block of blocks) {
    if (posts.length >= limit) break;

    const linkMatch = block.match(/class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!linkMatch) continue;

    const resolvedUrl = unwrapDuckDuckGoUrl(linkMatch[1]);
    if (!resolvedUrl.includes('linkedin.com/posts') && !resolvedUrl.includes('linkedin.com/feed/update')) {
      continue;
    }
    if (seenUrls.has(resolvedUrl)) continue;
    seenUrls.add(resolvedUrl);

    const rawTitle = stripHtml(linkMatch[2]).replace(/\s*\|\s*LinkedIn\s*$/i, '').trim();
    const snippet =
      extractFirstMatch(block, /class="result__snippet"[^>]*>([\s\S]*?)<\/a>/i) ||
      extractFirstMatch(block, /class="result__snippet"[^>]*>([\s\S]*?)<\/div>/i) ||
      '';

    const combinedText = `${rawTitle}\n${snippet}`;
    const skills = extractSkillsFromText(combinedText);
    const requirements =
      skills.length > 0
        ? [`Technologies/skills referenced: ${skills.join(', ')}`]
        : ['Check original LinkedIn post for detailed role requirements and contact instructions.'];

    posts.push({
      postId: Buffer.from(resolvedUrl).toString('base64url').slice(0, 16),
      source: 'linkedin_post',
      author: extractAuthorFromPostUrl(resolvedUrl, rawTitle),
      title: rawTitle || 'LinkedIn Hiring Post',
      briefDescription: buildBriefDescription(snippet || rawTitle, 280),
      requirements,
      applyUrl: resolvedUrl,
      discoveryProvider: 'duckduckgo_lite',
    });
  }

  return posts;
}

export async function fetchHiringPosts(params: HiringPostsSearchParams): Promise<{
  posts: HiringPostSummary[];
  linkedinContentSearchUrl: string;
}> {
  const safeLimit = Math.max(1, Math.min(params.limit, 30));
  const cacheKey = `hiring_posts:${JSON.stringify({ ...params, limit: safeLimit })}`;
  const cached = getCached<{ posts: HiringPostSummary[]; linkedinContentSearchUrl: string }>(cacheKey);
  if (cached) return cached;

  const query = buildHiringPostQuery(params);
  const linkedinContentSearchUrl = buildLinkedInContentSearchUrl(params.keywords, params.location);

  let posts = await searchPostsViaFirecrawl(query, safeLimit);
  if (posts.length === 0) {
    posts = await searchPostsViaDuckDuckGoLite(query, safeLimit);
  }

  const result = { posts, linkedinContentSearchUrl };
  setCached(cacheKey, result);
  return result;
}
