import { z } from 'zod';
import {
  fetchMyProfile,
  fetchProfileByPublicId,
  filterProfileSections,
  VoyagerError,
} from '../clients/linkedin-voyager.client.js';
import { resumeManager } from '../resumes/resume-manager.js';

const getMyProfileSchema = z
  .object({
    sections: z.array(z.string()).optional(),
    refresh: z.boolean().optional().default(false),
  })
  .optional()
  .default({ refresh: false });

export const getMyProfileToolDefinition = {
  name: 'get_my_profile',
  description:
    'Retrieve the authenticated LinkedIn user profile (name, headline, summary, location, experience, education, skills) directly via lightweight Voyager HTTP calls using LINKEDIN_SESSION_COOKIE, with local caching and resume vault metadata.',
  inputSchema: {
    type: 'object',
    properties: {
      sections: {
        type: 'array',
        items: { type: 'string' },
        description:
          'Optional list of specific sections to return: headline, summary, location, experience, education, skills',
      },
      refresh: {
        type: 'boolean',
        description: 'Bypass local memory/disk profile cache and fetch fresh data from LinkedIn (default: false)',
      },
    },
  },
};

export async function handleGetMyProfileTool(args: unknown) {
  const resumes = resumeManager.listResumes();
  const resumeSummary = resumes.map((r) => ({
    filename: r.filename,
    format: r.format,
    lastModified: r.lastModified,
  }));

  try {
    const parsed = getMyProfileSchema.parse(args ?? {});

    const result = await fetchMyProfile({
      refresh: parsed.refresh,
      sections: parsed.sections,
    });

    const filteredProfile = filterProfileSections(result.profile, parsed.sections);

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              source: result.source,
              sessionSource: result.sessionSource,
              cached: result.cached,
              fetchedAt: result.fetchedAt,
              warnings: result.warnings,
              profile: filteredProfile,
              activeResumes: resumeSummary,
            },
            null,
            2
          ),
        },
      ],
    };
  } catch (err) {
    if (err instanceof VoyagerError) {
      return {
        isError: true,
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                error: {
                  code: err.code,
                  status: err.status,
                  message: err.message,
                  remediation: err.remediation,
                },
                activeResumes: resumeSummary,
              },
              null,
              2
            ),
          },
        ],
      };
    }

    const message = err instanceof Error ? err.message : String(err);
    return {
      isError: true,
      content: [{ type: 'text', text: `Failed to get profile: ${message}` }],
    };
  }
}

const getPersonProfileSchema = z.object({
  profile_id: z.string().describe('LinkedIn public username, vanity slug, or profile URL'),
  sections: z.array(z.string()).optional(),
  refresh: z.boolean().optional().default(false),
});

export const getPersonProfileToolDefinition = {
  name: 'get_person_profile',
  description:
    'Retrieve profile details of a LinkedIn member, hiring manager, or recruiter using lightweight Voyager HTTP requests.',
  inputSchema: {
    type: 'object',
    properties: {
      profile_id: {
        type: 'string',
        description: 'LinkedIn vanity slug (e.g. "satyanadella") or profile URL',
      },
      sections: {
        type: 'array',
        items: { type: 'string' },
        description: 'Optional list of specific profile sections to return',
      },
      refresh: {
        type: 'boolean',
        description: 'Bypass local cache and fetch fresh profile data (default: false)',
      },
    },
    required: ['profile_id'],
  },
};

export async function handleGetPersonProfileTool(args: unknown) {
  try {
    const parsed = getPersonProfileSchema.parse(args);

    const result = await fetchProfileByPublicId(parsed.profile_id, {
      refresh: parsed.refresh,
      sections: parsed.sections,
    });

    const filteredProfile = filterProfileSections(result.profile, parsed.sections);

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              source: result.source,
              sessionSource: result.sessionSource,
              cached: result.cached,
              fetchedAt: result.fetchedAt,
              warnings: result.warnings,
              profile: filteredProfile,
            },
            null,
            2
          ),
        },
      ],
    };
  } catch (err) {
    if (err instanceof VoyagerError) {
      return {
        isError: true,
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                error: {
                  code: err.code,
                  status: err.status,
                  message: err.message,
                  remediation: err.remediation,
                },
              },
              null,
              2
            ),
          },
        ],
      };
    }

    const message = err instanceof Error ? err.message : String(err);
    return {
      isError: true,
      content: [{ type: 'text', text: `Failed to get person profile: ${message}` }],
    };
  }
}
