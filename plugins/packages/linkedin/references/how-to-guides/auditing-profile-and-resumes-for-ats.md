# Auditing Profiles and Resumes for ATS

This how-to guide shows how to use `linkedin-profile-architect` to audit your LinkedIn profile and local resumes for Applicant Tracking System (ATS) compatibility, rewrite experience bullets with the STAR framework, and benchmark your profile against Junior, Mid-Level, and Senior market expectations.

---

## Prerequisites

- Completed one-time login via `pnpm linkedin:login` (or `LINKEDIN_SESSION_COOKIE` configured in `.env`).
- At least one resume file (`.md`, `.txt`, or `.pdf`) stored in `$PLUGIN_DATA/resumes/` (optional for LinkedIn-only audits, required for resume alignment).

---

## Task 1: Run a Combined LinkedIn + Resume ATS Audit

Prompt the agent with your target role and core stack:

```text
Audit my live LinkedIn profile and the resume in my local vault for ATS compatibility targeting Mid-Level Full Stack Engineer (TypeScript, React, Node.js).
Check section headers, date formats, keyword density, inconsistencies between my resume and LinkedIn, and propose an optimized headline and summary.
```

The agent invokes `get_my_profile`, `list_resumes`, and `get_resume_content`, then evaluates the output against [ATS Keyword Matrix](../reference/ats-keyword-matrix.md).

---

## Task 2: Rewrite Experience Bullets Using the STAR Framework

To convert generic responsibility lists into quantified engineering impact without fabricating metrics:

```text
Inspect my experience section on LinkedIn and rewrite the bullets for my last two roles using the STAR framework (Situation, Task, Action, Result).
Preserve all factual history strictly and mark placeholders where I should supply exact metrics.
```

Expected output structure per bullet:
- **Situation / Task**: System scale, architectural bottleneck, or business requirement.
- **Action**: Exact technologies, patterns, and design choices owned by you.
- **Result**: Measurable latency, reliability, build-time, or cost impact.

---

## Task 3: Benchmark Seniority (Junior vs. Mid-Level vs. Senior Gap Analysis)

To evaluate how recruiters classify your current profile and identify concrete gaps for the next level:

```text
Compare my LinkedIn profile and local resume against market expectations for Junior, Mid-Level, and Senior Backend Engineer (Node.js, TypeScript, Cloud).
Provide:
1. Which seniority tier my current profile signals today and why.
2. A side-by-side comparison table across Junior, Mid-Level, and Senior criteria.
3. Concrete technical and positioning gaps to close.
```

---

## Task 4: Force a Fresh Profile Fetch After Editing LinkedIn

Because `get_my_profile` serves cached results for 1 hour (`LINKEDIN_PROFILE_CACHE_TTL_MS=3600000`), request a cache refresh immediately after updating your LinkedIn profile:

```text
Refresh my LinkedIn profile bypassing the local cache and re-verify my updated headline and experience bullets.
```

---

## Related Documentation

- [ATS Keyword Matrix](../reference/ats-keyword-matrix.md)
- [Managing Sessions and Troubleshooting](./managing-sessions-and-troubleshooting.md)
- [Architecture and Session Caching](../explanation/architecture-and-session-caching.md)
