import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateBoundSourceIssue } from '../validators/repository-delivery/validate-source-issue.mjs';

function request(name, id = 1234) {
  let reads = 0;
  const options = {
    repositoryRoot: '/consumer', repositoryIdentity: { name, id }, env: {},
    execFileImpl: async (command, args) => {
      assert.equal(command, 'gh');
      reads += 1;
      const endpoint = args.at(-1);
      if (endpoint === `repos/${name}`) return { stdout: JSON.stringify({ id, full_name: name }) };
      assert.equal(endpoint, `repos/${name}/issues/2`);
      return { stdout: JSON.stringify({ number: 2, state: 'open', html_url: `https://github.com/${name}/issues/2` }) };
    },
  };
  return { options, reads: () => reads };
}

test('native dot-prefixed repositories can bind their open source issue', async () => {
  for (const name of ['agentic-delivery-lab/.github', 'agentic-delivery-lab/.github-private']) {
    const input = request(name);
    const result = await validateBoundSourceIssue('2', input.options);
    assert.equal(result.repository, name);
    assert.equal(result.repositoryId, 1234);
    assert.equal(input.reads(), 2);
  }
});

test('dot path aliases and malformed repository identities fail before network access', async () => {
  for (const name of ['owner/.', 'owner/..', 'owner/', '/repo', 'owner/a/b', 'owner/.git?x', '../repo']) {
    const input = request(name);
    await assert.rejects(validateBoundSourceIssue('2', input.options), /explicit consumer root/);
    assert.equal(input.reads(), 0);
  }
});

test('dot-prefixed names still require the expected native repository id', async () => {
  const input = request('agentic-delivery-lab/.github');
  input.options.execFileImpl = async () => ({ stdout: JSON.stringify({ id: 9999, full_name: 'agentic-delivery-lab/.github' }) });
  await assert.rejects(validateBoundSourceIssue('2', input.options), /native repository identity does not match/);
});
