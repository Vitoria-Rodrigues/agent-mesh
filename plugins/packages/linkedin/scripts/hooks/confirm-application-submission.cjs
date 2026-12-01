#!/usr/bin/env node

/**
 * LinkedIn Domain Enforcement Hook - PreToolUse
 * 1. Enforces No-Direct-Application Invariant: blocks any direct resume/Easy Apply submission.
 * 2. Enforces explicit human-in-the-loop confirmation on outreach actions
 *    (connection requests and direct messages).
 */

function main() {
  let input = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', chunk => { input += chunk; });
  process.stdin.on('end', () => {
    let payload = {};
    try {
      payload = JSON.parse(input);
    } catch (e) {
      process.stdout.write(JSON.stringify({ decision: 'allow' }));
      return;
    }

    const toolCall = payload.toolCall || {};
    const toolName = toolCall.name || '';
    const args = toolCall.args || {};

    let targetAction = toolName;
    let actionArgs = args;

    // Support nested call_mcp_tool framing
    if (toolName === 'call_mcp_tool') {
      targetAction = args.ToolName || '';
      actionArgs = args.Arguments || {};
    }

    // 1. No-Direct-Application Invariant (Hard Block)
    if (targetAction === 'submit_easy_apply' || targetAction === 'get_easy_apply_form') {
      process.stdout.write(JSON.stringify({
        decision: 'deny',
        reason: 'No-Direct-Application Invariant: Direct resume submission and Easy Apply automation are disabled in @vitoria-rodrigues/plugin-linkedin. Use the linkedin-job-researcher skill to generate a Markdown artifact with direct application links for manual candidate review.'
      }));
      return;
    }

    // 2. Connection Request & Outreach Gate
    if (targetAction === 'connect_with_person') {
      if (actionArgs.confirm_send !== true) {
        process.stdout.write(JSON.stringify({
          decision: 'ask',
          reason: 'Outreach Safety Invariant: Sending a connection request on LinkedIn requires explicit user approval. Review the recipient and invitation note.'
        }));
        return;
      }
    }

    // 3. Direct Message & Reply Gate
    if (targetAction === 'send_message' || targetAction === 'reply_to_conversation') {
      if (actionArgs.confirm_send !== true) {
        process.stdout.write(JSON.stringify({
          decision: 'ask',
          reason: 'Outreach Safety Invariant: Sending a message on LinkedIn requires explicit user approval. Review the draft message and recipient.'
        }));
        return;
      }
    }

    process.stdout.write(JSON.stringify({ decision: 'allow' }));
  });
}

main();
