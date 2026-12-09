# MCP Tools and Configuration Reference

Authoritative technical specification of all MCP tools, environment variables, runtime paths, and lifecycle hooks exposed by `@vitoria-rodrigues/plugin-linkedin` (v2.0.0) and [`@vitoria-rodrigues/mcp-linkedin`](../../../../../mcp/servers/linkedin/README.md).

---

## 1. Exposed MCP Tools Catalog

All 12 tools are served over Stdio (`dist/bin.cjs`) or Streamable HTTP (`dist/index.cjs`):

| Tool | Description | Required Params | Safety Level |
| :--- | :--- | :--- | :--- |
| `get_my_profile` | Retrieves the authenticated LinkedIn profile (name, headline, summary, location, skills, experience, education) plus local resume metadata. Supports `sections` filtering and `refresh: true`. | None | Read-Only |
| `get_person_profile` | Retrieves profile details of a LinkedIn member, hiring manager, or recruiter by vanity slug or URL. | `profile_id` | Read-Only |
| `search_opportunities_combined` | Unified search combining official LinkedIn job postings and people's hiring posts up to `total_limit` (`1-50`). | `keywords` | Read-Only |
| `search_jobs` | Searches official LinkedIn job postings via Guest Jobs API with location, workplace (`remote`/`hybrid`/`on-site`), and date filters. | `keywords` | Read-Only |
| `search_job_posts` | Discovers LinkedIn feed posts shared by recruiters, hiring managers, or employees announcing open roles. | `keywords` | Read-Only |
| `get_job_details` | Fetches job description, extracted requirements, required skills, and direct application URL. | `job_id` | Read-Only |
| `dismiss_job` | Dismisses a job posting from the candidate discovery queue. | `job_id` | Low Impact |
| `list_resumes` | Lists candidate resume files stored in `$PLUGIN_DATA/resumes/`. | None | Read-Only |
| `get_resume_content` | Reads text content or metadata of a specific resume file in `$PLUGIN_DATA/resumes/`. | `filename` | Read-Only |
| `connect_with_person` | Sends a connection invitation with an optional note (`<= 300` chars). Blocked unless `confirm_send: true`. | `profile_id`, `confirm_send` | Gated |
| `send_message` | Sends a direct message or InMail. Blocked unless `confirm_send: true`. | `profile_id`, `confirm_send` | Gated |
| `reply_to_conversation` | Replies to an existing conversation thread. Blocked unless `confirm_send: true`. | `thread_id`, `confirm_send` | Gated |

---

## 2. Environment Variables

| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `LINKEDIN_ENGINE` | No | `native` | Engine selector: `native` (lightweight HTTP-first) or `upstream` (`uvx` Python runner). |
| `LINKEDIN_USE_UPSTREAM` | No | `false` | Set to `true` only to opt in to the `uvx mcp-server-linkedin` browser runner. |
| `LINKEDIN_SESSION_COOKIE` | No | *(none)* | Optional raw `li_at` cookie value (not needed when using `pnpm linkedin:login`). |
| `LINKEDIN_JSESSIONID` | No | *(auto)* | Optional `JSESSIONID` cookie value without quotes; auto-generated if unset. |
| `LINKEDIN_USER_AGENT` | No | Chrome 131 UA | Browser `User-Agent` header for Voyager requests. |
| `LINKEDIN_AUTO_IMPORT_SESSION` | No | `true` | Enables automatic session resolution from `session.json`, CDP, Firefox, and Playwright profile. |
| `LINKEDIN_PLAYWRIGHT_BOOTSTRAP` | No | `true` | Enables ephemeral headless Chrome TLS fetch for `get_my_profile` cache refreshes. |
| `LINKEDIN_PLAYWRIGHT_INTERACTIVE` | No | `false` | Keep `false` for MCP background calls; use `pnpm linkedin:login` for interactive sign-in. |
| `LINKEDIN_CDP_URL` | No | `http://127.0.0.1:9222` | Optional CDP endpoint override (falls back to `PLAYWRIGHT_CDP_URL`). |
| `LINKEDIN_PROFILE_CACHE_TTL_MS` | No | `3600000` | Profile cache TTL in milliseconds (`3600000` = 1 hour). |
| `LINKEDIN_CACHE_TTL_MS` | No | `300000` | Job search and detail in-memory cache TTL in milliseconds (`300000` = 5 minutes). |
| `LINKEDIN_REQUEST_TIMEOUT_MS` | No | `10000` | Per-request HTTP timeout in milliseconds. |
| `LINKEDIN_MAX_CONCURRENCY` | No | `3` | Maximum concurrent job-detail HTTP requests per batch (`1-4`). |
| `LINKEDIN_RESUMES_DIR` | No | `$PLUGIN_DATA/resumes` | Directory storing candidate resumes and cover letters (`.md`, `.txt`, `.pdf`). |
| `FIRECRAWL_API_KEY` | No | *(none)* | Optional Firecrawl API key to enhance `search_job_posts` discovery (falls back to DuckDuckGo Lite if unset). |
| `PLUGIN_DATA` | No | `~/.antigravity/data/linkedin` | Base directory for local session, profile cache, browser profile, and resumes. |

---

## 3. Runtime Data Paths (`$PLUGIN_DATA`)

| Path | Purpose | Version Controlled |
| :--- | :--- | :---: |
| `$PLUGIN_DATA/session.json` | Persisted `li_at`, `JSESSIONID`, and `User-Agent` (`0600` on POSIX). | Never |
| `$PLUGIN_DATA/profile-cache.json` | Disk-cached Voyager profile responses namespaced by SHA-256 credential prefix. | Never |
| `$PLUGIN_DATA/browser-profile/` | Isolated Chromium profile created by `pnpm linkedin:login` and reused for ephemeral TLS refreshes. | Never |
| `$PLUGIN_DATA/resumes/` | Candidate resume vault initialized automatically by `scripts/launcher.cjs`. | Never |

---

## 4. Lifecycle Safety Hooks

Defined in [`hooks.json`](../../hooks.json):

- **Event**: `PreToolUse`
- **Matcher**: `submit_easy_apply|get_easy_apply_form|connect_with_person|send_message|reply_to_conversation|call_mcp_tool`
- **Handler**: `node ./scripts/hooks/confirm-application-submission.cjs` (timeout: `5s`)
- **Behavior**: Unconditionally blocks Easy Apply submission tools and enforces explicit `confirm_send: true` on outreach mutations.
