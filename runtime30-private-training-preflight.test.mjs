import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {runRuntime30PrivateTrainingPreflight} from "../scripts/preflight-runtime30-private-training.mjs";

const key=Buffer.alloc(32,19).toString("base64");
const validEnv={
  RUNTIME30_CHECKPOINT_STORE_URL:"https://api.github.com/repos/Methos48/runtime30-private-checkpoints/contents/runtime30/checkpoint-bundle.json",
  RUNTIME30_CHECKPOINT_STORE_TOKEN:"preflight-test-token-123456",
  RUNTIME30_CHECKPOINT_ENCRYPTION_KEY:key,
};

test("private training preflight reports configuration readiness without claiming acquisition or training",async()=>{
  const result=await runRuntime30PrivateTrainingPreflight(validEnv);
  assert.equal(result.status,"ready-to-start");
  assert.equal(result.trainingPerformed,false);
  assert.equal(result.acquisitionPerformed,false);
  const registry=JSON.parse(await readFile(new URL("../data/external-corpus/authorized-literature-sources-v1.json",import.meta.url),"utf8"));
  assert.equal(result.authorizedSourceCount,registry.sources.length);
  assert.equal(result.baseLanguagesCovered,30);
  assert.equal(result.privateStoreEndpointValidated,true);
  assert.equal(result.privateStoreDestinationPrivacyVerified,false);
  assert.equal(result.secretValuesExposed,false);
});

test("private training preflight blocks when any required secret is missing",async()=>{
  for(const name of Object.keys(validEnv)) {
    const env={...validEnv};
    delete env[name];
    await assert.rejects(()=>runRuntime30PrivateTrainingPreflight(env));
  }
});

test("private training preflight rejects a public or project checkpoint destination",async()=>{
  await assert.rejects(()=>runRuntime30PrivateTrainingPreflight({
    ...validEnv,
    RUNTIME30_CHECKPOINT_STORE_URL:"https://api.github.com/repos/Methos48/desarrollo/contents/checkpoint.json",
  }),{code:"PRIVATE_STORE_URL_INVALID"});
});
