import { fileURLToPath } from 'node:url';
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

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    let text = '';
    for await (const chunk of process.stdin) {
      text += chunk;
      if (text.length > 65536) throw new Error('Input too large');
    }
    const input = JSON.parse(text);
    process.stdout.write(JSON.stringify(prepareProposal(input), null, 2) + '\n');
  } catch {
    console.error('Invalid proposal input.');
    process.exitCode = 1;
  }
}
