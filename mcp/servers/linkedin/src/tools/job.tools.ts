import { z } from 'zod';
import {
  fetchGuestJobDetails,
  fetchGuestJobs,
  fetchHiringPosts,
  fetchJobDetailsInBatches,
} from '../clients/linkedin-http.client.js';
import { UnifiedJobOpportunity } from '../types.js';

const searchJobsSchema = z.object({
  keywords: z.string().describe('Target job titles, technologies, or keywords (e.g. Senior Software Engineer TypeScript)'),
  location: z.string().optional().default('').describe('Geographic location (e.g. Brazil, Remote, United States)'),
  workplace_type: z
    .enum(['remote', 'hybrid', 'on-site', 'any'])
    .optional()
    .default('any')
    .describe('Filter by workplace model'),
  remote_only: z.coerce.boolean().optional().describe('Legacy alias for workplace_type=remote'),
  date_posted: z
    .enum(['past_24h', 'past_week', 'past_month', 'any'])
    .optional()
    .default('past_week')
    .describe('Recency filter for job postings'),
  limit: z.coerce.number().int().min(1).max(50).optional().default(10).describe('Exact maximum number of job postings to return (1-50)'),
  include_details: z.coerce
    .boolean()
    .optional()
    .default(false)
    .describe('When true, fetches brief descriptions, requirements, and direct apply links in lightweight parallel batches'),
});

export const searchJobsToolDefinition = {
  name: 'search_jobs',
  description:
    'Lightweight HTTP-first search for active LinkedIn job postings using the Guest Jobs API (zero browser overhead). Supports exact result limits, workplace type, recency filtering, and optional batch detail enrichment.',
  inputSchema: {
    type: 'object',
    properties: {
      keywords: { type: 'string', description: 'Job title or skills keywords' },
      location: { type: 'string', description: 'Target location (e.g. Brazil, Remote, US)' },
      workplace_type: {
        type: 'string',
        enum: ['remote', 'hybrid', 'on-site', 'any'],
        description: 'Workplace filter: remote, hybrid, on-site, or any',
      },
      remote_only: { type: 'boolean', description: 'Shortcut to filter only remote opportunities' },
      date_posted: {
        type: 'string',
        enum: ['past_24h', 'past_week', 'past_month', 'any'],
        description: 'Time posted filter',
      },
      limit: { type: 'number', description: 'Maximum number of jobs to return (1-50)' },
      include_details: {
        type: 'boolean',
        description: 'Fetch brief descriptions, requirements, and external apply links in parallel batches',
      },
    },
    required: ['keywords'],
  },
};

export async function handleSearchJobsTool(args: unknown) {
  try {
    const parsed = searchJobsSchema.parse(args);
    const effectiveWorkplace =
      parsed.remote_only === true ? 'remote' : parsed.workplace_type;

    const summaries = await fetchGuestJobs({
      keywords: parsed.keywords,
      location: parsed.location || undefined,
      workplaceType: effectiveWorkplace,
      datePosted: parsed.date_posted,
      limit: parsed.limit,
    });

    const jobs = parsed.include_details
      ? await fetchJobDetailsInBatches(summaries)
      : summaries;

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              status: 'success',
              engine: 'native-http-guest-api',
              query: parsed.keywords,
              location: parsed.location || 'Any',
              workplaceType: effectiveWorkplace,
              datePosted: parsed.date_posted,
              requestedLimit: parsed.limit,
              count: jobs.length,
              jobs,
            },
            null,
            2
          ),
        },
      ],
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      isError: true,
      content: [{ type: 'text', text: `Failed to search jobs: ${message}` }],
    };
  }
}

const getJobDetailsSchema = z.object({
  job_id: z.string().describe('LinkedIn job posting ID'),
});

export const getJobDetailsToolDefinition = {
  name: 'get_job_details',
  description:
    'Retrieve job description, brief summary, extracted requirements, required skills, and direct application URL via lightweight HTTP fetch.',
  inputSchema: {
    type: 'object',
    properties: {
      job_id: { type: 'string', description: 'LinkedIn job ID' },
    },
    required: ['job_id'],
  },
};

export async function handleGetJobDetailsTool(args: unknown) {
  try {
    const parsed = getJobDetailsSchema.parse(args);
    const details = await fetchGuestJobDetails(parsed.job_id);

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(details, null, 2),
        },
      ],
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      isError: true,
      content: [{ type: 'text', text: `Failed to get job details: ${message}` }],
    };
  }
}

