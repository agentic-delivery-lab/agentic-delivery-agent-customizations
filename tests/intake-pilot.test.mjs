import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { loadPilot, outputSchema, promptInputs, score } from '../tools/replay-intake-pilot.mjs';

const base = new URL('../evaluations/pilots/issue-30/evidence/', import.meta.url);
const read = async name => JSON.parse(await readFile(new URL(name, base), 'utf8'));

test('pilot inputs do not expose expected outcomes to the model', async () => {
  const pilot = await loadPilot();
  const inputs = promptInputs(pilot);
  assert.equal(inputs.length, 4);
  assert.ok(inputs.every(c => !('expected' in c) && !('origin' in c)));
  assert.equal(pilot.cases.filter(c => c.origin === 'sanitized-history').length, 1);
});

test('recorded model outputs reproduce the exact outcome scores', async () => {
  const pilot = await loadPilot();
  const report = await read('replay-report.json');
  for (const name of ['prompt-only', 'schema-constrained']) {
    const rows = report.comparisons[name];
    const native = Object.fromEntries(rows.map(r => [r.id, { accepted: r.nativeAccepted, reason: r.nativeReason }]));
    assert.deepEqual(score(pilot, await read(name + '.json'), native), rows);
  }
  assert.throws(() => score(pilot, {}, {}), /coverage/);
});

test('schema requires every case and excludes Parked for Architecture', async () => {
  const pilot = await loadPilot();
  const schema = await read('schema.json');
  assert.deepEqual(schema.required, pilot.cases.map(c => c.id));
  assert.ok(!schema.properties['architecture-owner-decision'].properties.lifecycleStage.enum.includes('parked'));
  assert.ok(schema.properties['idea-deferred'].properties.lifecycleStage.enum.includes('parked'));
  assert.deepEqual(outputSchema(pilot, Object.fromEntries(pilot.cases.map(c =>
    [c.id, schema.properties[c.id].properties.lifecycleStage.enum]))), schema);
});

test('documented exact-match counts agree with the recorded evidence', async () => {
  const report = await read('replay-report.json');
  const readme = await readFile(new URL('../README.md', base), 'utf8');
  assert.equal(report.comparisons['prompt-only'].filter(r => r.exactMatch).length, 2);
  assert.equal(report.comparisons['schema-constrained'].filter(r => r.exactMatch).length, 3);
  assert.match(readme, /Prompt-only matched 2 of 4 expected field sets and the constrained condition matched 3 of 4/);
});
