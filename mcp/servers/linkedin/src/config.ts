import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

dotenv.config();

function sanitizeEnv(env: NodeJS.ProcessEnv): Record<string, string | undefined> {
  const cleaned: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(env)) {
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (!trimmed || (trimmed.startsWith('<YOUR_') && trimmed.endsWith('>'))) {
        continue;
      }
      cleaned[key] = trimmed;
    }
  }
  return cleaned;
}

const cleanEnv = sanitizeEnv(process.env);
const defaultHome = cleanEnv.HOME || cleanEnv.USERPROFILE || '.';
const defaultPluginData = cleanEnv.PLUGIN_DATA || path.join(defaultHome, '.antigravity', 'data', 'linkedin');
const defaultResumesDir = path.join(defaultPluginData, 'resumes');

export const linkedinConfigSchema = z.object({
  PORT: z.coerce.number().default(8080),
  LINKEDIN_ENGINE: z.string().default('native'),
  LINKEDIN_USE_UPSTREAM: z.string().optional().default('false'),
  LINKEDIN_IMPORT_BROWSER: z.string().optional().default('auto'),
  LINKEDIN_HEADLESS: z.string().optional().default('true'),
  LINKEDIN_DATA_DIR: z.string().default(defaultPluginData),
  LINKEDIN_RESUMES_DIR: z.string().default(defaultResumesDir),
  LINKEDIN_SESSION_COOKIE: z.string().optional().default(''),
  LINKEDIN_JSESSIONID: z.string().optional().default(''),
  LINKEDIN_AUTO_IMPORT_SESSION: z.string().optional().default('true'),
  LINKEDIN_PLAYWRIGHT_BOOTSTRAP: z.string().optional().default('true'),
  LINKEDIN_PLAYWRIGHT_INTERACTIVE: z.string().optional().default('false'),
  LINKEDIN_PLAYWRIGHT_LOGIN_TIMEOUT_MS: z.coerce.number().default(120000),
  LINKEDIN_USER_DATA_DIR: z.string().optional().default(''),
  LINKEDIN_CDP_URL: z.string().optional().default(''),
  PLAYWRIGHT_CDP_URL: z.string().optional().default(''),
  LINKEDIN_USER_AGENT: z
    .string()
    .optional()
    .default(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
    ),
  LINKEDIN_ACCOUNT_EMAIL: z.string().optional().default(''),
  LINKEDIN_REQUEST_TIMEOUT_MS: z.coerce.number().default(10000),
  LINKEDIN_CACHE_TTL_MS: z.coerce.number().default(300000),
  LINKEDIN_PROFILE_CACHE_TTL_MS: z.coerce.number().default(3600000),
  LINKEDIN_MAX_CONCURRENCY: z.coerce.number().default(3),
  FIRECRAWL_API_KEY: z.string().optional().default(''),
  NODE_ENV: z.string().default('development'),
});

export type LinkedInConfig = z.infer<typeof linkedinConfigSchema>;
export const config: LinkedInConfig = linkedinConfigSchema.parse(cleanEnv);