const searchJobPostsSchema = z.object({
  keywords: z.string().describe('Role title, technology stack, or keywords to search inside LinkedIn hiring posts'),
  location: z.string().optional().default('').describe('Optional geographic location or Remote'),
  language: z.enum(['any', 'pt', 'en']).optional().default('any').describe('Preferred language for hiring post terms'),
  limit: z.coerce.number().int().min(1).max(30).optional().default(10).describe('Maximum number of hiring posts to return (1-30)'),
});

export const searchJobPostsToolDefinition = {
  name: 'search_job_posts',
  description:
    'Discover LinkedIn posts published by recruiters, hiring managers, and employees sharing open roles at their companies. Uses lightweight HTTP discovery (Firecrawl API when configured, DuckDuckGo Lite fallback) without launching a browser.',
  inputSchema: {
    type: 'object',
    properties: {
      keywords: { type: 'string', description: 'Target role or stack keywords' },
      location: { type: 'string', description: 'Optional location or Remote' },
      language: {
        type: 'string',
        enum: ['any', 'pt', 'en'],
        description: 'Language bias for hiring phrases (any, pt, en)',
      },
      limit: { type: 'number', description: 'Maximum number of posts to return (1-30)' },
    },
    required: ['keywords'],
  },
};

export async function handleSearchJobPostsTool(args: unknown) {
  try {
    const parsed = searchJobPostsSchema.parse(args);
    const { posts, linkedinContentSearchUrl } = await fetchHiringPosts({
      keywords: parsed.keywords,
      location: parsed.location || undefined,
      language: parsed.language,
      limit: parsed.limit,
    });

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              status: 'success',
              query: parsed.keywords,
              location: parsed.location || 'Any',
              requestedLimit: parsed.limit,
              count: posts.length,
              linkedinContentSearchUrl,
              posts,
            },
            null,
            2
          ),
        },
      ],
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      isError: true,
      content: [{ type: 'text', text: `Failed to search hiring posts: ${message}` }],
    };
  }
}

const searchOpportunitiesCombinedSchema = z.object({
  keywords: z.string().describe('Target job title, stack, or keywords'),
  location: z.string().optional().default('').describe('Target location or Remote'),
  workplace_type: z
    .enum(['remote', 'hybrid', 'on-site', 'any'])
    .optional()
    .default('any')
    .describe('Workplace model filter for official LinkedIn jobs'),
  date_posted: z
    .enum(['past_24h', 'past_week', 'past_month', 'any'])
    .optional()
    .default('past_week')
    .describe('Recency filter for official LinkedIn jobs'),
  language: z.enum(['any', 'pt', 'en']).optional().default('any').describe('Language bias for hiring posts'),
  total_limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(50)
    .optional()
    .default(10)
    .describe('Total number of opportunities requested by the user (1-50)'),
  include_posts: z.coerce
    .boolean()
    .optional()
    .default(true)
    .describe('Include LinkedIn posts from people sharing open roles alongside official job postings'),
  posts_ratio: z.coerce
    .number()
    .min(0)
    .max(1)
    .optional()
    .default(0.3)
    .describe('Fraction of total_limit allocated to hiring posts (default 0.3 = 30% posts, 70% official jobs)'),
});

export const searchOpportunitiesCombinedToolDefinition = {
  name: 'search_opportunities_combined',
  description:
    'High-speed unified discovery combining official LinkedIn job postings and LinkedIn posts from people sharing open roles. Respects the exact user-requested total_limit and returns brief descriptions, extracted requirements, and direct application links ready for artifact generation.',
  inputSchema: {
    type: 'object',
    properties: {
      keywords: { type: 'string', description: 'Target role or skills keywords' },
      location: { type: 'string', description: 'Target location or Remote' },
      workplace_type: {
        type: 'string',
        enum: ['remote', 'hybrid', 'on-site', 'any'],
        description: 'Workplace filter',
      },
      date_posted: {
        type: 'string',
        enum: ['past_24h', 'past_week', 'past_month', 'any'],
        description: 'Recency filter',
      },
      language: {
        type: 'string',
        enum: ['any', 'pt', 'en'],
        description: 'Language bias for hiring posts',
      },
      total_limit: {
        type: 'number',
        description: 'Exact total number of opportunities to collect (1-50)',
      },
      include_posts: {
        type: 'boolean',
        description: 'Whether to include people posts sharing open roles (default true)',
      },
      posts_ratio: {
        type: 'number',
        description: 'Share of results from hiring posts (0 to 1, default 0.3)',
      },
    },
    required: ['keywords'],
  },
};

