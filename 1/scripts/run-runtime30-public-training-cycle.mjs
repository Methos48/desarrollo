#!/usr/bin/env node
/**
 * Legacy public-checkpoint entrypoint retained only to fail closed for compatibility.
 *
 * The active RUNTIME-30 source authorization forbids public checkpoint artifacts,
 * plaintext checkpoint persistence, and committing checkpoints to this repository.
 * Use run-runtime30-private-training-cycle.mjs with encrypted private storage instead.
 */
import path from "node:path";
import { pathToFileURL } from "node:url";

const BLOCK_CODE = "PUBLIC_CHECKPOINTS_DISABLED_BY_POLICY";
const BLOCK_MESSAGE =
  "BLOCKED: RUNTIME-30 policy forbids downloading, publishing, or persisting plaintext checkpoints in a public repository. Use the private encrypted checkpoint cycle.";

function rejectPublicCheckpointOperation() {
  throw Object.assign(new Error(BLOCK_MESSAGE), { code: BLOCK_CODE });
}

/** @deprecated Public checkpoint download is disabled by the current source authorization. */
export async function pullRuntime30PublicCheckpoint() {
  rejectPublicCheckpointOperation();
}

/** @deprecated Public checkpoint upload is disabled by the current source authorization. */
export async function pushRuntime30PublicCheckpoint() {
  rejectPublicCheckpointOperation();
}

/** @deprecated Public checkpoint training is disabled; use the private encrypted training cycle. */
export async function runRuntime30PublicTrainingCycle() {
  rejectPublicCheckpointOperation();
}

async function main() {
  await runRuntime30PublicTrainingCycle();
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch(error => {
    process.stderr.write(JSON.stringify({
      code: error?.code ?? BLOCK_CODE,
      message: String(error?.message ?? BLOCK_MESSAGE)
    }) + "\n");
    process.exitCode = 1;
  });
}
