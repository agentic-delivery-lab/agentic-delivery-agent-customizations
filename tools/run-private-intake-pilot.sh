#!/usr/bin/env bash
# Owner-run only. Each invocation directory permits at most two model turns.
set -euo pipefail
umask 077
dir=${1:?Usage: bash tools/run-private-intake-pilot.sh PREPARED_DIRECTORY}
dir=$(cd "$dir" && pwd)
test -s "$dir/prompt.txt" && test -s "$dir/schema.json"
unset OPENAI_API_KEY CODEX_API_KEY
common=(--ephemeral --ignore-user-config --no-subagents --sandbox read-only --skip-git-repo-check --model gpt-6-luna -c 'model_reasoning_effort="max"' --json)
# Parse every flag before consuming the trial marker; help performs no model turn.
if ! codex exec "${common[@]}" --output-schema "$dir/schema.json" --output-last-message "$dir/schema-constrained.json" --help >/dev/null 2>&1; then
  echo 'A compatible Codex CLI is required (tested with 0.179.0).' >&2; exit 1
fi
status=$(codex login status 2>&1) || { echo 'ChatGPT login required.' >&2; exit 1; }
case "$status" in *"Logged in using ChatGPT"*) ;; *) echo 'ChatGPT subscription login required.' >&2; exit 1;; esac
# Exclusive marker prevents repeating either turn after a failure.
mkdir "$dir/started" || { echo 'This trial has already started; no retry.' >&2; exit 1; }
cd "$dir"
codex exec "${common[@]}" --output-last-message prompt-only.json - < prompt.txt > prompt-only.events
codex exec "${common[@]}" --output-schema schema.json --output-last-message schema-constrained.json - < prompt.txt > schema-constrained.events
echo 'Both turns completed. Keep outputs private and review them against your answers.'
