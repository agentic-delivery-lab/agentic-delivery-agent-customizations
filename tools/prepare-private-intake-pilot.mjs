import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPilot, nativeTools, outputSchema, promptInputs } from './replay-intake-pilot.mjs';

// Prepare inputs only. Never invoke a model or read expected answers.
export function privateInputs(value) {
  if (!Array.isArray(value) || !value.length) throw new Error('Expected a nonempty case array');
  const ids = new Set();
  return value.map(c => {
    if (!c || Object.keys(c).some(k => !['id','type','stage','readiness','input'].includes(k))
      || typeof c.id !== 'string' || !/^[a-z0-9-]+$/.test(c.id) || ids.has(c.id)
      || ['type','stage','readiness','input'].some(k => typeof c[k] !== 'string' || !c[k].trim()))
      throw new Error('Invalid case; include only id, type, stage, readiness and input');
    ids.add(c.id);
    return { id:c.id, type:c.type, stage:c.stage, readiness:c.readiness, input:c.input };
  });
}
async function main() {
  const [input, output, controlPlane] = process.argv.slice(2);
  if (!input || !output || !controlPlane) throw new Error('Usage: input.json new-output-directory control-plane-checkout');
  const cases = privateInputs(JSON.parse(await readFile(input, 'utf8')));
  const pilot = { ...await loadPilot(), cases };
  const native = await nativeTools(pilot, path.resolve(controlPlane));
  const prompt = (await readFile(new URL('../evaluations/pilots/issue-30/evidence/prompt.txt', import.meta.url), 'utf8')).split('Cases follow.')[0] + 'Cases follow.\n' + JSON.stringify(promptInputs(pilot), null, 2);
  const schema = outputSchema(pilot, native.allowedStages);
  await mkdir(output, { mode:0o700 });
  const put = (name, value) => writeFile(path.join(output, name), value, { mode:0o600, flag:'wx' });
  await put('prompt.txt', prompt);
  await put('schema.json', JSON.stringify(schema, null, 2));
  await put('native.json', JSON.stringify(native.nativeBaseline, null, 2));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(() => { console.error('Preparation failed. Check input format, output directory and pinned Control Plane checkout.'); process.exitCode = 1; });
}
