import test from "node:test";
import assert from "node:assert/strict";

test("Common Voice spontaneous v5 discovery is metadata-only and CC0-gated",async()=>{
 const source=await import("../scripts/discover-common-voice-spontaneous-cc0-candidates.mjs");
 assert.equal(typeof source.discoverCommonVoiceSpontaneousCandidates,"function");
 assert.equal(typeof source.verifySummary,"function");
 assert.equal(typeof source.verifyCroissant,"function");
 const summary={id:"spontaneous-1",name:"Common Voice Spontaneous Speech 5.0 - English",locale:"en",licenseAbbreviation:"CC0-1.0",license:"Creative Commons Zero v1.0 Universal (CC0-1.0)",task:"ASR"};
 assert.equal(source.verifySummary(summary),true);
 assert.equal(source.verifySummary({...summary,licenseAbbreviation:"CC-BY-4.0"}),false);
 const detail={...summary};
 const metadata={"@type":"sc:Dataset",name:summary.name,inLanguage:"en",license:"https://spdx.org/licenses/CC0-1.0.html",version:"1.0",encodingFormat:["audio/mpeg"]};
 assert.equal(source.verifyCroissant(metadata,detail),true);
 assert.equal(source.verifyCroissant({...metadata,license:"https://creativecommons.org/licenses/by/4.0/"},detail),false);
});


test("discovery target set covers all 97 exact RUNTIME-30 locale tags",async()=>{
 const {RUNTIME30_COMMON_VOICE_TARGETS}=await import("../scripts/discover-common-voice-spontaneous-cc0-candidates.mjs");
 const exactTags=RUNTIME30_COMMON_VOICE_TARGETS.flatMap(item=>item.locales);
 assert.equal(RUNTIME30_COMMON_VOICE_TARGETS.length,30);
 assert.equal(new Set(exactTags).size,97);
 assert.equal(exactTags.length,97);
 const {LANGUAGE_CATALOG}=await import("../dist/index.js");
 assert.deepEqual(RUNTIME30_COMMON_VOICE_TARGETS.map(item=>({language:item.language,locales:[...item.locales]})),
  LANGUAGE_CATALOG.map(item=>({language:item.tag,locales:[item.tag,...item.variants]})));
 for(const tag of ["en-US","pt-BR","zh-Hant-TW","nb-NO","ta-SG"])assert.ok(exactTags.includes(tag),tag);
});
