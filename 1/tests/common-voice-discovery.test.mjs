import test from "node:test";
import assert from "node:assert/strict";

test("Common Voice v27 discovery source is explicitly metadata-only and CC0-gated", async()=>{
  const source=await import("../scripts/discover-common-voice-cc0-candidates.mjs");
  assert.equal(typeof source.discoverCommonVoiceCandidates,"function");
  assert.equal(typeof source.verifySummary,"function");
  assert.equal(typeof source.verifyCroissant,"function");
});

test("the discovery implementation derives all 30 target language bases from the canonical catalog", async()=>{
  const {LANGUAGE_CATALOG}=await import("../dist/index.js");
  const {RUNTIME30_COMMON_VOICE_TARGETS}=await import("../scripts/discover-common-voice-cc0-candidates.mjs");
  assert.deepEqual(
    RUNTIME30_COMMON_VOICE_TARGETS.map(item=>item.language),
    LANGUAGE_CATALOG.map(item=>item.tag)
  );
  assert.equal(RUNTIME30_COMMON_VOICE_TARGETS.length,30);
  assert.match((await import("node:fs/promises")).readFile
    ? await (await import("node:fs/promises")).readFile(new URL("../scripts/discover-common-voice-cc0-candidates.mjs",import.meta.url),"utf8")
    : "",
    /CC0-1\.0/u
  );
  const {readFile}=await import("node:fs/promises");
  const content=await readFile(new URL("../scripts/discover-common-voice-cc0-candidates.mjs",import.meta.url),"utf8");
  assert.match(content,/registryType:"discovery-candidates-not-training-allowlist"/u);
  assert.match(content,/acquisitionStatus:"not-acquired"/u);
  assert.match(content,/trainingStatus:"not-trained"/u);
});

test("MDC metadata accepts canonical SPDX CC0 and rejects other rights or releases", async()=>{
  const {verifyCroissant,verifySummary}=await import("../scripts/discover-common-voice-cc0-candidates.mjs");
  const summary={
    id:"dataset-1",
    name:"Common Voice Scripted Speech 27.0 - English",
    locale:"en",
    licenseAbbreviation:"CC0-1.0",
    license:"Creative Commons Zero v1.0 Universal (CC0-1.0)",
    task:"ASR"
  };
  assert.equal(verifySummary(summary),true);
  assert.equal(verifySummary({...summary,licenseAbbreviation:"CC-BY-4.0"}),false);
  assert.equal(verifySummary({...summary,name:"Common Voice Scripted Speech 26.0 - English"}),false);
  const detail={...summary};
  const croissant={
    "@type":"sc:Dataset",
    name:"Common Voice Scripted Speech 27.0 - English",
    inLanguage:"en",
    license:"https://spdx.org/licenses/CC0-1.0.html",
    version:"1.0",
    encodingFormat:["audio/mpeg"]
  };
  assert.equal(verifyCroissant(croissant,detail),true);
  assert.equal(verifyCroissant({...croissant,license:"https://creativecommons.org/licenses/by/4.0/"},detail),false);
  assert.equal(verifyCroissant({...croissant,name:"Common Voice Scripted Speech 26.0 - English"},detail),false);
});


test("discovery target set covers all 97 exact RUNTIME-30 locale tags",async()=>{
 const {RUNTIME30_COMMON_VOICE_TARGETS}=await import("../scripts/discover-common-voice-cc0-candidates.mjs");
 const exactTags=RUNTIME30_COMMON_VOICE_TARGETS.flatMap(item=>item.locales);
 assert.equal(RUNTIME30_COMMON_VOICE_TARGETS.length,30);
 assert.equal(new Set(exactTags).size,97);
 assert.equal(exactTags.length,97);
 const {LANGUAGE_CATALOG}=await import("../dist/index.js");
 assert.deepEqual(RUNTIME30_COMMON_VOICE_TARGETS.map(item=>({language:item.language,locales:[...item.locales]})),
  LANGUAGE_CATALOG.map(item=>({language:item.tag,locales:[item.tag,...item.variants]})));
 for(const tag of ["en-US","pt-BR","zh-Hant-TW","nb-NO","ta-SG"])assert.ok(exactTags.includes(tag),tag);
});
