# LinkedIn MCP Server (`@vitoria-rodrigues/mcp-linkedin`)

Lightweight, HTTP-first dual-transport Model Context Protocol server for LinkedIn job discovery (official postings + people's hiring posts), profile analysis, and candidate resume catalog management. Exposes tools over both Stdio (`dist/bin.cjs` via `scripts/launcher.cjs`) and Streamable HTTP at `/mcp` on port `8080` (`dist/index.cjs`).

---

## Technology Stack

| Layer             | Technology                                               |
| :---------------- | :------------------------------------------------------- |
| Runtime           | Node.js 20+ (Node.js 22 LTS recommended)                 |
| HTTP Client       | Native Node.js `fetch` (zero browser / Chromium overhead)|
| Bundler           | `tsup` (`noExternal` self-contained CommonJS bundles)    |
| HTTP server       | Fastify 5                                                |
| MCP transport     | `@modelcontextprotocol/sdk` (Stdio & Streamable HTTP)    |
| Schema validation | Zod                                                      |
| Language          | TypeScript 6                                             |

---

## Available Tools

| Tool                            | Description                                                                             | Required Params              | Safety Level |
| :------------------------------ | :-------------------------------------------------------------------------------------- | :--------------------------- | :----------- |
| `search_opportunities_combined` | Unified lightweight search combining official jobs + people's hiring posts up to `total_limit`. | `keywords`                   | Read-Only    |
| `search_jobs`                   | Queries official LinkedIn jobs via Guest Jobs API with workplace/date/limit filters.    | `keywords`                   | Read-Only    |
| `search_job_posts`              | Discovers LinkedIn posts from people sharing open roles (Firecrawl / DuckDuckGo Lite).  | `keywords`                   | Read-Only    |
| `get_job_details`               | Fetches brief description, extracted requirements, skills, and direct apply URL.        | `job_id`                     | Read-Only    |
| `dismiss_job`                   | Dismisses a job from discovery queues.                                                  | `job_id`                     | Low Impact   |
| `get_my_profile`                | Extracts authenticated candidate profile data.                                          | None                         | Read-Only    |
| `get_person_profile`            | Fetches public profile details of a member or recruiter.                                | `profile_id`                 | Read-Only    |
| `list_resumes`                  | Discovers candidate resume files inside `$PLUGIN_DATA/resumes/`.                        | None                         | Read-Only    |
| `get_resume_content`            | Reads text or metadata of a candidate resume for job matching.                          | `filename`                   | Read-Only    |
| `connect_with_person`           | Dispatches a connection request with optional note (gated).                             | `profile_id`, `confirm_send` | Gated        |
| `send_message`                  | Sends a direct message or InMail to a member (gated).                                   | `profile_id`, `confirm_send` | Gated        |
| `reply_to_conversation`         | Replies to an existing messaging thread (gated).                                        | `thread_id`, `confirm_send`  | Gated        |

> [!NOTE]
> Direct resume submission tools (`get_easy_apply_form`, `submit_easy_apply`) were intentionally removed in v2.0.0. Job workflows deliver direct clickable application links in Markdown artifacts for manual candidate submission.

---

## Performance & Low-Resource Architecture

1. **Zero-Browser Native Execution (`LINKEDIN_ENGINE=native`, default)**: Runs directly from `dist/bin.cjs` (~25MB RAM, <100ms startup), eliminating the cold-start latency and 300-600MB memory footprint of headless Chromium/Playwright.
2. **In-Memory TTL Caching**: Caches search and job-detail responses for 5 minutes (`LINKEDIN_CACHE_TTL_MS=300000`) to eliminate redundant network round-trips.
3. **Bounded Parallel Batching**: Enriches job details in controlled parallel batches (`LINKEDIN_MAX_CONCURRENCY=3`) with strict per-request timeouts (`LINKEDIN_REQUEST_TIMEOUT_MS=10000`).
4. **Opt-In Upstream Runner**: Users who specifically require the upstream Python `uvx mcp-server-linkedin` browser runner can still opt in via `LINKEDIN_ENGINE=upstream`.

---

## Configuration & Environment

| Variable                     | Required | Default               | Description                                                                   |
| :--------------------------- | :------: | :-------------------- | :---------------------------------------------------------------------------- |
| `LINKEDIN_ENGINE`            |    No    | `native`              | Engine selector: `native` (lightweight HTTP-first, default) or `upstream` (`uvx`). |
| `LINKEDIN_USE_UPSTREAM`      |    No    | `false`               | Set to `true` to opt in to `uvx mcp-server-linkedin`.                         |
| `LINKEDIN_REQUEST_TIMEOUT_MS`|    No    | `10000`               | Per-request HTTP timeout in milliseconds.                                     |
| `LINKEDIN_CACHE_TTL_MS`      |    No    | `300000`              | In-memory cache TTL in milliseconds.                                          |
| `LINKEDIN_MAX_CONCURRENCY`   |    No    | `3`                   | Concurrent job-detail fetches per batch (1-4).                                |
| `FIRECRAWL_API_KEY`          |    No    | *(none)*              | Optional Firecrawl API key for enhanced LinkedIn hiring-post discovery.       |
| `LINKEDIN_RESUMES_DIR`       |    No    | `$PLUGIN_DATA/resumes`| Directory storing candidate resumes and cover letters.                        |
