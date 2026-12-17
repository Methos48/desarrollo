import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import os from "node:os";
import {
  parseEphemeralTrainingArguments,
  runRuntime30EphemeralTrainingCycle
} from "../scripts/run-runtime30-ephemeral-training-cycle.mjs";

test("ephemeral training accepts only a bounded source sample size", () => {
  assert.deepEqual(parseEphemeralTrainingArguments([]), ["--max-code-points=24000"]);
  assert.deepEqual(parseEphemeralTrainingArguments(["--max-code-points=120000"]), ["--max-code-points=120000"]);
  assert.throws(() => parseEphemeralTrainingArguments(["--max-code-points=3000"]), { code: "INVALID_ARGUMENT" });
  assert.throws(() => parseEphemeralTrainingArguments(["--max-code-points=4000", "--max-code-points=6000"]), { code: "INVALID_ARGUMENT" });
  assert.throws(() => parseEphemeralTrainingArguments(["--output=/tmp/unsafe.json"]), { code: "INVALID_ARGUMENT" });
});

test("ephemeral training generates a one-run key, verifies 30 languages, and removes staging", async () => {
  let stagingPath;
  let removed = false;
  let observedKey;
  let observedOutput;
  let validationCalls = 0;
  const result = await runRuntime30EphemeralTrainingCycle(["--max-code-points=6000"], {
    env: { CI: "true" },
    mkdtempImpl: async prefix => {
      stagingPath = path.join(os.tmpdir(), "runtime30-test-staging");
      assert.equal(prefix, path.join(os.tmpdir(), "runtime30-ephemeral-training-"));
      return stagingPath;
    },
    chmodImpl: async (target, mode) => {
      assert.equal(target, stagingPath);
      assert.equal(mode, 0o700);
    },
    randomBytesImpl: size => {
      assert.equal(size, 32);
      return Buffer.alloc(32, 23);
    },
    trainingRunner: async (args, env) => {
      observedKey = env.RUNTIME30_CHECKPOINT_ENCRYPTION_KEY;
      assert.equal(env.RUNTIME30_FORCE_FULL_RETRAIN, "true");
      assert.equal(env.RUNTIME30_REQUIRE_PREPOST_NON_REGRESSION, "true");
      assert.equal(env.RUNTIME30_REQUIRE_NEW_LEARNING, "true");
      observedOutput = args.find(value => value.startsWith("--output="))?.slice("--output=".length);
      assert.ok(observedOutput.startsWith(stagingPath + path.sep));
      assert.equal(args.includes("--max-code-points=6000"), true);
      return {
        status: "trained-and-runtime-verified",
        languagesTrained: 30,
        encryptedArtifacts: [{ kind: "bundle" }]
      };
    },
    validateTrainingImpl: training => {
      assert.equal(training.languagesTrained, 30);
      validationCalls++;
    },
    rmImpl: async (target, options) => {
      assert.equal(target, stagingPath);
      assert.deepEqual(options, { recursive: true, force: true });
      removed = true;
    }
  });
  assert.equal(Buffer.from(observedKey, "base64").length, 32);
  assert.equal(observedOutput, path.join(stagingPath, "runtime30-profile.json"));
  assert.equal(removed, true);
  assert.equal(result.encryptedArtifactCount, 1);
  assert.equal(validationCalls, 1);
  assert.equal(result.checkpointPersistence.mode, "ephemeral-encrypted");
  assert.equal(result.checkpointPersistence.persisted, false);
  assert.equal(result.checkpointPersistence.publicArtifactsCreated, false);
});

test("ephemeral training deletes staging after a failed or incomplete run", async () => {
  let removed = false;
  await assert.rejects(() => runRuntime30EphemeralTrainingCycle([], {
    mkdtempImpl: async () => path.join(os.tmpdir(), "runtime30-test-failure"),
    chmodImpl: async () => {},
    randomBytesImpl: () => Buffer.alloc(32, 5),
    trainingRunner: async () => ({ status: "incomplete", languagesTrained: 29 }),
    rmImpl: async () => { removed = true; }
  }), { code: "RUNTIME30_TRAINING_INCOMPLETE" });
  assert.equal(removed, true);
});


test("ephemeral training removes staging when setup permissions fail", async () => {
  let removed = false;
  await assert.rejects(() => runRuntime30EphemeralTrainingCycle([], {
    mkdtempImpl: async () => path.join(os.tmpdir(), "runtime30-test-chmod-failure"),
    chmodImpl: async () => { throw new Error("chmod failed"); },
    rmImpl: async () => { removed = true; }
  }), /chmod failed/u);
  assert.equal(removed, true);
});

test("ephemeral training removes staging and rejects an invalid key", async () => {
  let removed = false;
  await assert.rejects(() => runRuntime30EphemeralTrainingCycle([], {
    mkdtempImpl: async () => path.join(os.tmpdir(), "runtime30-test-invalid-key"),
    chmodImpl: async () => {},
    randomBytesImpl: () => Buffer.alloc(31),
    trainingRunner: async () => { throw new Error("training must not start"); },
    rmImpl: async () => { removed = true; }
  }), { code: "EPHEMERAL_KEY_INVALID" });
  assert.equal(removed, true);
});


test("rejects a runtime-verified ephemeral result that does not prove a fresh three-engine rebuild",async()=>{
  let removed=false;
  await assert.rejects(()=>runRuntime30EphemeralTrainingCycle(["--max-code-points=6000"],{
    env:{},
    mkdtempImpl:async()=>path.join(os.tmpdir(),"runtime30-test-missing-learning-evidence"),
    chmodImpl:async()=>{},
    randomBytesImpl:()=>Buffer.alloc(32,7),
    trainingRunner:async()=>({
      status:"trained-and-runtime-verified",
      languagesTrained:30,
      trainingExecuted:true,
      engineTrainingExecuted:{statistical:true,neural:true,specialist:true}
    }),
    rmImpl:async()=>{removed=true}
  }),{code:"FULL_RETRAIN_INCOMPLETE"});
  assert.equal(removed,true);
});
