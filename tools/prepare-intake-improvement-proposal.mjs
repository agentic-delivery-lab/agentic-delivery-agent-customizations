import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

export const sourceIssue = 'https://github.com/agentic-delivery-lab/agentic-delivery-architecture/issues/30';
export const proposalKey = 'issue-30:intake-evaluation-evidence';

// This prepares a review draft only. It never scores a case, creates an issue,
// changes a policy, or authorizes execution.
export function prepareProposal({ evidence, decision, previous = [] }) {
  if (decision !== 'retain' || !Array.isArray(evidence) || !evidence.length || !Array.isArray(previous))
    throw new Error('Expected evidence, retain decision and previous proposals');
  const references = new Map();
  function add(row) {
    if (!row || !/^https:\/\/github\.com\/agentic-delivery-lab\/agentic-delivery-architecture\/issues\/30#issuecomment-[0-9]+$/.test(row.ref)
      || !Number.isSafeInteger(row.cases) || row.cases < 1
      || ['agreement','promptAccepted','schemaAccepted'].some(k => !Number.isSafeInteger(row[k]) || row[k] < 0 || row[k] > row.cases))
      throw new Error('Invalid aggregate evidence');
    const clean = Object.fromEntries(['ref','cases','agreement','promptAccepted','schemaAccepted'].map(k => [k,row[k]]));
    const prior = references.get(clean.ref);
    if (prior && JSON.stringify(prior) !== JSON.stringify(clean)) throw new Error('Conflicting evidence reference');
    references.set(clean.ref, clean);
  }
  let matched = false;
  for (const draft of previous) {
    if (draft?.key !== proposalKey || draft?.sourceIssue !== sourceIssue || !Array.isArray(draft.evidence))
      throw new Error('Unexpected prior proposal');
    matched = true;
    draft.evidence.forEach(add);
  }
  evidence.forEach(add);
  const orderedEvidence = [...references.values()].sort((a,b) => a.ref.localeCompare(b.ref));
  const experiment = 'If new evidence warrants reconsideration, compare the unchanged baseline and schema on a fresh owner-controlled set with independently recorded semantic judgments. Obtain approval before any run.';
  const approval = 'Owner approval of the experiment, access plan and budget before execution.';
  const title = 'Improve evidence capture for intake evaluation';
  const body = [
    'Source: ' + sourceIssue,
    'Evidence: ' + orderedEvidence.map(e => e.ref + ' (agreement ' + e.agreement + '/' + e.cases
      + ', limited validator accepts ' + e.promptAccepted + '/' + e.cases + ' prompt and '
      + e.schemaAccepted + '/' + e.cases + ' schema)').join('; '),
    'Proposed experiment: ' + experiment,
    'Priority: low, suggested.',
    'Required approval: ' + approval,
    'Decision: retain current controls. No execution is authorized.',
  ].join('\n\n');
  return {
    key: proposalKey, sourceIssue, disposition: matched ? 'update-existing' : 'draft-for-existing-issue',
    evidence: orderedEvidence, title, body,
    decision, priority: 'low — suggested',
    proposedExperiment: experiment, requiredApproval: approval,
    executionAuthorized: false,
  };
}

// Read only the owner's persisted review marker. Never write to GitHub.
export function findExistingDraft(comments) {
  if (!Array.isArray(comments)) throw new Error('Invalid comments');
  const matches = [];
  for (const comment of comments) {
    if (!['OWNER','MEMBER'].includes(comment.author_association) || typeof comment.body !== 'string') continue;
    const markers = [...comment.body.matchAll(/<!-- intake-review-draft:v1 (.+?) -->/g)];
    for (const marker of markers) {
      const draft = JSON.parse(marker[1]);
      if (draft.key !== proposalKey || draft.sourceIssue !== sourceIssue) continue;
      if (!Number.isSafeInteger(comment.id) || comment.id < 1) throw new Error('Invalid comment identity');
      matches.push({ commentId:comment.id, draft });
    }
  }
  if (matches.length > 1) throw new Error('Multiple persisted drafts require owner review');
  return matches;
}

export function readExistingDraft() {
  const pages = JSON.parse(execFileSync('gh', ['api','--paginate','--slurp',
    'repos/agentic-delivery-lab/agentic-delivery-architecture/issues/30/comments'],
    { encoding:'utf8', timeout:30000, maxBuffer:16 * 1024 * 1024, stdio:['ignore','pipe','pipe'] }));
  if (!Array.isArray(pages) || pages.some(page => !Array.isArray(page))) throw new Error('Invalid response');
  return findExistingDraft(pages.flat());
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    let text = '';
    for await (const chunk of process.stdin) {
      text += chunk;
      if (text.length > 65536) throw new Error('Input too large');
    }
    const input = JSON.parse(text);
    const args = process.argv.slice(2);
    if (args.length && (args.length !== 1 || args[0] !== '--from-github')) throw new Error('Invalid arguments');
    if (args[0] === '--from-github') {
      if (input.previous !== undefined) throw new Error('Previous drafts are loaded from GitHub');
      const existing = readExistingDraft();
      const proposal = prepareProposal({ ...input, previous:existing.map(x => x.draft) });
      process.stdout.write(JSON.stringify({ ...proposal, existingCommentId:existing[0]?.commentId ?? null }, null, 2) + '\n');
    } else {
      process.stdout.write(JSON.stringify(prepareProposal(input), null, 2) + '\n');
    }
  } catch {
    console.error('Invalid proposal input.');
    process.exitCode = 1;
  }
}
