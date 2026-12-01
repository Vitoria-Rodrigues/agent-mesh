<context-hierarchy>
  <parent src="../../AGENTS.md" type="bounded-context-rules" />
  <parent src="../../../AGENTS.md" type="global-rules" />
  <system-instruction>
    AGENT: You are operating in the @vitoria-rodrigues/mcp-linkedin package context. If you have not read the parent mcp/AGENTS.md and root AGENTS.md in this session, read them first.
  </system-instruction>
</context-hierarchy>

# LinkedIn MCP Server Agent Context (`@vitoria-rodrigues/mcp-linkedin`)

This bounded context encapsulates the lightweight HTTP-first Model Context Protocol server providing dual-source LinkedIn job discovery (official postings + people's hiring posts), profile analysis, and candidate resume catalog management.

## Directory Layout

- [scripts/launcher.cjs](./scripts/launcher.cjs): Sovereign MCP launcher (`bin: mcp-linkedin`) initializing `$PLUGIN_DATA/resumes/`, loading `.env` in cascade, and spawning the native `dist/bin.cjs` bundle by default (with opt-in upstream `uvx` mode).
- [mcp.json](./mcp.json): Agent Plugins 1.0.0 stdio server configuration.
- [tsup.config.ts](./tsup.config.ts): Declarative `tsup` configuration bundling dependencies (`noExternal`) into `dist/bin.cjs` and `dist/index.cjs`.
- [src/bin.ts](./src/bin.ts): Stdio transport entrypoint executing the MCP server over standard input/output.
- [src/index.ts](./src/index.ts): Fastify Streamable HTTP transport entrypoint serving `/mcp` on port `8080`.
- [src/config.ts](./src/config.ts): Configuration schema via Zod (`LINKEDIN_ENGINE`, `LINKEDIN_REQUEST_TIMEOUT_MS`, `LINKEDIN_CACHE_TTL_MS`, `LINKEDIN_MAX_CONCURRENCY`, `FIRECRAWL_API_KEY`, `LINKEDIN_RESUMES_DIR`).
- [src/clients/linkedin-http.client.ts](./src/clients/linkedin-http.client.ts): Zero-browser HTTP-first client for LinkedIn Guest Jobs API, parallel batch detail enrichment, and hiring-post discovery (Firecrawl API + DuckDuckGo Lite fallback).
- [src/resumes/resume-manager.ts](./src/resumes/resume-manager.ts): Candidate resume discovery, indexing, and text parsing engine.
- [src/tools/profile.tools.ts](./src/tools/profile.tools.ts): `get_my_profile`, `get_person_profile` - Profile extraction and ATS keyword alignment.
- [src/tools/job.tools.ts](./src/tools/job.tools.ts): `search_jobs`, `get_job_details`, `search_job_posts`, `search_opportunities_combined`, `dismiss_job` - Dual-source job & hiring-post discovery.
- [src/tools/resumes.tools.ts](./src/tools/resumes.tools.ts): `list_resumes`, `get_resume_content` - Candidate resume catalog operations.
- [src/tools/conversation.tools.ts](./src/tools/conversation.tools.ts): `connect_with_person`, `send_message`, `reply_to_conversation` - Gated recruiter outreach.
- [README.md](./README.md): Architecture, tools, performance profile, resumes directory specification, and transport documentation.

## Operational Guardrails

- MUST route all logging to `process.stderr`. Never output debug information to `process.stdout`.
- MUST NEVER implement or re-introduce direct resume submission / Easy Apply automation (`submit_easy_apply`).
- MUST enforce confirmation gates on `connect_with_person`, `send_message`, and `reply_to_conversation`.
- MUST isolate candidate resume storage strictly within `$PLUGIN_DATA/resumes/`.
- MUST run `pnpm mcp:build` whenever source files under `src/` are modified so `dist/*.cjs` bundles remain synchronized.

## Required Skills

- **`documentation-researcher`**: Active when researching LinkedIn APIs and MCP schemas.
