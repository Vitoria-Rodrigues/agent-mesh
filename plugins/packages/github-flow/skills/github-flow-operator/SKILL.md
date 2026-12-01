---
name: github-flow-operator
description: Guides and assists developers with Git workflows, branch conventions, Conventional Commits, Pull Request creation, and GitHub CLI operations.
---

# GitHub Flow Operator

Assists engineering, writing, and creative teams with standard Git branching, Conventional Commits formatting, SSH commit signing, Pull Request workflows, and GitHub CLI operations.

---

## 1. When to Use

Activate this skill when:
- Authoring or validating commit messages against the Conventional Commits v1.0.0 specification.
- Preparing, creating, and reviewing Pull Requests via GitHub CLI (`gh`).
- Resolving Git branch divergences, orchestrating multi-repository operations via `mani`, or staging changes.
- Verifying SSH cryptographic signature configurations.

---

## 2. Operational Workflows

### Workflow A: Verifying and Creating a Scoped Branch (Mandatory Before Work or Commit)
1. Inspect the active branch and working tree state:
   ```bash
   git branch --show-current
   git status
   ```
2. Confirm whether the active branch is valid for the current task:
   - It MUST NOT be `main` or `master`.
   - Its `<type>/<slug>` prefix MUST match the primary semantic intent of the current task.
   - It MUST NOT be an already-merged or unrelated catch-all branch (never reuse `ci/` for features or dump unrelated tasks onto one branch).
3. If the active branch is invalid or missing, return to `main`, sync, and create a fresh scoped branch:
   ```bash
   git checkout main
   git pull --ff-only origin main
   git checkout -b <type>/<slug>
   ```

### Workflow B: Preparing and Creating a Conventional Commit
1. Verify the active branch (`git branch --show-current`) is not `main`/`master` and matches the staged changes' scope and type.
2. Inspect `git status` and `git diff --staged` to classify the exact Conventional Commit `<type>` (never default to `feat` for fixes, CI, docs, styling, refactoring, chores, build, tests, or performance):
   ```bash
   git status
   git diff --staged
   ```
3. Split unrelated changes into separate atomic commits (or separate branches/PRs if they are independent deliverables).
4. Validate commit message against [Conventional Commits](./references/conventional-commits.md):
   - Format: `<type>(<scope>): <description>`
   - Constraint: Zero emojis, imperative verb, under 72 chars.
5. Commit with Conventional Commits (signed when SSH key is configured):
   - With configured SSH signing key:
     ```bash
     git commit -S -m "<type>(<scope>): <description>"
     ```
   - In environments without signing keys:
     ```bash
     git commit -m "<type>(<scope>): <description>"
     ```

### Workflow C: Opening a Pull Request and Post-Merge Reset
1. Push branch to remote:
   ```bash
   git push -u origin <branch-name>
   ```
2. Create PR targeting `main` with a Conventional Commit title matching the branch's primary `<type>(<scope>): <description>`:
   ```bash
   gh pr create --base main --title "<type>(<scope>): <description>"
   ```
3. Monitor PR status:
   ```bash
   gh pr status
   gh pr checks
   ```
4. After PR merge (or before starting the next unrelated task), return to `main` and pull so subsequent work starts on a fresh branch:
   ```bash
   git checkout main
   git pull --ff-only origin main
   ```

### Workflow D: Multi-Repository Orchestration with Mani (`org-core`)
When operating across repositories in the `org-core` workspace:
1. Verify status across all sovereign repositories:
   ```bash
   mani run status
   ```
2. Fetch or pull latest updates without submodule lockups:
   ```bash
   mani run fetch
   mani run pull
   ```
3. Work directly on sovereign feature branches (`feat/<slug>`, `fix/<slug>`) within each repository without needing parent gitlink bump PRs.

---

## 3. Best Practices

- Always ensure SSH signing is configured: `git config user.signingkey` and `git config commit.gpgsign true`.
- Never bypass branch rulesets; all code reviews and automated checks must pass before merging.
- Consult [GitHub Developer Workflow Rules](../../rules/AGENTS.md) for organization policies.
