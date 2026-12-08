#!/usr/bin/env node
/**
 * Offline preflight for the private RUNTIME-30 training cycle.
 * It validates configuration and the exact authorized registry without
 * downloading corpus text, contacting the checkpoint store or starting training.
 */
import {readFile} from "node:fs/promises";
import path from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {auditRuntime30AuthorizedRegistry} from "./audit-runtime30-authorized-registry.mjs";
import {readPrivateStoreConfig} from "./run-runtime30-private-training-cycle.mjs";

const AREA=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const REGISTRY=path.join(AREA,"data","external-corpus","authorized-literature-sources-v1.json");

export async function runRuntime30PrivateTrainingPreflight(env=process.env,dependencies={}) {
  const config=readPrivateStoreConfig(env);
  const registry=JSON.parse(await (dependencies.readFileImpl??readFile)(REGISTRY,"utf8"));
  const audit=auditRuntime30AuthorizedRegistry(registry);
  if(!audit.valid) {
    throw Object.assign(new Error("Authorized RUNTIME-30 source registry failed: "+audit.errors.join(" | ")),{
      code:"SOURCE_REGISTRY_INVALID",
      audit
    });
  }
  return Object.freeze({
    status:"ready-to-start",
    trainingPerformed:false,
    acquisitionPerformed:false,
    registryId:registry.registryId,
    authorizedSourceCount:audit.sourceCount,
    baseLanguagesCovered:audit.languageCount,
    requiredBaseLanguages:30,
    privateStoreEndpointValidated:true,
    privateStoreDestinationPrivacyVerified:false,
    destinationPrivacyCheck:"performed by the training cycle before checkpoint transfer",
    requiredSecretsPresent:true,
    secretValuesExposed:false,
    nextCommand:"npm run train:approved-literature-runtime30"
  });
}

async function main() {
  const report=await runRuntime30PrivateTrainingPreflight();
  process.stdout.write(JSON.stringify(report,null,2)+"\n");
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url) {
  main().catch(error=>{
    process.stderr.write(JSON.stringify({
      status:"blocked",
      code:error?.code??"RUNTIME30_PREFLIGHT_FAILED",
      message:String(error?.message??error),
      secretValuesExposed:false
    })+"\n");
    process.exitCode=1;
  });
}
