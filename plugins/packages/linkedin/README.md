# LinkedIn Agent Plugin (`@vitoria-rodrigues/plugin-linkedin`)

Lightweight, HTTP-first domain plugin providing autonomous LinkedIn profile optimization, dual-source job discovery (official LinkedIn jobs + people's hiring posts), structured Markdown application-link artifacts, and safety-gated recruiter outreach complying with `agent-plugins.org` v1.0.0.

---

## Architectural Overview

The LinkedIn plugin integrates fast, low-resource professional opportunity discovery directly into Antigravity and Claude Code developer workspaces:

1. **Zero-Browser Native HTTP Engine (Default)**: Uses `@vitoria-rodrigues/mcp-linkedin` with native Node.js `fetch`, in-memory TTL caching, and bounded parallel batching against LinkedIn Guest Jobs API and lightweight post discovery (~25MB RAM, zero Chromium process overhead).
2. **Dual-Source Job Discovery**: Searches both official LinkedIn Job postings and LinkedIn feed posts from recruiters, hiring managers, and employees sharing open roles at their companies.
3. **Structured Application-Link Artifacts (`linkedin-job-researcher`)**: Lets the user choose the exact quantity of opportunities to search (`1-50`) and generates a clean Markdown artifact containing a brief description, extracted requirements, and direct clickable links for manual application. Direct resume submission is strictly disabled.
4. **Profile Intelligence & Resume Vault (`$PLUGIN_DATA/resumes/`)**: Audits candidate profiles against ATS keywords and indexes local resumes (.md, .txt, .pdf) without polluting version control.

---

## Directory Layout

```text
plugins/packages/linkedin/
├── hooks.json                   # Antigravity PreToolUse safety & no-direct-apply gates
├── mcp_config.json              # Antigravity native launcher configuration
├── mcp.json                     # agent-plugins.org stdio declaration
├── package.json                 # Scoped npm manifest (@vitoria-rodrigues/plugin-linkedin)
├── plugin.json                  # Authoritative Agent Plugins manifest
├── README.md                    # Layer 3 package documentation
├── references/                  # ATS matrices and anti-bot pacing specs
│   ├── ats-keyword-matrix.md
│   └── linkedin-anti-bot-safeguards.md
├── rules/
│   └── AGENTS.md                # Domain rules & Autonomous Domain Mandate
├── scripts/
│   ├── hooks/
│   │   └── confirm-application-submission.cjs
│   └── launcher.cjs             # Native-first MCP resolution & resumes initialization
└── skills/                      # Modular domain skills
    ├── linkedin-job-operator/
    │   └── SKILL.md
    ├── linkedin-job-researcher/
    │   └── SKILL.md
    ├── linkedin-outreach-operator/
    │   └── SKILL.md
    └── linkedin-profile-architect/
        └── SKILL.md
```

---

## Skills Matrix

| Skill Name | Role & Responsibility | Primary MCP Tools |
| :--- | :--- | :--- |
| `linkedin-job-researcher` | Dual-source job & hiring-post research with user-selected count and Markdown artifact generation (brief description, requirements, apply links). | `search_opportunities_combined`, `search_jobs`, `search_job_posts`, `get_job_details` |
| `linkedin-job-operator` | Multi-filter job search, semantic fit scoring (0-100), and opportunity triage. | `search_jobs`, `search_job_posts`, `get_job_details`, `dismiss_job` |
| `linkedin-profile-architect` | Profile auditing, STAR bullet transformation, ATS keyword alignment. | `get_my_profile`, `list_resumes` |
| `linkedin-outreach-operator` | Recruiter identification, connection notes (<= 300 chars), gated InMail. | `get_person_profile`, `connect_with_person`, `send_message`, `reply_to_conversation` |

---

## Configuration & Environment

| Variable                     | Required | Default               | Description                                                                   |
| :--------------------------- | :------: | :-------------------- | :---------------------------------------------------------------------------- |
| `LINKEDIN_ENGINE`            |    No    | `native`              | Engine selector: `native` (lightweight HTTP-first, default) or `upstream` (`uvx`). |
| `LINKEDIN_USE_UPSTREAM`      |    No    | `false`               | Set to `true` only if you explicitly want the heavier `uvx` browser runner.   |
| `LINKEDIN_REQUEST_TIMEOUT_MS`|    No    | `10000`               | Per-request HTTP timeout in milliseconds.                                     |
| `LINKEDIN_CACHE_TTL_MS`      |    No    | `300000`              | In-memory response cache TTL in milliseconds (5 minutes default).             |
| `LINKEDIN_MAX_CONCURRENCY`   |    No    | `3`                   | Maximum concurrent detail fetches per batch (1-4).                            |
| `FIRECRAWL_API_KEY`          |    No    | *(none)*              | Optional Firecrawl API key to accelerate LinkedIn hiring-post discovery.      |
| `LINKEDIN_RESUMES_DIR`       |    No    | `$PLUGIN_DATA/resumes`| Directory storing candidate resumes and cover letters.                        |
