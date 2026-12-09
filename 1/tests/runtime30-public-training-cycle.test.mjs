import test from "node:test";
import assert from "node:assert/strict";
import {
  runRuntime30PublicTrainingCycle,
  pullRuntime30PublicCheckpoint,
  pushRuntime30PublicCheckpoint
} from "../scripts/run-runtime30-public-training-cycle.mjs";

const expected = {
  code: "PUBLIC_CHECKPOINTS_DISABLED_BY_POLICY",
  message: /forbids downloading, publishing, or persisting plaintext checkpoints/u
};

test("legacy public checkpoint download fails closed before network or file access", async () => {
  let calls = 0;
  await assert.rejects(
    () => pullRuntime30PublicCheckpoint({
      token: "unused-test-token",
      endpoint: "https://api.github.com/repos/Methos48/desarrollo/contents/checkpoint.json",
      outputPath: "/tmp/should-not-be-created.json",
      fetchImpl: async () => { calls++; throw new Error("network must not run"); },
      writeFileImpl: async () => { calls++; throw new Error("file write must not run"); }
    }),
    expected
  );
  assert.equal(calls, 0);
});

test("legacy public checkpoint upload fails closed before reading or publishing bytes", async () => {
  let calls = 0;
  await assert.rejects(
    () => pushRuntime30PublicCheckpoint({
      token: "unused-test-token",
      endpoint: "https://api.github.com/repos/Methos48/desarrollo/contents/checkpoint.json",
      inputPath: "/tmp/should-not-be-read.json",
      readFileImpl: async () => { calls++; throw new Error("file read must not run"); },
      fetchImpl: async () => { calls++; throw new Error("network must not run"); }
    }),
    expected
  );
  assert.equal(calls, 0);
});

test("legacy public training fails closed regardless of credentials or injected dependencies", async () => {
  let calls = 0;
  await assert.rejects(
    () => runRuntime30PublicTrainingCycle(["--max-code-points=4000"], {
      GITHUB_TOKEN: "valid-looking-test-token-123456",
      GITHUB_REPOSITORY: "Methos48/desarrollo"
    }, {
      pullImpl: async () => { calls++; },
      pushImpl: async () => { calls++; },
      trainImpl: async () => { calls++; }
    }),
    expected
  );
  assert.equal(calls, 0);
});
