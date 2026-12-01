---
name: linkedin-job-researcher
description: Researches both official LinkedIn job postings and LinkedIn hiring posts shared by recruiters or employees using lightweight HTTP-first discovery, lets the user choose the exact number of opportunities to search, and generates a structured Markdown artifact containing a brief description, job requirements, and direct application links for manual submission.
---

# LinkedIn Job Researcher

Specialized agent skill for fast, low-resource discovery of LinkedIn opportunities (official job postings + people's hiring posts) and structured Markdown artifact generation with direct application links.

---

## 1. When to Use

Activate this skill when:
- The user wants a curated report or artifact listing LinkedIn job opportunities with direct links to apply manually.
- The user specifies (or wants to choose) an exact quantity of jobs to search (e.g., 5, 10, 15, or 25 openings).
- The user wants to discover both formal LinkedIn Job postings and hiring posts shared by recruiters, hiring managers, or employees in the LinkedIn feed.
- The user needs a concise summary of each role's description, required qualifications, and application URL without automated resume submission.

Do NOT activate this skill when:
- Rewriting profile headlines, summaries, or STAR experience bullets (use `linkedin-profile-architect`).
- Running deep Fit Score (0-100) rubric analysis or dismissing jobs from queues (use `linkedin-job-operator`).
- Drafting recruiter connection invitations or InMail replies (use `linkedin-outreach-operator`).

---

## 2. Operational Workflow

### Step 1: Confirm Target Quantity & Search Criteria
Before executing queries, verify the search scope:
1. **Target Quantity (`total_limit`)**: Respect the exact number of opportunities requested by the user (valid range: `1` to `50`). If the user did not specify a number, ask for their preferred quantity or default to `10` and clearly state that they can adjust it.
2. **Keywords / Role**: Job title, seniority, and core stack (e.g., `Senior Software Engineer TypeScript`).
3. **Location & Workplace**: Target country/city and workplace model (`remote`, `hybrid`, `on-site`, or `any`).
4. **Source Coverage**: Always include both **Official LinkedIn Job Postings** and **People's Hiring Posts** (`include_posts: true`), unless the user explicitly asks for only one source.

### Step 2: Execute Lightweight Dual-Source Discovery (Zero Browser Overhead)
Invoke the unified HTTP-first tool `search_opportunities_combined` to minimize latency, RAM, and CPU usage on resource-constrained machines:

```json
{
  "tool": "search_opportunities_combined",
  "arguments": {
    "keywords": "Senior Backend Engineer Node.js TypeScript",
    "location": "Brazil",
    "workplace_type": "remote",
    "date_posted": "past_week",
    "language": "any",
    "total_limit": 10,
    "include_posts": true,
    "posts_ratio": 0.3
  }
}
```

If additional hiring posts or deeper post content extraction are needed and the `research` plugin (Firecrawl) is active, optionally enrich specific LinkedIn post URLs using Firecrawl `search` or `scrape` with `onlyMainContent: true`. Never launch a headless browser for routine job discovery.

### Step 3: Generate the Structured Job Report Artifact
Create a Markdown artifact (for example, `linkedin-jobs-report.md` in the conversation artifact directory) strictly adhering to the following structure:

```markdown
# LinkedIn Job Opportunities Report

- **Search Query**: <keywords>
- **Location / Model**: <location> (<workplace_type>)
- **Requested Quantity**: <total_limit>
- **Opportunities Found**: <returnedTotal> (<officialJobs> official postings, <hiringPosts> people's hiring posts)
- **Live LinkedIn Feed Search**: [View latest hiring posts on LinkedIn](<linkedinContentSearchUrl>)

---

## Summary Table

| # | Role / Post Title | Company / Author | Source | Location | Apply Link |
| :-: | :--- | :--- | :--- | :--- | :--- |
| 1 | <title> | <companyOrAuthor> | Official Job / Person Post | <location> | [Apply / View Post](<applyUrl>) |

---

## Detailed Opportunities

### 1. <Role Title> - <Company or Post Author>
- **Source**: Official LinkedIn Job Posting | LinkedIn Person Post
- **Location**: <location>
- **Posted**: <postedDate>
- **Application Link**: [Apply Here](<applyUrl>)

**Brief Description**
<Concise 2-3 sentence summary of the role, team context, and core responsibilities.>

**Requirements**
- <Requirement 1>
- <Requirement 2>
- <Requirement 3>
```

---

## 3. Governance Constraints

1. **No-Direct-Application Invariant**: Never submit resumes or trigger Easy Apply forms. The workflow strictly ends with delivering the artifact containing direct application links for manual candidate submission.
2. **Exact Quantity Discipline**: Honor the user's chosen `total_limit` strictly; do not over-fetch unnecessary job detail pages.
3. **Mandatory Fields per Entry**: Every opportunity in the artifact MUST contain: (a) a brief description, (b) extracted requirements, and (c) a direct clickable application/post link.
4. **Low-Resource Discipline**: Use `search_opportunities_combined` (native HTTP-first engine) with bounded concurrency and in-memory caching.
5. **Zero-Emoji Invariant**: Never emit emojis in headings, tables, descriptions, or artifact summaries.