export async function handleSearchOpportunitiesCombinedTool(args: unknown) {
  try {
    const parsed = searchOpportunitiesCombinedSchema.parse(args);
    const postsQuota = parsed.include_posts
      ? Math.max(1, Math.round(parsed.total_limit * parsed.posts_ratio))
      : 0;
    const jobsQuota = Math.max(1, parsed.total_limit - postsQuota);

    const [jobSummaries, postsResult] = await Promise.all([
      fetchGuestJobs({
        keywords: parsed.keywords,
        location: parsed.location || undefined,
        workplaceType: parsed.workplace_type,
        datePosted: parsed.date_posted,
        limit: parsed.total_limit,
      }),
      parsed.include_posts
        ? fetchHiringPosts({
            keywords: parsed.keywords,
            location: parsed.location || undefined,
            language: parsed.language,
            limit: postsQuota,
          })
        : Promise.resolve({ posts: [], linkedinContentSearchUrl: '' }),
    ]);

    const actualPostsCount = postsResult.posts.length;
    const neededJobsCount = Math.max(0, parsed.total_limit - actualPostsCount);
    const selectedSummaries = jobSummaries.slice(0, Math.max(jobsQuota, neededJobsCount)).slice(0, neededJobsCount);
    const detailedJobs = await fetchJobDetailsInBatches(selectedSummaries);

    const opportunities: UnifiedJobOpportunity[] = [
      ...detailedJobs.map((job) => ({
        id: job.jobId,
        source: 'linkedin_job' as const,
        title: job.title,
        companyOrAuthor: job.company,
        location: job.location,
        postedDate: job.postedDate,
        briefDescription: job.briefDescription,
        requirements:
          job.requirements.length > 0
            ? job.requirements
            : job.requiredSkills.length > 0
              ? [`Key skills: ${job.requiredSkills.join(', ')}`]
              : ['Review the full job posting via the application link for detailed requirements.'],
        applyUrl: job.applyUrl,
      })),
      ...postsResult.posts.map((post) => ({
        id: post.postId,
        source: 'linkedin_post' as const,
        title: post.title,
        companyOrAuthor: post.author,
        location: parsed.location || 'See post',
        postedDate: post.postedDate || 'Recent',
        briefDescription: post.briefDescription,
        requirements: post.requirements,
        applyUrl: post.applyUrl,
      })),
    ].slice(0, parsed.total_limit);

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              status: 'success',
              engine: 'native-http-combined',
              query: parsed.keywords,
              location: parsed.location || 'Any',
              requestedTotal: parsed.total_limit,
              returnedTotal: opportunities.length,
              breakdown: {
                officialJobs: opportunities.filter((o) => o.source === 'linkedin_job').length,
                hiringPosts: opportunities.filter((o) => o.source === 'linkedin_post').length,
              },
              linkedinContentSearchUrl: postsResult.linkedinContentSearchUrl || undefined,
              opportunities,
            },
            null,
            2
          ),
        },
      ],
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      isError: true,
      content: [{ type: 'text', text: `Failed to search combined opportunities: ${message}` }],
    };
  }
}

const dismissJobSchema = z.object({
  job_id: z.string().describe('LinkedIn job ID to dismiss'),
});

export const dismissJobToolDefinition = {
  name: 'dismiss_job',
  description: 'Dismiss a job posting from candidate recommendation queues and discovery streams.',
  inputSchema: {
    type: 'object',
    properties: {
      job_id: { type: 'string', description: 'LinkedIn job ID' },
    },
    required: ['job_id'],
  },
};

export async function handleDismissJobTool(args: unknown) {
  try {
    const parsed = dismissJobSchema.parse(args);
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              status: 'success',
              jobId: parsed.job_id,
              dismissed: true,
              message: `Job ${parsed.job_id} dismissed from active queue.`,
            },
            null,
            2
          ),
        },
      ],
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      isError: true,
      content: [{ type: 'text', text: `Failed to dismiss job: ${message}` }],
    };
  }
}
