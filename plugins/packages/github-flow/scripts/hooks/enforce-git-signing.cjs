#!/usr/bin/env node

/**
 * GitHub Flow Domain Enforcement Hook - PreToolUse
 * Validates git commit signing (-S), Conventional Commits, zero-emoji,
 * scoped branch naming, branch-type/commit-type alignment, and trunk protection.
 */

const { execSync } = require('child_process');

// Common emoji unicode ranges
const EMOJI_REGEX = /[\u{1F300}-\u{1F5FF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F900}-\u{1F9FF}\u{1F1E0}-\u{1F1FF}]/u;

const ALLOWED_BRANCH_PREFIXES = [
  'feat',
  'fix',
  'docs',
  'style',
  'refactor',
  'perf',
  'test',
  'build',
  'ci',
  'chore',
  'revert',
  'hotfix',
];

const ALLOWED_COMMIT_TYPES = [
  'feat',
  'fix',
  'docs',
  'style',
  'refactor',
  'perf',
  'test',
  'build',
  'ci',
  'chore',
  'revert',
];

const PROTECTED_BRANCHES = new Set(['main', 'master']);
const NON_FEAT_BRANCH_PREFIXES = new Set([
  'ci',
  'docs',
  'style',
  'build',
  'chore',
  'test',
  'fix',
  'hotfix',
  'refactor',
  'perf',
]);
const CI_ALLOWED_COMMIT_TYPES = new Set(['ci', 'chore', 'docs', 'build', 'fix']);
const DOCS_ALLOWED_COMMIT_TYPES = new Set(['docs', 'chore', 'style']);

const BRANCH_NAME_REGEX = new RegExp(`^(${ALLOWED_BRANCH_PREFIXES.join('|')})\\/[a-z0-9][a-z0-9._-]*$`);
const CONVENTIONAL_SUBJECT_REGEX = new RegExp(
  `^(${ALLOWED_COMMIT_TYPES.join('|')})(\\([a-z0-9][a-z0-9._/-]*\\))?(!)?:\\s+\\S+`
);

function respond(decision, reason) {
  const output = reason ? { decision, reason } : { decision };
  process.stdout.write(JSON.stringify(output));
}

function isSigningConfigured(cwd) {
  if (process.env.GIT_REQUIRE_SIGNING === '0' || process.env.GIT_REQUIRE_SIGNING === 'false') {
    return false;
  }
  try {
    const signingKey = execSync('git config user.signingkey', {
      cwd,
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'ignore'],
    }).trim();
    return Boolean(signingKey);
  } catch {
    return false;
  }
}

