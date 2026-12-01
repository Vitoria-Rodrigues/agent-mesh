---
name: linkedin-job-operator
description: Queries and filters active LinkedIn job postings and people's hiring posts via lightweight HTTP discovery, calculates semantic fit scores (0-100) against candidate profile and resumes, triages opportunities into actionable tiers, and manages discovery queues.
---

# LinkedIn Job Operator

Specialized agent skill for discovering, evaluating, and triaging LinkedIn job openings (official postings and people's hiring posts) aligned with candidate skills, compensation goals, and remote workplace preferences.

---

## 1. When to Use

Activate this skill when:
- Evaluating whether specific job descriptions align with the candidate's skills and experience.
- Calculating a quantitative Fit Score (0-100) and identifying qualification gaps against resumes in `$PLUGIN_DATA/resumes/`.
- Running targeted searches across official LinkedIn postings (`search_jobs`) or people's hiring posts (`search_job_posts`).
- Dismissing irrelevant or predatory job postings from the candidate queue.

Do NOT activate this skill when:
- Generating a structured Markdown artifact report with direct application links for a user-chosen quantity of jobs (use `linkedin-job-researcher`).
- Rewriting profile headlines, about sections, or experience bullets (use `linkedin-profile-architect`).
- Contacting recruiters or hiring managers directly (use `linkedin-outreach-operator`).

---

## 2. Operational Workflows

### Workflow A: Lightweight Dual-Source Job Discovery
```json
// Query official LinkedIn job postings (zero browser overhead)
{
  "tool": "search_jobs",
  "arguments": {
    "keywords": "Staff Software Engineer TypeScript",
    "location": "Remote",
    "workplace_type": "remote",
    "date_posted": "past_week",
    "limit": 10,
    "include_details": true
  }
}

// Query LinkedIn posts from recruiters and employees sharing open roles
{
  "tool": "search_job_posts",
  "arguments": {
    "keywords": "Staff Software Engineer TypeScript",
    "location": "Remote",
    "language": "any",
    "limit": 5
  }
}
```

### Workflow B: Detailed Opportunity Inspection & Scoring
```json
// Inspect full job description, extracted requirements, and direct apply link
{
  "tool": "get_job_details",
  "arguments": {
    "job_id": "412891001"
  }
}
```

### Workflow C: Semantic Relevance Scoring Algorithm
Calculate the **Fit Score (0 to 100)** based on 4 weighted pillars:
1. **Hard Prerequisites Match (50% weight)**: Required languages, frameworks, and minimum years of experience.
2. **Domain & Problem Fit (25% weight)**: Distributed systems, agent platforms, SaaS architecture scale.
3. **Bonus & Nice-to-Have Skills (15% weight)**: Secondary tools, cloud certifications, specific devops tooling.
4. **Logistics & Alignment (10% weight)**: Remote eligibility, timezone compatibility.

### Workflow D: Triage Categorization
- `Tier 1 (Priority Manual Application)`: Fit Score >= 85%, strong stack match; hand off to `linkedin-job-researcher` for artifact link report.
- `Tier 2 (High Alignment Role)`: Fit Score >= 75%, solid fit across core requirements.
- `Tier 3 (Stretch Role)`: Fit Score 65-74%, requires tailored positioning.
- `Dismissed`: Under-qualified or misaligned location/stack (`dismiss_job`).

---

## 3. Governance Constraints

1. **No-Direct-Application Invariant**: Never submit resumes or automate Easy Apply forms. Always provide direct application links for manual candidate submission.
2. **Low-Resource Discipline**: Keep `limit` tight and rely on the native HTTP-first engine to minimize memory and latency.
3. **Deterministic Triage**: Always provide transparent reasoning for the computed Fit Score.
4. **Zero-Emoji Invariant**: No emojis anywhere in job reports, summaries, or scorecards.
