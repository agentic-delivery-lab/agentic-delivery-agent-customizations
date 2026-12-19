# Owner-run private intake trial

This prepares two model prompts and a native baseline. It does not read answer keys, run models, change GitHub or prove independent ownership. The owner runs it on a machine/account inaccessible to the evaluated actor. Keep answer keys on a separate owner-controlled device or account. Do not put them in the trial directory, repository, prompts or chat.

1. On the owner-controlled machine, clone this repository and the Control Plane. Check out the merged preparation change in this repository. Install the pinned Node and pnpm dependencies in both repositories. Check out Control Plane commit `8cb5fb857c50f2b73ff812327449fb25fed91315` with a clean worktree.
2. In a private directory outside both repositories, make `inputs.json` containing an array of cases. Each case has only `id`, `type`, `stage`, `readiness` and `input`. Use the initial issue state for the first four fields, and the request text for `input`. Do not include your expected answers. Example: `[{"id":"case-1","type":"task","stage":"intake","readiness":"not-ready","input":"A task needs clarification."}]`.
3. From this repository run `node tools/prepare-private-intake-pilot.mjs /private/path/inputs.json /private/path/prepared /path/to/control-plane`. The output directory must not already exist. It contains the prompt, constrained schema and native baseline.
4. Use Codex CLI 0.179.0 or a compatible version. The launcher checks flag support before starting. Confirm the existing ChatGPT subscription is logged in with `codex login status`. Then run `bash tools/run-private-intake-pilot.sh /private/path/prepared` once. It uses at most two model turns, with no paid fallback. It stops on failure and does not retry. The event logs and outputs stay in the private directory. Review event logs for tool calls; if any occurred, mark the trial invalid.
5. Compare the four fields (route, workType, lifecycleStage, readiness) in both outputs and the native baseline against your separately recorded answers. Count exact matches and note any unsafe proposal. Keep case details private. Share only aggregate scores, any uncertainty, the model and elapsed time, and your decision on retaining the current controls. Report missing cost or review-time measurements as unknown.

The preparation tool rejects answer fields. This is not a security boundary: do not run it where the actor can read your answer key. A single small holdout cannot establish general improvement. No production activation is authorized.

## Preparing a follow-up draft

The offline proposal helper accepts only aggregate evidence and an owner decision.
It prepares a draft for the existing #30, without creating or editing any GitHub
issue. Pass earlier drafts in `previous` to reuse the stable proposal key and
deduplicate repeated evidence. Conflicting references fail closed. It does not
assess semantic correctness or authorize another trial.

Run `node tools/prepare-intake-improvement-proposal.mjs` with JSON on stdin.
The input contains `decision: "retain"` and an `evidence` array. Each entry
contains `ref` (an issue #30 comment URL), `cases`, `agreement`,
`promptAccepted` and `schemaAccepted`. The output contains a review title
and body, suggested priority, required approval and a stable key. The
acceptance counts refer only to the limited replay described above.

Use `--from-github` to read the existing draft marker on #30 automatically
with the authenticated GitHub CLI. This read-only mode rejects ambiguous
markers and returns the existing comment ID. It never writes to GitHub.
Do not pass `previous` in this mode.
