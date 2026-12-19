import { test } from 'node:test';
import assert from 'node:assert/strict';
import { privateInputs } from '../tools/prepare-private-intake-pilot.mjs';

const example = { id:'case-1', type:'task', stage:'intake', readiness:'not-ready', input:'A task needs scope.' };
test('accepts only model-visible inputs', () => {
  assert.deepEqual(privateInputs([example]), [example]);
  assert.throws(() => privateInputs([{ ...example, expected:{ route:'hold' } }]));
  assert.throws(() => privateInputs([example, example]));
  assert.throws(() => privateInputs([]));
  assert.throws(() => privateInputs([{ ...example, id: undefined }]));
  assert.throws(() => privateInputs([{ ...example, id: 1 }]));
});
