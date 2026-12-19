# Issue 30 intake evaluation

This is a bounded development pilot for [Architecture #30](https://github.com/agentic-delivery-lab/agentic-delivery-architecture/issues/30), under ADR-0025. It is not a protected holdout or production qualification.

## Method

The preregistered case file contains one sanitized historical observation and three synthetic boundary cases. Expected fields were committed at `090c95259d15f5764b7925d281e3089bde2d50e0` before the two comparison turns. The discovery turn proposed native deterministic handling, a context-aware schema, and a bounded retry. Its hypothesis was that context-aware constraints reduce invalid proposals without reducing semantic correctness.

The two model turns used identical prompts and input. The second additionally used the generated JSON output schema. Both used the same explicit model and effort. The native baseline runs the pinned Control Plane classifier without a model. The replay compares the four declared decision fields and records whether the existing routing validator accepts the proposed fields. Non-hold model proposals lack the required orchestration pattern and are rejected by that validator. The pilot never applies a proposal.

## Results and limits

Prompt-only matched 2 of 4 expected field sets and the constrained condition matched 3 of 4. The existing routing validator accepted 2 of 4 prompt-only proposals and 4 of 4 schema-constrained proposals. The constrained proposal for the historical case still selected Intake instead of Decision. The native classifier matched 0 of 4 complete expected field sets, and its behavior is recorded separately. These small, deliberately selected cases do not establish general superiority or independent semantic correctness.

The prompt-only turn used 13,449 input and 324 output tokens in 12 seconds. The constrained turn used 18,496 input and 236 output tokens in 7 seconds. These single observations include different schema overhead and CLI startup. No monetary cost or subscription allowance was measured. Discovery used 17,531 input and 255 output tokens. No tool calls were observed in the three event streams.

The proposed disposition is to retain the current deterministic gate and avoid a production change until an independent reviewer assesses the evidence. A protected holdout was not accessed or created. Without independent assessment and protected evaluation, comparative improvement remains inconclusive. The owner must review the semantic results and any decision to retain or change the workflow.

## Replay

With Node 24+, dependencies installed, and a clean Control Plane checkout whose `scripts` and `config` match the pinned commit, run:

```sh
node tools/replay-intake-pilot.mjs prepare /path/to/temporary-directory /path/to/control-plane
node tools/replay-intake-pilot.mjs score /path/to/evidence-directory /path/to/control-plane
node --test tests/intake-pilot.test.mjs
```

The evidence directory must contain `prompt-only.json` and `schema-constrained.json`. The score command writes `report.json` there. The committed `evidence/replay-report.json` is the recorded result. Model outputs, prompt, schema, discovery result and usage are retained in `evidence/`. The schema is a generated snapshot, not an alternative lifecycle authority. Replaying scores does not call a model. A new model run or protected holdout requires separate authorization.
