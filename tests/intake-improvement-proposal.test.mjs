import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { prepareProposal, sourceIssue, findExistingDraft } from '../tools/prepare-intake-improvement-proposal.mjs';

const evidence = {ref: sourceIssue + '#issuecomment-1', cases: 6, agreement: 5, promptAccepted: 2, schemaAccepted: 3};
test('drafts a review proposal and deduplicates replay without authorizing execution', () => {
  const draft = prepareProposal({ evidence:[evidence], decision:'retain' });
  assert.equal(draft.sourceIssue, sourceIssue);
  assert.equal(draft.disposition, 'draft-for-existing-issue');
  assert.equal(draft.executionAuthorized, false);
  assert.ok(draft.proposedExperiment && draft.requiredApproval && draft.priority);
  const replay = prepareProposal({ evidence:[evidence], decision:'retain', previous:[draft,draft] });
  assert.equal(replay.disposition, 'update-existing');
  assert.deepEqual(replay.evidence, [evidence]);
  assert.throws(() => prepareProposal({ evidence:[{...evidence, cases:1}], decision:'retain' }));
  assert.throws(() => prepareProposal({ evidence:[{...evidence, ref:'https://example.com'}], decision:'retain' }));
  assert.throws(() => prepareProposal({ evidence:[evidence], decision:'implement' }));
  assert.throws(() => prepareProposal({ evidence:[{...evidence, agreement:4}], decision:'retain', previous:[draft] }));
});

test('CLI reads an aggregate from stdin', () => {
  const result = JSON.parse(execFileSync(process.execPath, ['tools/prepare-intake-improvement-proposal.mjs'], {
    input: JSON.stringify({ evidence:[evidence], decision:'retain' }), encoding:'utf8',
  }));
  assert.equal(result.key, 'issue-30:intake-evaluation-evidence');
});

test('finds the persisted owner draft and rejects ambiguous duplicates', () => {
  const draft = prepareProposal({ evidence:[evidence], decision:'retain' });
  const marker = '<!-- intake-review-draft:v1 ' + JSON.stringify(draft) + ' -->';
  const owner = {id:123, author_association:'MEMBER', body:marker};
  assert.equal(findExistingDraft([owner])[0].commentId, 123);
  assert.deepEqual(findExistingDraft([{...owner, author_association:'NONE'}]), []);
  assert.throws(() => findExistingDraft([owner, {...owner,id:124}]));
  assert.throws(() => findExistingDraft([{...owner,body:'<!-- intake-review-draft:v1 invalid -->'}]));
});