function getCurrentBranch(cwd) {
  try {
    return execSync('git branch --show-current', {
      cwd,
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
}

/**
 * Scans the command substring before an action (commit/push) for the most recent
 * branch switch or creation so chained commands evaluate against the new branch.
 */
function extractTargetBranchBefore(cmd, actionIndex) {
  const prefix = cmd.slice(0, actionIndex);
  const regex = /\bgit\s+(checkout|switch)\s+([^\n;&|]+)/g;
  let lastBranch = '';
  let match;

  while ((match = regex.exec(prefix)) !== null) {
    const rest = match[2].trim();
    const tokens = rest.split(/\s+/);
    let candidate = '';

    for (let i = 0; i < tokens.length; i += 1) {
      const token = tokens[i];
      if (token === '--') {
        break;
      }
      if (token.startsWith('-')) {
        // Flags like -b/-B/-c/-C take the branch name as the next token
        if (/^-[bBcC]$/.test(token) && i + 1 < tokens.length && !tokens[i + 1].startsWith('-')) {
          candidate = tokens[i + 1];
          break;
        }
        continue;
      }
      candidate = token;
      break;
    }

    if (candidate) {
      lastBranch = candidate.replace(/^['"]|['"]$/g, '');
    }
  }

  return lastBranch;
}

/**
 * Extracts the first literal commit message subject from -m / --message.
 * Returns empty string for dynamic shell expansions or file-based/no-edit commits.
 */
function extractCommitSubject(cmd) {
  const match = cmd.match(/(?:^|\s)(?:-[a-zA-Z]*m|--message(?:=|\s+))(?:\s*)("((?:\\.|[^"\\])*)"|'([^']*)')/);
  if (!match) {
    return '';
  }
  const raw = match[2] !== undefined ? match[2] : match[3] || '';
  if (raw.startsWith('$(')) {
    return '';
  }
  const unescaped = raw.replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  const firstLine = unescaped.split(/\r?\n/)[0].trim();
  return firstLine;
}

function hasExplicitNonProtectedPushTarget(pushSegment) {
  const afterPush = pushSegment.replace(/^.*\bgit\s+push\b/, '').trim();
  const tokens = afterPush.split(/\s+/).filter(Boolean);
  const positional = [];

  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (tok === '&&' || tok === '||' || tok === ';' || tok === '|') {
      break;
    }
    if (tok.startsWith('-')) {
      if ((tok === '-o' || tok === '--push-option' || tok === '--repo' || tok === '--receive-pack') && i + 1 < tokens.length) {
        i += 1;
      }
      continue;
    }
    positional.push(tok);
  }

  // positional[0] is typically remote (e.g. origin); positional[1+] are refspecs
  if (positional.length < 2) {
    return false;
  }
  const refspec = positional[1].replace(/^['"]|['"]$/g, '');
  const dest = refspec.includes(':') ? refspec.split(':').pop() : refspec;
  if (!dest || dest === 'HEAD' || PROTECTED_BRANCHES.has(dest)) {
    return false;
  }
  return true;
}

function main() {
  let input = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', chunk => { input += chunk; });
  process.stdin.on('end', () => {
    let payload = {};
    try {
      payload = JSON.parse(input);
    } catch {
      respond('allow');
      return;
    }

    if (process.env.MESH_ALLOW_UNSAFE_GIT === '1') {
      respond('allow');
      return;
    }

    const toolName = payload.toolCall?.name || '';
    if (toolName !== 'run_command') {
      respond('allow');
      return;
    }

    const cmd = payload.toolCall?.args?.CommandLine || '';
    const cwd = payload.toolCall?.args?.Cwd || process.cwd();

    // 1. Validate branch creation names (<type>/<slug>)
    const branchCreateRegex = /\bgit\s+(?:checkout\s+-[bB]|switch\s+-[cC])\s+([^\s;&|'"]+)/g;
    let createMatch;
    while ((createMatch = branchCreateRegex.exec(cmd)) !== null) {
      const branchName = createMatch[1];
      if (branchName.startsWith('-')) {
        continue;
      }
      if (!BRANCH_NAME_REGEX.test(branchName)) {
        respond(
          'deny',
          `GitHub Flow Branch Invariant: Branch "${branchName}" must follow <type>/<slug> using one of: ${ALLOWED_BRANCH_PREFIXES.join(', ')}.`
        );
        return;
      }
    }

    // 2. Direct pushes to main or master (explicit or implicit HEAD while on main/master)
    const pushMatch = /\bgit\s+push\b/.exec(cmd);
    if (pushMatch) {
      if (/\bgit\s+push\s+(?:--\S+\s+)*(?:origin\s+)?(?:HEAD:)?\b(main|master)\b/.test(cmd)) {
        respond(
          'deny',
          'GitHub Flow Invariant: Direct pushes to main/master are strictly blocked. Push to a feature branch and open a PR.'
        );
        return;
      }

      const pushSegment = cmd.slice(pushMatch.index);
      const effectiveBranch = extractTargetBranchBefore(cmd, pushMatch.index) || getCurrentBranch(cwd);
      if (PROTECTED_BRANCHES.has(effectiveBranch) && !hasExplicitNonProtectedPushTarget(pushSegment)) {
        respond(
          'deny',
          `GitHub Flow Invariant: Active branch is "${effectiveBranch}". Direct pushes to main/master are strictly blocked. Create a scoped <type>/<slug> branch and open a PR.`
        );
        return;
      }
    }

    // 3. Commit governance checks
    const commitMatch = /\bgit\s+commit\b/.exec(cmd);
    if (commitMatch) {
      const effectiveBranch = extractTargetBranchBefore(cmd, commitMatch.index) || getCurrentBranch(cwd);

      // 3a. Block direct commits on main/master
      if (PROTECTED_BRANCHES.has(effectiveBranch)) {
        respond(
          'deny',
          `GitHub Flow Invariant: Direct commits on "${effectiveBranch}" are blocked. Create a scoped <type>/<slug> branch from main before committing.`
        );
        return;
      }

      // 3b. Commit signing check (enforced when signing key is configured)
      if (isSigningConfigured(cwd) && !/(-S|--gpg-sign)\b/.test(cmd)) {
        respond(
          'ask',
          'Cryptographic Signature Invariant: All git commits must be signed with -S (e.g. git commit -S -m "...").'
        );
        return;
      }

      // 3c. Emoji invariant in commit messages
      if (EMOJI_REGEX.test(cmd)) {
        respond(
          'deny',
          'Zero-Emoji Invariant: Emojis are strictly forbidden across commit messages, PRs, and documentation.'
        );
        return;
      }

      // 3d. Conventional Commits format & length check
      const subject = extractCommitSubject(cmd);
      if (subject) {
        if (!CONVENTIONAL_SUBJECT_REGEX.test(subject)) {
          respond(
            'deny',
            `Conventional Commits Invariant: Commit subject "${subject}" must match "<type>[optional (<scope>)][!]: <description>" with one of: ${ALLOWED_COMMIT_TYPES.join(', ')}.`
          );
          return;
        }
        if (subject.length > 100) {
          respond(
            'deny',
            `Conventional Commits Invariant: Commit subject exceeds 100 characters (${subject.length}). Target <= 72 characters.`
          );
          return;
        }

        // 3e. Branch-type vs commit-type alignment guard
        const branchPrefixMatch = effectiveBranch.match(/^([a-z]+)\//);
        const commitTypeMatch = subject.match(/^([a-z]+)/);
        if (branchPrefixMatch && commitTypeMatch) {
          const branchPrefix = branchPrefixMatch[1];
          const commitType = commitTypeMatch[1];

          if (NON_FEAT_BRANCH_PREFIXES.has(branchPrefix) && commitType === 'feat') {
            respond(
              'deny',
              `Branch Isolation Invariant: Do not commit "feat" changes onto a "${branchPrefix}/" branch ("${effectiveBranch}"). Either reclassify the commit type or branch fresh from main as "feat/<slug>".`
            );
            return;
          }

          if (branchPrefix === 'ci' && !CI_ALLOWED_COMMIT_TYPES.has(commitType)) {
            respond(
              'deny',
              `Branch Isolation Invariant: Branch "${effectiveBranch}" is scoped to CI/CD. Commit type "${commitType}" does not belong on a "ci/" branch; branch fresh from main as "${commitType}/<slug>".`
            );
            return;
          }

          if (branchPrefix === 'docs' && !DOCS_ALLOWED_COMMIT_TYPES.has(commitType)) {
            respond(
              'deny',
              `Branch Isolation Invariant: Branch "${effectiveBranch}" is scoped to documentation. Commit type "${commitType}" does not belong on a "docs/" branch; branch fresh from main as "${commitType}/<slug>".`
            );
            return;
          }
        }
      }
    }

    respond('allow');
  });
}

main();
