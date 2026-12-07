import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  decryptRuntime30PrivateCheckpoint,
} from "../dist/runtime30-private-checkpoint-crypto.js";
import {
  encryptRuntime30TrainingArtifacts,
  runEncryptedApprovedTraining,
} from "../scripts/train-encrypted-approved-literature-runtime30.mjs";

const root = await mkdtemp(path.join(os.tmpdir(), "runtime30-encrypted-training-test-"));
const key = Buffer.alloc(32, 23);

test("writes only authenticated encrypted training artifacts and never persists the key", async () => {
  const input = path.join(root, "neural-checkpoint.json");
  const output = path.join(root, "neural-checkpoint.enc.json");
  const plaintext = JSON.stringify({ model: "runtime30", weights: [0.1, -0.2], private: true });
  await writeFile(input, plaintext, { mode: 0o600 });
  const [result] = await encryptRuntime30TrainingArtifacts([
    { inputPath: input, outputPath: output, artifactId: "runtime30-neural-checkpoint" },
  ], key, false);
  const serialized = await readFile(output, "utf8");
  assert.equal(serialized.includes("weights"), false);
  assert.equal(serialized.includes(key.toString("base64")), false);
  assert.equal(result.encrypted, true);
  assert.equal(result.plaintextSha256.length, 64);
  const restored = decryptRuntime30PrivateCheckpoint(
    JSON.parse(serialized), key, "runtime30-neural-checkpoint"
  );
  assert.equal(Buffer.from(restored).toString("utf8"), plaintext);
});

test("refuses to write plaintext or encrypted artifacts inside the repository", async () => {
  const input = path.join(root, "private.json");
  await writeFile(input, "{}");
  await assert.rejects(() => encryptRuntime30TrainingArtifacts([
    { inputPath: input, outputPath: path.resolve("1", "must-not-write.enc.json"), artifactId: "runtime30-test" },
  ], key), { code: "OUTPUT_PATH_INSIDE_REPOSITORY" });
});

test("production entrypoint refuses to train when the encryption key is absent or malformed", async () => {
  await assert.rejects(
    () => runEncryptedApprovedTraining(["--output=" + path.join(root, "profile.json")], {}),
    { code: "ENCRYPTION_KEY_MISSING" }
  );
  await assert.rejects(
    () => runEncryptedApprovedTraining(["--output=" + path.join(root, "profile.json")], {
      RUNTIME30_CHECKPOINT_ENCRYPTION_KEY: Buffer.alloc(16).toString("base64"),
    }),
    { code: "ENCRYPTION_KEY_MISSING" }
  );
});

test("removes private test artifacts", async () => {
  await rm(root, { recursive: true, force: true });
});
