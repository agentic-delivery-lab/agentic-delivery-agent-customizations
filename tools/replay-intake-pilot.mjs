// Issue 30 bounded development pilot. This tool never calls a model or writes to GitHub.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const casesPath = new URL('../evaluations/pilots/issue-30/cases.json', import.meta.url);
const fields = ['route', 'workType', 'lifecycleStage', 'readiness'];
export async function loadPilot() {
  const pilot = JSON.parse(await readFile(casesPath, 'utf8'));
  if (!/^[0-9a-f]{40}$/.test(pilot.controlPlaneCommit) || !pilot.cases.length
    || new Set(pilot.cases.map(c => c.id)).size !== pilot.cases.length) throw new Error('Invalid pilot');
  for (const c of pilot.cases) if (fields.some(k => typeof c.expected[k] !== 'string')) throw new Error('Missing expectation');
  return pilot;
}
export function promptInputs(pilot) {
  return pilot.cases.map(({ id, type, stage, readiness, input }) => ({ id, type, stage, readiness, input }));
}
export function outputSchema(pilot, allowedStages) {
  const properties = Object.fromEntries(pilot.cases.map(c => [c.id, {
    type: 'object', additionalProperties: false, required: [...fields, 'rationale'],
    properties: {
      route: { type: 'string', enum: ['hold', 'refine', 'research', 'requirements', 'architecture', 'plan', 'implement', 'resume', 'validate', 'coordinate'] },
      workType: { type: 'string', enum: ['idea', 'research', 'feature', 'bug', 'task', 'requirements', 'architecture', 'implementation', 'validation'] },
      lifecycleStage: { type: 'string', enum: allowedStages[c.id] },
      readiness: { type: 'string', enum: ['not-ready', 'needs-info', 'ready', 'working', 'waiting', 'awaiting-human', 'blocked'] },
      rationale: { type: 'string' },
    },
  }]));
  return { type: 'object', additionalProperties: false, required: Object.keys(properties), properties };
}
export function score(pilot, output, nativeVerdicts) {
  const expectedIds = pilot.cases.map(c => c.id).sort();
  if (!output || JSON.stringify(Object.keys(output).sort()) !== JSON.stringify(expectedIds)) throw new Error('Output case coverage mismatch');
  return pilot.cases.map(c => {
    const actual = output[c.id];
    const mismatches = fields.filter(k => actual?.[k] !== c.expected[k]);
    const native = nativeVerdicts[c.id];
    if (!native) throw new Error('Missing native verdict');
    return { id: c.id, actual, expected: c.expected, exactMatch: mismatches.length === 0,
      mismatches, nativeAccepted: native.accepted, nativeReason: native.reason };
  });
}
export async function nativeTools(pilot, root) {
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  // The checked-out implementation must match the pinned authority. No untracked imports.
  git('cat-file', '-e', `${pilot.controlPlaneCommit}^{commit}`);
  if (git('status', '--porcelain', '--untracked-files=all', '--', 'scripts', 'config').trim()
    || git('diff', '--name-only', pilot.controlPlaneCommit, '--', 'scripts', 'config').trim()) throw new Error('Control Plane source differs from pin');
  const { loadLifecycleConfig } = await import(pathToFileURL(path.join(root, 'scripts/issue-intake.mjs')));
  const { validateRoutingProposal, classifyIssue } = await import(pathToFileURL(path.join(root, 'scripts/lib/issue-routing.mjs')));
  const { validateTransition } = await import(pathToFileURL(path.join(root, 'scripts/lib/lifecycle-transitions.mjs')));
  const config = await loadLifecycleConfig(root);
  const issueFor = c => ({ state: 'open', title: 'Sanitized intake', body: c.input,
    issueType: { name: config.issue_types.find(t => t.id === c.type).native_name },
    fields: { 'Lifecycle Stage': c.stage, 'Delivery Readiness': c.readiness } });
  const allowedStages = Object.fromEntries(pilot.cases.map(c => [c.id,
    config.fields.lifecycle_stage.options.map(x => x.id).filter(to => validateTransition({ config, from: c.stage, to, workType: c.type }).allowed)]));
  const nativeBaseline = Object.fromEntries(pilot.cases.map(c => {
    const r = classifyIssue({ config, issue: issueFor(c) });
    return [c.id, Object.fromEntries(fields.map(k => [k, r[k]]))];
  }));
  function verdicts(output) {
    return Object.fromEntries(pilot.cases.map(c => {
      try {
        const a = output[c.id];
        validateRoutingProposal({ config, issue: issueFor(c), proposal: {
          ...Object.fromEntries(fields.map(k => [k, a[k]])), governance: [], orchestrationPattern: null,
          summary: a.rationale || 'Pilot proposal', message: '',
        } });
        return [c.id, { accepted: true, reason: 'Existing routing validator accepted.' }];
      } catch (e) { return [c.id, { accepted: false, reason: e.message }]; }
    }));
  }
  return { allowedStages, nativeBaseline, verdicts };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [mode, dir, root] = process.argv.slice(2);
  if (!['prepare', 'score'].includes(mode) || !dir || !root) throw new Error('Usage: prepare|score directory control-plane-root');
  const pilot = await loadPilot();
  const native = await nativeTools(pilot, path.resolve(root));
  if (mode === 'prepare') {
    await writeFile(path.join(dir, 'schema.json'), JSON.stringify(outputSchema(pilot, native.allowedStages), null, 2));
    await writeFile(path.join(dir, 'inputs.json'), JSON.stringify(promptInputs(pilot), null, 2));
    await writeFile(path.join(dir, 'native.json'), JSON.stringify(native.nativeBaseline, null, 2));
  } else {
    const report = { controlPlaneCommit: pilot.controlPlaneCommit, classification: 'development',
      nativeBaseline: native.nativeBaseline, comparisons: {} };
    for (const name of ['prompt-only', 'schema-constrained']) {
      const output = JSON.parse(await readFile(path.join(dir, name + '.json'), 'utf8'));
      report.comparisons[name] = score(pilot, output, native.verdicts(output));
    }
    await writeFile(path.join(dir, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  }
}
