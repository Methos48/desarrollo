import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  assertApprovedTestValidationSource,
  assertExternalTrainingDisabled,
  assertExternalCorpusOperationDisabled,
  EXTERNAL_CORPUS_POLICY_ID,
  LEGACY_REFERENCE_ONLY_POLICY_ID
} from "../scripts/external-corpus-policy.mjs";

test("local RUNTIME-30 policy authorizes only private training from the exact expandable CC0/public-domain allowlist", async () => {
  const registry = JSON.parse(await readFile(new URL("../data/external-corpus/authorized-literature-sources-v1.json", import.meta.url), "utf8"));
  const evaluationPolicy = await readFile(new URL("../docs/RUNTIME30_AI_EVALUATION_POLICY.md", import.meta.url), "utf8");
  const auditDoc = await readFile(new URL("../docs/RUNTIME30_AUTHORIZED_REGISTRY_AUDIT.md", import.meta.url), "utf8");
  assert.equal(EXTERNAL_CORPUS_POLICY_ID, "OWNER-CC0-PD-TRAINING-2026-12-05");
  assert.equal(LEGACY_REFERENCE_ONLY_POLICY_ID, "OWNER-COPYRIGHT-REFERENCE-ONLY-2026-12-03");
  assert.equal(registry.policyId, EXTERNAL_CORPUS_POLICY_ID);
  assert.equal(registry.trainingAllowed, true);
  assert.equal(registry.modelCreationAllowed, true);
  assert.equal(registry.neuralTrainingAllowed, true);
  assert.equal(registry.neuralCheckpointCreationAllowed, true);
  assert.equal(registry.neuralCheckpointPublicArtifactsAllowed, false);
  assert.equal(registry.neuralCheckpointRepositoryCommitAllowed, false);
  assert.equal(registry.rawTextPersistenceAllowed, false);
  assert.equal(registry.rawTextUploadedAllowed, false);
  assert.equal(registry.rawTextCommittedAllowed, false);
  assert.equal(registry.productIncorporationAllowed, false);
  assert.match(evaluationPolicy, /no tendrá validación humana externa como requisito/u);
  assert.match(evaluationPolicy, /AI-evaluated/u);
  assert.match(auditDoc, /assertApprovedTestValidationSource/u);
  assert.match(auditDoc, /No añadir texto fuente, extractos, OCR, checkpoints, pesos ni artefactos privados/u);
});

test("only exact allowlisted CC0/public-domain sources pass the test/validation source guard", () => {
  for (const source of [
    {sourceId:"cc0-sample",sourceType:"cc0",collectionLicense:"CC0-1.0"},
    {sourceId:"public-domain-sample",sourceType:"public-domain",workLicense:"Public domain"}
  ]) {
    assert.throws(() => assertApprovedTestValidationSource(source), {
      code:"SOURCE_NOT_ALLOWLISTED"
    });
  }
});

test("external model/profile training and generic corpus operations fail closed", () => {
  assert.throws(() => assertExternalTrainingDisabled("train n-gram profiles from external texts"), {
    code:"EXTERNAL_TRAINING_DISABLED"
  });
  for (const operation of [
    "acquire-tatoeba-corpus.mjs",
    "prepare-private-external-training-data.mjs",
    "train-character-ngram-profiles.mjs",
    "prepare-and-train-external-corpus-profiles.mjs",
    "import-common-voice-transcripts.mjs",
    "prepare-ud-word-segmentation-profiles.mjs",
    "evaluate-litbank-sample.mjs",
    "evaluate-storysparkqa-sample.mjs"
  ]) {
    assert.throws(() => assertExternalCorpusOperationDisabled(operation), {
      code:"EXTERNAL_CORPUS_OPERATION_DISABLED"
    });
  }
});

