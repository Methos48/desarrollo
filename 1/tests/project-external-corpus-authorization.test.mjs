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

test("local RUNTIME-30 policy authorizes only private training from the exact 162-item CC0/public-domain allowlist", async () => {
  const registry = JSON.parse(await readFile(new URL("../data/external-corpus/authorized-literature-sources-v1.json", import.meta.url), "utf8"));
  const evaluationPolicy = await readFile(new URL("../docs/RUNTIME30_AI_EVALUATION_POLICY.md", import.meta.url), "utf8");
  const auditDoc = await readFile(new URL("../docs/RUNTIME30_AUTHORIZED_REGISTRY_AUDIT.md", import.meta.url), "utf8");
  assert.equal(EXTERNAL_CORPUS_POLICY_ID, "OWNER-CC0-PD-TRAINING-2026-12-11");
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

test("all three MaCoCu sources match the canonical per-paragraph quality allowlist",async()=>{
  const registry=JSON.parse(await readFile(new URL("../data/external-corpus/authorized-literature-sources-v1.json",import.meta.url),"utf8"));
  const sources=registry.sources.filter(source=>source.sourceType==="macocu-parallel-sentence-tsv");
  assert.deepEqual(sources.map(source=>source.sourceId),[
    "macocu-tr-en-20","macocu-el-en-10","macocu-uk-en-10"
  ]);
  assert.equal(sources.length,3);
  for(const source of sources){
    assert.match(source.sourceScope,/every plus-separated src\/trg paragraph-quality label to be good or neargood/u);
    assert.equal(assertApprovedTestValidationSource(source),true,source.sourceId);
  }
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

test("every authorized Project Gutenberg work carries item-specific Brazil public-domain evidence",async()=>{
 const registry=JSON.parse(await readFile(new URL("../data/external-corpus/authorized-literature-sources-v1.json",import.meta.url),"utf8"));
 const books=registry.sources.filter(source=>source.sourceType==="project-gutenberg");
 assert.equal(books.length,24);
 for(const source of books){
  const evidence=source.additionalRightsEvidence;
  assert.ok(evidence,source.sourceId);
  assert.equal(evidence.jurisdiction,"Brazil",source.sourceId);
  assert.equal(evidence.law,"Lei 9.610/1998",source.sourceId);
  assert.equal(evidence.article,source.authorDeathYears?.length>1?42:41,source.sourceId);
  assert.equal(evidence.termYears,70,source.sourceId);
  assert.equal(evidence.publicDomainFrom,source.authorDeathYear+71+"-01-01",source.sourceId);
  assert.equal(evidence.proofUrl,"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm",source.sourceId);
 }
});

test("the three Czech Project Gutenberg additions have item-level U.S. and Brazil public-domain evidence",async()=>{
 const registry=JSON.parse(await readFile(new URL("../data/external-corpus/authorized-literature-sources-v1.json",import.meta.url),"utf8"));
 const byId=new Map(registry.sources.map(source=>[source.sourceId,source]));
 const expected=[
  ["project-gutenberg-cs-citanka-skoly-59765",59765,"Cítanka pro skoly obecné. Díl I","1984-01-01"],
  ["project-gutenberg-cs-cviceni-malickych-16843",16843,"Cvičení maličkých ve svatém náboženství křesťansko-katolickém","1962-01-01"],
  ["project-gutenberg-cs-sto-jisker-ethickych-68828",68828,"Sto jisker ethických","2015-01-01"]
 ];
 for(const [id,ebookId,title,publicDomainFrom] of expected){
  const source=byId.get(id);
  assert.ok(source,id);
  assert.equal(source.languageBase,"cs",id);
  assert.equal(source.ebookId,ebookId,id);
  assert.equal(source.title,title,id);
  assert.equal(source.expectedLanguage,"Czech",id);
  assert.equal(source.workLicense,"Public domain in the USA",id);
  assert.equal(source.rightsJurisdiction,"United States",id);
  assert.equal(source.additionalRightsEvidence.jurisdiction,"Brazil",id);
  assert.equal(source.additionalRightsEvidence.publicDomainFrom,publicDomainFrom,id);
  assert.equal(assertApprovedTestValidationSource(source),true,id);
 }
 const multi=byId.get("project-gutenberg-cs-citanka-skoly-59765");
 assert.equal(multi.authorshipType,"coauthored-indivisible");
 assert.equal(multi.additionalRightsEvidence.article,42);
 assert.deepEqual(multi.authorDeathYears,[
  {author:"Jan Stastný",deathYear:1913},
  {author:"Jan Lepar",deathYear:1902},
  {author:"Josef Sokol",deathYear:1912}
 ]);
 assert.throws(()=>assertApprovedTestValidationSource({...multi,authorDeathYears:[{author:"Jan Stastný",deathYear:1913}]}),{code:"SOURCE_NOT_ALLOWLISTED"});
});

test("the closed training registry contains only the exact 162 owner-authorized sources", async () => {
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
  assert.deepEqual([...new Set(registry.sources.map(item => item.languageBase))].sort(), [...expected].sort());
  assert.equal(registry.sources.length, 162);
  assert.equal(new Set(registry.sources.map(item => item.sourceId)).size, registry.sources.length);
  const types = registry.sources.reduce((map,item) => (map[item.sourceType]=(map[item.sourceType]??0)+1,map), {});
  assert.equal(types["cc0-repository-file"], 102);
  assert.equal(types["project-gutenberg"], 24);
  assert.equal(types["commons-public-domain-scan"], 1);
  assert.equal(types["common-voice-sentence-collector"], 31);
  assert.equal(types["librivox-indonesia-metadata"], 1);
  assert.equal(types["macocu-parallel-sentence-tsv"], 3);
  const macocu = registry.sources.filter(item => item.sourceType === "macocu-parallel-sentence-tsv");
  assert.deepEqual(macocu.map(item => item.languageBase).sort(), ["el","tr","uk"]);
  for (const source of macocu) {
    assert.equal(source.workLicense, "CC0-1.0");
    assert.equal(source.collectionLicense, "CC0-1.0");
    assert.equal(source.cc0Verified, true);
    assert.equal(source.rightsJurisdiction, "Worldwide");
    assert.match(source.sourceUrl, /^https:\/\/www\.clarin\.si\/repository\/xmlui\/bitstream\/handle\/11356\//u);
    assert.equal(source.licenseProofUrl, source.sourceProofUrl);
    assert.equal(source.sourceProofUrl, source.rightsProofUrl);
    assert.match(source.expectedMd5, /^[a-f0-9]{32}$/u);
    assert.equal(source.minimumBicleanerAiScore, 0.85);
    assert.equal(source.bifixerRankingPolicy, "positive-finite; higher-is-better; duplicate-resolution-only; not-a-normalized-probability");
    assert.equal(source.minimumBleualignScore, 0.70);
  }

  const librivox = registry.sources.filter(item => item.sourceType === "librivox-indonesia-metadata");
  assert.equal(librivox.length, 1);
  assert.equal(librivox[0].languageBase, "id");
  assert.equal(librivox[0].locale, "id-ID");
  assert.equal(librivox[0].workLicense, "CC0-1.0");
  assert.equal(librivox[0].collectionLicense, "CC0-1.0");
  assert.equal(librivox[0].cc0Verified, true);
  assert.equal(librivox[0].rightsJurisdiction, "Worldwide");
  assert.equal(librivox[0].sourceCommit, "a030062f4487b349481bf9c7cf8e107a910ebb68");
  assert.equal(librivox[0].path, "data/metadata_train.csv.gz");
  assert.match(librivox[0].blobSha256, /^[a-f0-9]{64}$/u);
  assert.match(librivox[0].sourceUrl, /\/resolve\/a030062f4487b349481bf9c7cf8e107a910ebb68\//u);
  assert.equal(librivox[0].sourceScope, "metadata_train.csv.gz; language=id (Indonesian; ISO 639-3 ind) only; transcripts only; no audio; exclude ace, bal, bug, min, jav and sun");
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
