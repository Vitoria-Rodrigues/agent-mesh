# Architecture and Session Caching

This document explains why `@vitoria-rodrigues/plugin-linkedin` adopts a zero-browser HTTP-first architecture, how ephemeral Chrome-TLS profile retrieval works without a LinkedIn Developer App, and how the two-tier sovereign launcher resolves MCP runtimes.

---

## 1. Why HTTP-First Native Engine Over Persistent Headless Browsers

Traditional browser-based LinkedIn MCP servers keep a full Chromium instance resident in memory throughout an agent session. On developer laptops and constrained environments, that consumes 300-700 MB of RAM, slows startup, and increases exposure to browser fingerprint detection.

Instead, `@vitoria-rodrigues/plugin-linkedin` defaults to `LINKEDIN_ENGINE=native` backed by `@vitoria-rodrigues/mcp-linkedin`:

- **Job Discovery (`search_jobs`, `search_job_posts`, `search_opportunities_combined`, `get_job_details`)**: Runs strictly over native Node.js `fetch` against LinkedIn's Guest Jobs API and public hiring-post search providers (Firecrawl when `FIRECRAWL_API_KEY` is configured, falling back to DuckDuckGo Lite). Idle memory footprint stays around ~25 MB with zero browser processes.
- **Bounded Concurrency & In-Memory TTL Cache**: Job detail requests are batched with `LINKEDIN_MAX_CONCURRENCY` (default `3`, max `4`) and cached in memory for `LINKEDIN_CACHE_TTL_MS` (default 5 minutes) to prevent redundant HTTP calls during iterative prompt refinement.
- **Opt-In Upstream Fallback**: Users who explicitly need upstream browser workflows can opt in via `LINKEDIN_ENGINE=upstream` (`uvx mcp-server-linkedin@latest`) without changing plugin manifests.

---

## 2. Live Profile Retrieval Without a LinkedIn Developer App

LinkedIn's public OAuth API restricts full profile fields (experience, skills, summary) to approved enterprise partner applications. To read your own live profile without creating a LinkedIn Developer App, `get_my_profile` queries LinkedIn's internal Voyager API (`/voyager/api/me` and `/voyager/api/identity/dash/profiles`).

### Why Ephemeral Chrome-TLS Is Used on Cache Miss

Plain Node.js `fetch` TLS fingerprints (JA3/JA4) differ from real desktop browsers. Sending authenticated `li_at` cookies from a non-browser TLS stack can cause LinkedIn to immediately invalidate the session.

To avoid session invalidation while keeping zero idle browser overhead:

1. **Memory & Disk Cache First (~5 ms, 0 MB browser)**: `get_my_profile` checks the in-memory cache and `$PLUGIN_DATA/profile-cache.json` (namespaced by a SHA-256 prefix of the active credential). When fresh within `LINKEDIN_PROFILE_CACHE_TTL_MS` (default 1 hour) and `refresh` is not `true`, it returns immediately with zero network or browser activity.
2. **Session Resolution Cascade (on cache miss or `refresh: true`)**:
   - Explicit `LINKEDIN_SESSION_COOKIE` environment variable
   - Persisted `$PLUGIN_DATA/session.json` (created by `pnpm linkedin:login`)
   - Running Chromium browser via CDP (`LINKEDIN_CDP_URL` / `PLAYWRIGHT_CDP_URL`)
   - Local Firefox profile cookies (`cookies.sqlite` via native `node:sqlite`)
   - Isolated `$PLUGIN_DATA/browser-profile` check
3. **Ephemeral Headless Chrome-TLS Fetch (~2-5 s)**: When `$PLUGIN_DATA/browser-profile` exists, Voyager API requests execute inside Chrome's native TLS stack in headless mode (loading only `/robots.txt`), write the normalized response to `$PLUGIN_DATA/profile-cache.json`, and immediately terminate the browser process.

---

## 3. Two-Tier Sovereign Launcher Resolution

The plugin entrypoint [`scripts/launcher.cjs`](../../scripts/launcher.cjs) decouples the plugin package from any hardcoded monorepo path:

1. Loads environment variables via an upward `.env` cascade while skipping `<YOUR_*>` placeholders.
2. Automatically initializes `$PLUGIN_DATA/resumes/` (or `LINKEDIN_RESUMES_DIR`) on startup.
3. Resolves `@vitoria-rodrigues/mcp-linkedin` across three layers:
   - Standalone installed package (`@vitoria-rodrigues/mcp-linkedin`)
   - Umbrella distribution path (`mcp/servers/linkedin/scripts/launcher.cjs` or `dist/bin.cjs`)
   - Monorepo sibling fallback (or `uvx` upstream fallback if no native bundle is present)

---

## Related Documentation

- [MCP Tools and Configuration Reference](../reference/mcp-tools-and-configuration.md)
- [Managing Sessions and Troubleshooting](../how-to-guides/managing-sessions-and-troubleshooting.md)
- [Safety Guardrails and Anti-Bot Design](./safety-guardrails-and-anti-bot-design.md)
