#!/usr/bin/env node
/**
 * Executes a real approved-corpus training cycle without requiring a
 * repository secret. A one-run random key encrypts all generated checkpoints;
 * the complete staging directory is deleted before the process exits.
 * Nothing is uploaded, committed, or published. This is intentionally a
 * fresh run until durable private checkpoint credentials are available.
 */
import { randomBytes } from "node:crypto";
import { chmod, mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { runEncryptedApprovedTraining } from "./train-encrypted-approved-literature-runtime30.mjs";
import {
  assertRuntime30FullRetrainCompleted,
  assertRuntime30NewLearningApplied,
  assertRuntime30PrePostNonRegression
} from "./run-runtime30-private-training-cycle.mjs";

const AREA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPOSITORY_ROOT = path.resolve(AREA, "..");

function fail(message, code = "RUNTIME30_EPHEMERAL_TRAINING_FAILED") {
  throw Object.assign(new Error(message), { code });
}

export function parseEphemeralTrainingArguments(args) {
  if (!Array.isArray(args)) fail("Training arguments must be an array.", "INVALID_ARGUMENT");
  const seen = new Set();
  const output = [];
  for (const arg of args) {
    const match = typeof arg === "string" && /^--max-code-points=(\d+)$/u.exec(arg);
    if (!match || seen.has("max-code-points")) {
      fail("Only one --max-code-points=N option is accepted.", "INVALID_ARGUMENT");
    }
    const value = Number(match[1]);
    if (!Number.isSafeInteger(value) || value < 4000 || value > 120000) {
      fail("--max-code-points must be between 4000 and 120000.", "INVALID_ARGUMENT");
    }
    seen.add("max-code-points");
    output.push(arg);
  }
  return output.length ? output : ["--max-code-points=24000"];
}

function assertOutsideRepository(candidate) {
  const relative = path.relative(REPOSITORY_ROOT, path.resolve(candidate));
  if (relative === "" || (!relative.startsWith(".." + path.sep) && relative !== ".." && !path.isAbsolute(relative))) {
    fail("Ephemeral training staging must remain outside the Git repository.", "OUTPUT_PATH_INSIDE_REPOSITORY");
  }
}

export async function runRuntime30EphemeralTrainingCycle(args = [], dependencies = {}) {
  const trainingArgs = parseEphemeralTrainingArguments(args);
  const makeTemp = dependencies.mkdtempImpl ?? mkdtemp;
  const removeTemp = dependencies.rmImpl ?? rm;
  const setMode = dependencies.chmodImpl ?? chmod;
  const createKey = dependencies.randomBytesImpl ?? randomBytes;
  const train = dependencies.trainingRunner ?? runEncryptedApprovedTraining;

  const staging = await makeTemp(path.join(os.tmpdir(), "runtime30-ephemeral-training-"));
  let key = null;
  try {
    // Enter cleanup protection immediately after creating staging: permission,
    // path-validation and key-generation failures must not strand private data.
    assertOutsideRepository(staging);
    await setMode(staging, 0o700);
    const outputPath = path.join(staging, "runtime30-profile.json");
    key = createKey(32);
    if (!(key instanceof Uint8Array) || key.byteLength !== 32) {
      fail("Could not create a one-run 256-bit checkpoint key.", "EPHEMERAL_KEY_INVALID");
    }
    const env = {
      ...(dependencies.env ?? process.env),
      RUNTIME30_FORCE_FULL_RETRAIN: "true",
      RUNTIME30_REQUIRE_PREPOST_NON_REGRESSION: "true",
      RUNTIME30_REQUIRE_NEW_LEARNING: "true",
      RUNTIME30_CHECKPOINT_ENCRYPTION_KEY: Buffer.from(key).toString("base64")
    };
    const result = await train([...trainingArgs, "--output=" + outputPath], env, dependencies.trainingDependencies ?? {});
    if (!result || result.status !== "trained-and-runtime-verified" || result.languagesTrained !== 30) {
      fail("A fresh ephemeral rebuild must train and runtime-verify all 30 base languages.", "RUNTIME30_TRAINING_INCOMPLETE");
    }
    const validateTraining = dependencies.validateTrainingImpl ?? (training => {
      assertRuntime30FullRetrainCompleted(training, true);
      assertRuntime30NewLearningApplied(training, true);
      assertRuntime30PrePostNonRegression(training, true);
    });
    validateTraining(result);
    const { encryptedArtifacts, ...summary } = result;
    return Object.freeze({
      ...summary,
      encryptedArtifactCount: Array.isArray(encryptedArtifacts) ? encryptedArtifacts.length : 0,
      checkpointPersistence: Object.freeze({
        mode: "ephemeral-encrypted",
        encrypted: true,
        encryption: "AES-256-GCM",
        keyLifetime: "single-run-only",
        persisted: false,
        remoteStoreRequired: false,
        plaintextCheckpointPersisted: false,
        publicArtifactsCreated: false,
        stagingDeletedBeforeExit: true
      })
    });
  } finally {
    if (key instanceof Uint8Array) key.fill(0);
    await removeTemp(staging, { recursive: true, force: true });
  }
}

async function main() {
  const result = await runRuntime30EphemeralTrainingCycle(process.argv.slice(2));
  process.stdout.write(JSON.stringify(result, null, 2) + "\n");
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch(error => {
    process.stderr.write(JSON.stringify({
      code: error?.code ?? "RUNTIME30_EPHEMERAL_TRAINING_FAILED",
      message: String(error?.message ?? error),
      checkpointPersistence: "not-persisted"
    }) + "\n");
    process.exitCode = 1;
  });
}