test("the expandable training registry covers all 30 languages and permitted source families", async () => {
  const registry = JSON.parse(await readFile(new URL("../data/external-corpus/authorized-literature-sources-v1.json", import.meta.url), "utf8"));
  const expected = ["en","zh","es","fr","de","ru","ja","pt","it","ar","ko","nl","hi","bn","ur","tr","pl","sv","fa","id","vi","el","he","uk","ro","cs","th","da","no","ta"];
  assert.equal(registry.policyId, EXTERNAL_CORPUS_POLICY_ID);
  assert.equal(registry.requiredLanguageCount, 30);
  assert.equal(registry.trainingAllowed, true);
  assert.equal(registry.modelCreationAllowed, true);
  assert.equal(registry.derivedProfileCreationAllowed, true);
  assert.equal(registry.productIncorporationAllowed, false);
  assert.equal(registry.derivedProfileUseInRuntimeAllowed, true);
  assert.equal(registry.rawTextPersistenceAllowed, false);
  assert.equal(registry.rawTextUploadedAllowed, false);
  assert.equal(registry.rawTextCommittedAllowed, false);
  assert.equal(registry.runtimeValidationAllowed, true);
  assert.deepEqual([...new Set(registry.sources.map(item => item.languageBase))], expected);
  assert.ok(registry.sources.length > 30);
  assert.equal(new Set(registry.sources.map(item => item.sourceId)).size, registry.sources.length);
  const types = registry.sources.reduce((map,item) => (map[item.sourceType]=(map[item.sourceType]??0)+1,map), {});
  assert.ok(types["cc0-repository-file"] > 75, "the CC0 source family must remain expandable beyond its initial batch");
  assert.equal(types["project-gutenberg"], 17);
  const czechGutenberg = registry.sources.find(item => item.sourceId === "project-gutenberg-cs-sto-jisker-ethickych-68828");
  assert.ok(czechGutenberg, "the newly approved Czech literary source must remain in the registry");
  assert.equal(czechGutenberg.languageBase, "cs");
  assert.equal(czechGutenberg.title, "Sto jisker ethických");
  assert.equal(czechGutenberg.workLicense, "Public domain in the USA");
  assert.equal(czechGutenberg.expectedLanguage, "Czech");
  assert.equal(czechGutenberg.rightsJurisdiction, "United States");
  assert.equal(types["commons-public-domain-scan"], 3);
  const manoesia = registry.sources.find(item => item.sourceId === "commons-id-manoesia-1930");
  assert.equal(manoesia.title, "Manoesia");
  assert.equal(manoesia.publicationYear, 1930);
  assert.equal(manoesia.authorDeathYear, 1945);
  assert.equal(manoesia.sourceVariety, "Peranakan Indonesian (historical spelling; 1930)");
  assert.equal(assertApprovedTestValidationSource(manoesia), true);
  assert.throws(() => assertApprovedTestValidationSource({...manoesia,rightsProofUrl:"https://example.invalid/File:Manoesia.pdf"}), {code:"SOURCE_NOT_ALLOWLISTED"});
  const hidoep = registry.sources.find(item => item.sourceId === "commons-id-hidoep-1940");
  assert.equal(hidoep.title, "Hidoep");
  assert.deepEqual(hidoep.pdfPageRange,{from:15,to:22});
  assert.equal(hidoep.sourceVariety, "Peranakan Indonesian (historical spelling; 1940)");
  assert.equal(hidoep.expectedFileSha1, "3d40396c16e804d4d529720e7444195cc5ed9e74");
  assert.equal(hidoep.expectedFileBytes, 51338543);
  assert.equal(assertApprovedTestValidationSource(hidoep), true);
  assert.throws(() => assertApprovedTestValidationSource({...hidoep,sourceUrl:"https://example.invalid/Hidoep.pdf"}), {code:"SOURCE_NOT_ALLOWLISTED"});
  assert.throws(() => assertApprovedTestValidationSource({...hidoep,expectedFileSha1:"a".repeat(40)}), {code:"SOURCE_NOT_ALLOWLISTED"});
  assert.equal(types["common-voice-sentence-collector"], 31);
  assert.equal(new Set(registry.sources.filter(item=>item.sourceType==="common-voice-sentence-collector").map(item=>item.languageBase)).size, 30);
  for (const source of registry.sources.filter(item=>item.sourceType==="common-voice-sentence-collector")) {
    assert.equal(source.collectionLicense,"CC0-1.0");
    assert.equal(source.workLicense,"CC0-1.0");
    assert.equal(source.cc0Verified,true);
    assert.match(source.path,/^server\/data\/.+\/sentence-collector\.txt$/u);
    assert.equal(source.sourceCommit,"f7f266927a264bdaa0b4c9e495f8ab0bb4aba4b8");
  }
  for (const source of registry.sources) {
    assert.equal(assertApprovedTestValidationSource(source), true, source.languageBase);
  }
});

test("the owner source guard rejects CC-BY, unverified and out-of-list sources", async () => {
  const registry = JSON.parse(await readFile(new URL("../data/external-corpus/authorized-literature-sources-v1.json", import.meta.url), "utf8"));
  const cc0 = registry.sources.find(item => item.sourceType === "cc0-repository-file");
  assert.throws(() => assertApprovedTestValidationSource({...cc0,collectionLicense:"CC-BY-SA"}), {code:"SOURCE_LICENSE_DENIED"});
  assert.throws(() => assertApprovedTestValidationSource({...cc0,sourceCommit:"main"}), {code:"SOURCE_NOT_ALLOWLISTED"});
  assert.throws(() => assertApprovedTestValidationSource({...cc0,rightsJurisdiction:undefined}), {code:"SOURCE_NOT_ALLOWLISTED"});
  for (const source of registry.sources.filter(item=>item.sourceType==="cc0-repository-file")) {
    assert.equal(source.rightsJurisdiction,"United States",source.sourceId);
  }
  const commonVoice = registry.sources.find(item => item.sourceType === "common-voice-sentence-collector");
  assert.throws(() => assertApprovedTestValidationSource({...commonVoice,languageBase:"es"}), {code:"SOURCE_NOT_ALLOWLISTED"});
  assert.throws(() => assertApprovedTestValidationSource({...commonVoice,locale:"xx"}), {code:"SOURCE_NOT_ALLOWLISTED"});
  assert.throws(() => assertApprovedTestValidationSource({sourceId:"not-listed",languageBase:"en",sourceType:"unknown"}), {code:"SOURCE_NOT_ALLOWLISTED"});
});

test("acquisition and training provenance never invent a default rights jurisdiction", async () => {
  const acquisition = await readFile(new URL("../scripts/acquire-train-approved-literature-runtime30.mjs", import.meta.url), "utf8");
  const trainer = await readFile(new URL("../scripts/train-approved-literature-runtime30.mjs", import.meta.url), "utf8");
  assert.match(acquisition, /jurisdiction:source\.rightsJurisdiction/u);
  assert.match(trainer, /jurisdiction:source\.rightsJurisdiction/u);
  assert.doesNotMatch(acquisition, /rightsJurisdiction\s*\?\?\s*["']United States["']/u);
  assert.doesNotMatch(trainer, /rightsJurisdiction\s*\?\?\s*["']United States["']/u);
  const registry = JSON.parse(await readFile(new URL("../data/external-corpus/authorized-literature-sources-v1.json", import.meta.url), "utf8"));
  for (const source of registry.sources) {
    assert.ok(typeof source.rightsJurisdiction === "string" && source.rightsJurisdiction.length > 0, source.sourceId);
  }
});
