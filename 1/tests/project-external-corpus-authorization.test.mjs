import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { RUNTIME30_AUTHORIZED_SOURCE_COUNT } from "../scripts/audit-runtime30-authorized-registry.mjs";
import {
  assertApprovedTestValidationSource,
  assertExternalTrainingDisabled,
  assertExternalCorpusOperationDisabled,
  EXTERNAL_CORPUS_POLICY_ID,
  LEGACY_REFERENCE_ONLY_POLICY_ID
} from "../scripts/external-corpus-policy.mjs";

test("local RUNTIME-30 policy authorizes only private training from the owner-authorized CC0/public-domain allowlist", async () => {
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
    "macocu-el-en-10","macocu-tr-en-20","macocu-uk-en-10"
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

test("Romanian DraCor is admitted only as its exact pinned CC0/public-domain play", async () => {
  const registry = JSON.parse(await readFile(new URL("../data/external-corpus/authorized-literature-sources-v1.json", import.meta.url), "utf8"));
  const source = registry.sources.find(item => item.sourceId === "dracor-ro-carlanii-1849");
  assert.ok(source);
  assert.equal(assertApprovedTestValidationSource(source), true);
  assert.equal(source.title,"Cârlanii");
  assert.equal(source.firstPublicationYear,1849);
  assert.equal(source.authorDeathDate,"1868-08-24");
  assert.equal(source.publicDomainFrom,"1939-01-01");
  for (const changed of [
    {...source,sourceCommit:"0".repeat(40)},
    {...source,blobSha:"0".repeat(40)},
    {...source,licenseBlobSha:"0".repeat(40)},
    {...source,blobSize:source.blobSize+1},
    {...source,workLicense:"Public domain in the United States"},
    {...source,collectionLicense:"CC0-2.0"},
    {...source,authorDeathYear:1900},
    {...source,rightsProofUrl:"https://example.invalid/law"}
  ]) {
    assert.throws(() => assertApprovedTestValidationSource(changed), {code:"SOURCE_NOT_ALLOWLISTED"});
  }
});

test("LibriVox Indonesian metadata is denied by source type and identity pending its work-level rights/privacy audit", () => {
  const quarantine = {code:"SOURCE_RIGHTS_PRIVACY_REVIEW_PENDING"};
  assert.throws(() => assertApprovedTestValidationSource({
    sourceId:"librivox-indonesia-metadata-train-id", sourceType:"librivox-indonesia-metadata", languageBase:"id"
  }), quarantine);
  assert.throws(() => assertApprovedTestValidationSource({
    sourceId:"librivox-indonesia-metadata-train-id", sourceType:"cc0-repository-file", languageBase:"id"
  }), quarantine);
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
 assert.ok(books.length>=45,`expected at least the 45 individually audited Gutenberg works; found ${books.length}`);
 for(const source of books){
  const evidence=source.additionalRightsEvidence;
  assert.ok(evidence,source.sourceId);
  assert.equal(evidence.jurisdiction,"Brazil",source.sourceId);
  assert.equal(evidence.law,"Lei 9.610/1998",source.sourceId);
  assert.equal(evidence.article,source.authorDeathYears?.length>1?42:41,source.sourceId);
  assert.equal(evidence.termYears,70,source.sourceId);
  const primaryDeathYear=source.authorDeathYears?.length>0
   ?Math.max(...source.authorDeathYears.map(item=>item.deathYear))
   :(source.creatorDeathYear??source.authorDeathYear);
  const latestRightsholderDeathYear=Math.max(primaryDeathYear,
   ...(source.additionalRightsHolders??[]).map(item=>item.deathYear));
  assert.equal(evidence.publicDomainFrom,latestRightsholderDeathYear+71+"-01-01",source.sourceId);
  assert.equal(evidence.proofUrl,"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm",source.sourceId);
 }
});

test("Italian Lucatelli Gutenberg source has an exact single-author Brazilian Article 41 rights record",async()=>{
 const registry=JSON.parse(await readFile(new URL("../data/external-corpus/authorized-literature-sources-v1.json",import.meta.url),"utf8"));
 const source=registry.sources.find(item=>item.sourceId==="project-gutenberg-it-cosi-parlarono-due-imbecilli-79683");
 assert.ok(source);
 assert.equal(source.languageBase,"it");
 assert.equal(source.expectedLanguage,"Italian");
 assert.equal(source.author,"Luigi Lucatelli");
 assert.equal(source.authorDeathYear,1915);
 assert.equal(source.translator,undefined);
 assert.equal(source.additionalRightsHolders,undefined);
 assert.equal(source.workLicense,"Public domain in the USA");
 assert.equal(source.rightsJurisdiction,"United States");
 assert.equal(source.additionalRightsEvidence.article,41);
 assert.equal(source.additionalRightsEvidence.publicDomainFrom,"1986-01-01");
 assert.equal(assertApprovedTestValidationSource(source),true);
 assert.throws(()=>assertApprovedTestValidationSource({...source,author:"Other author"}),{code:"SOURCE_NOT_ALLOWLISTED"});
 assert.throws(()=>assertApprovedTestValidationSource({...source,authorDeathYear:1916}),{code:"SOURCE_NOT_ALLOWLISTED"});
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

test("Romanian Gutenberg translation has a separately expired Article 41 right and no assumed translator grant",async()=>{
 const registry=JSON.parse(await readFile(new URL("../data/external-corpus/authorized-literature-sources-v1.json",import.meta.url),"utf8"));
 const source=registry.sources.find(item=>item.sourceId==="project-gutenberg-ro-tara-mea-65565");
 assert.ok(source);
 assert.equal(source.authorDeathYear,1938);
 assert.equal(source.translator,"Nicolae Iorga");
 assert.deepEqual(source.additionalRightsHolders,[{name:"Nicolae Iorga",role:"translator",deathYear:1940}]);
 assert.equal(source.translatorGrantStatement,undefined);
 assert.equal(source.additionalRightsEvidence.article,41);
 assert.equal(source.additionalRightsEvidence.publicDomainFrom,"2011-01-01");
 assert.equal(assertApprovedTestValidationSource(source),true);
 assert.throws(()=>assertApprovedTestValidationSource({
  ...source,additionalRightsHolders:[{name:"Nicolae Iorga",role:"translator",deathYear:1941}]
 }),{code:"SOURCE_NOT_ALLOWLISTED"});
});

test("Persian Gutenberg training authorization pins the exact translator and public-domain grant",async()=>{
 const registry=JSON.parse(await readFile(new URL("../data/external-corpus/authorized-literature-sources-v1.json",import.meta.url),"utf8"));
 const source=registry.sources.find(item=>item.sourceId==="project-gutenberg-fa-five-selected-short-stories-46740");
 assert.ok(source);
 assert.equal(source.translator,"Siaavash M. Malekei");
 assert.equal(source.translatorGrantStatement,"Granted to the public domain by the translator, Siaavash M. Malekei.");
 assert.equal(assertApprovedTestValidationSource(source),true);
 assert.throws(()=>assertApprovedTestValidationSource({...source,translator:"Different translator"}),{code:"SOURCE_NOT_ALLOWLISTED"});
 assert.throws(()=>assertApprovedTestValidationSource({...source,translatorGrantStatement:"Different grant"}),{code:"SOURCE_NOT_ALLOWLISTED"});
});

test("the closed training registry contains only the exact owner-authorized sources", async () => {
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
  assert.equal(registry.sources.length, RUNTIME30_AUTHORIZED_SOURCE_COUNT);
  assert.equal(new Set(registry.sources.map(item => item.sourceId)).size, registry.sources.length);
  const types = registry.sources.reduce((map,item) => (map[item.sourceType]=(map[item.sourceType]??0)+1,map), {});
  assert.equal(types["cc0-repository-file"], 107);
  assert.equal(types["project-gutenberg"], 53);
  assert.equal(types["commons-public-domain-scan"], 5);
  assert.equal(types["common-voice-sentence-collector"], 31);
  assert.equal(types["macocu-parallel-sentence-tsv"], 3);
  assert.equal(types["soranoha-public-domain-plaintext"], 21);
   assert.equal(registry.sources.filter(item => item.languageBase === "ja").length, 27);
   for (const source of registry.sources.filter(item => item.sourceType === "soranoha-public-domain-plaintext")) {
     assert.equal(assertApprovedTestValidationSource(source), true, source.sourceId);
   }
  assert.equal(registry.sources.filter(item => item.languageBase === "zh").length, 12);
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

  assert.equal(registry.sources.filter(item => item.languageBase === "id").length, 6);
  assert.equal(registry.sources.filter(item => item.languageBase === "ru").length, 6);
  assert.equal(registry.sources.filter(item => item.languageBase === "pl").length, 9);
  const historicIndonesianPoetryScan = registry.sources.find(item => item.sourceId === "commons-id-sair-rempah-rempah-1918");
  assert.ok(historicIndonesianPoetryScan);
  assert.equal(assertApprovedTestValidationSource(historicIndonesianPoetryScan), true);
  assert.equal(historicIndonesianPoetryScan.publicDomainProofBasis, "commons-pd-mark-origin-country-life-70-plus-indonesia-article-58");
  assert.match(historicIndonesianPoetryScan.sourceVariety, /Historical Low Malay/iu);
  const manoesiaScan = registry.sources.find(item => item.sourceId === "commons-id-manoesia-1930");
  assert.ok(manoesiaScan);
  assert.equal(assertApprovedTestValidationSource(manoesiaScan), true);
  assert.equal(manoesiaScan.authorDeathYear, 1945);
  assert.equal(manoesiaScan.publicDomainFrom, "2016-01-01");
  assert.equal(manoesiaScan.expectedPageCount, 70);
  const addedIndonesianScan = registry.sources.find(item => item.sourceId === "commons-id-azab-dan-sengsara-1936");
  assert.ok(addedIndonesianScan);
  assert.equal(assertApprovedTestValidationSource(addedIndonesianScan), true);
  assert.equal(addedIndonesianScan.workLicense, "Public domain in Indonesia");
  assert.equal(addedIndonesianScan.expectedFileSha1, "ec856c82176d4ee2e51b4c761e67fa5fc8f942cb");
  assert.equal(addedIndonesianScan.expectedFileBytes, 31276632);
  assert.throws(() => assertApprovedTestValidationSource({...addedIndonesianScan, expectedFileSha1:"0".repeat(40)}), {code:"SOURCE_NOT_ALLOWLISTED"});
  assert.equal(registry.sources.some(item => item.sourceId === "librivox-indonesia-metadata-train-id"), false);
});

test("the owner source guard rejects CC-BY, unverified and out-of-list sources", async () => {
  const registry = JSON.parse(await readFile(new URL("../data/external-corpus/authorized-literature-sources-v1.json", import.meta.url), "utf8"));
  const cc0 = registry.sources.find(item => item.sourceType === "cc0-repository-file");
  assert.throws(() => assertApprovedTestValidationSource({...cc0,collectionLicense:"CC-BY-SA"}), {code:"SOURCE_LICENSE_DENIED"});
  assert.throws(() => assertApprovedTestValidationSource({...cc0,sourceCommit:"main"}), {code:"SOURCE_NOT_ALLOWLISTED"});
  assert.throws(() => assertApprovedTestValidationSource({...cc0,rightsJurisdiction:undefined}), {code:"SOURCE_NOT_ALLOWLISTED"});
  for (const source of registry.sources.filter(item=>item.sourceType==="cc0-repository-file"&&item.sourceRepo==="tideswellgroup/multilingual-classics-markdown")) {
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


test("the five Turkish MCM literary stories have independent pinned publication records and exact allowlist identities",async()=>{
 const registry=JSON.parse(await readFile(new URL("../data/external-corpus/authorized-literature-sources-v1.json",import.meta.url),"utf8"));
 const stories=registry.sources.filter(source=>source.sourceId.startsWith("mcm-tr-story-"));
 assert.deepEqual(stories.map(source=>source.segmentTitle).sort(),[
  "Başını Vermeyen Şehit","Diyet","Falaka","Kaşağı","Pembe İncili Kaftan"
 ].sort());
 assert.equal(stories.length,5);
 for(const source of stories){
  assert.equal(source.languageBase,"tr");
  assert.equal(source.locale,"tr");
  assert.equal(source.repositoryBookTitle,"Seçme Hikâyeler");
  assert.equal(source.author,"Ömer Seyfettin");
  assert.equal(source.authorDeathYear,1920);
  assert.ok(source.firstPublicationDate < "1920-01-01");
  assert.match(source.publicationProofUrl,/^https:\/\//u);
  assert.equal(assertApprovedTestValidationSource(source),true,source.sourceId);
 }
 const retired=registry.sources.find(source=>source.sourceId==="mcm-tr-se-me-hik-yeler");
 assert.equal(retired,undefined);
 const source=stories[0];
 assert.throws(()=>assertApprovedTestValidationSource({...source,firstPublicationDate:"1925-01-01"}),{code:"SOURCE_NOT_ALLOWLISTED"});
 assert.throws(()=>assertApprovedTestValidationSource({...source,publicationProofUrl:"https://example.invalid/proof"}),{code:"SOURCE_NOT_ALLOWLISTED"});
 assert.throws(()=>assertApprovedTestValidationSource({...source,segmentTitle:"a different story"}),{code:"SOURCE_NOT_ALLOWLISTED"});
});

test("Hebrew Project Gutenberg compiler role is explicit and not relabeled as an author",async()=>{
 const registry=JSON.parse(await readFile(new URL("../data/external-corpus/authorized-literature-sources-v1.json",import.meta.url),"utf8"));
 const source=registry.sources.find(item=>item.sourceId==="project-gutenberg-he-bet-nekhot-ha-alakhot-43740");
 assert.ok(source);
 assert.equal(source.creatorMetadataField,"Compiler");
 assert.equal(source.creatorDeathYear,1905);
 assert.equal(source.authorDeathYear,undefined);
 assert.equal(assertApprovedTestValidationSource(source),true);
 assert.throws(()=>assertApprovedTestValidationSource({...source,creatorMetadataField:"Author"}),{code:"SOURCE_NOT_ALLOWLISTED"});
 assert.throws(()=>assertApprovedTestValidationSource({...source,creatorMetadataField:"Translator"}),{code:"SOURCE_NOT_ALLOWLISTED"});
});
