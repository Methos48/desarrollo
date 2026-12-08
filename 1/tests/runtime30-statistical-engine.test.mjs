import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { addCharacterNgramRecord, createCharacterNgramAccumulator, finalizeCharacterNgramModel } from "../scripts/train-character-ngram-profiles.mjs";
import { Runtime30CharacterNgramStatisticalEngine } from "../dist/runtime30-statistical-engine.js";

function makeProfile(){
 const acc=createCharacterNgramAccumulator();
 for(const [languageBase,sourceLanguageCode,text] of [
  ["en","eng","the quiet garden glows beside the old stone wall"],
  ["en","eng","the small lantern rests beside the garden gate"],
  ["es","spa","la casa tranquila brilla junto al muro de piedra"],
  ["es","spa","una pequeña lámpara descansa junto a la puerta"],
 ]) addCharacterNgramRecord(acc,{languageBase,sourceLanguageCode,text,source:"project-owned-fixture",license:"project-owned"});
 const profile=finalizeCharacterNgramModel(acc,{alpha:0.1,manifestSha256:"a".repeat(64)});
 const profileJson=JSON.stringify(profile,null,2)+"\n";
 return {profileJson,profileSha256:createHash("sha256").update(profileJson).digest("hex")};
}

test("builds and queries Unicode character profiles for all 30 base-language tags", async () => {
 const { LANGUAGE_CATALOG } = await import("../dist/language-catalog.js");
 const samples = {
  en:["the quiet garden","eng"],zh:["汉字中文语言","zho"],es:["ñandú canción","spa"],fr:["éèçœ","fra"],de:["äöüß","deu"],
  ru:["Жизнь язык","rus"],ja:["日本語かな漢字","jpn"],pt:["ação coração","por"],it:["perché città","ita"],ar:["العربية لغة","ara"],
  ko:["한국어 문자","kor"],nl:["ijsselmeerë","nld"],hi:["हिन्दी भाषा","hin"],bn:["বাংলা ভাষা","ben"],ur:["اردو زبان","urd"],
  tr:["İğdır ş ç","tur"],pl:["Łódź żółć","pol"],sv:["åäö","swe"],fa:["فارسی زبان","fas"],id:["bahasa indonesia","ind"],
  vi:["tiếng việt đ","vie"],el:["ελληνικά γλώσσα","ell"],he:["עברית שפה","heb"],uk:["українська мова","ukr"],
  ro:["șțăîâ","ron"],cs:["příliš žluťoučký","ces"],th:["ภาษาไทย","tha"],da:["rødgrød æøå","dan"],no:["norsk språk æøå","nor"],ta:["தமிழ் மொழி","tam"],
 };
 assert.deepEqual(Object.keys(samples).sort(),LANGUAGE_CATALOG.map(item=>item.tag).sort());
 const accumulator=createCharacterNgramAccumulator();
 for(const language of LANGUAGE_CATALOG){
  const text=samples[language.tag][0];
  for(let repetition=0;repetition<2;repetition++){
   addCharacterNgramRecord(accumulator,{
    languageBase:language.tag,sourceLanguageCode:samples[language.tag][1],
    text:text+" "+(repetition===0?"story":"narrative"),
    source:"project-owned-unicode-fixture",license:"project-owned",
   });
  }
 }
 const profile=finalizeCharacterNgramModel(accumulator,{alpha:0.1,manifestSha256:"b".repeat(64)});
 const profileJson=JSON.stringify(profile,null,2)+"\n";
 const profileSha256=createHash("sha256").update(profileJson).digest("hex");
 const engine=new Runtime30CharacterNgramStatisticalEngine({profileJson,profileSha256});
 for(const language of LANGUAGE_CATALOG){
  const result=await engine.analyze({
   text:samples[language.tag][0],languageTag:language.tag,requestedLayers:["orthography"],
  });
  assert.equal(result.evidence.length,1,"missing statistical evidence for "+language.tag);
  assert.equal(result.evidence[0].languageTag,language.tag);
  assert.equal(result.evidence[0].sourceKind,"authorized-statistical-profile");
 }
});

test("adapts the verified statistical profile to the common engine contract",async()=>{
 const {profileJson,profileSha256}=makeProfile();
 const engine=new Runtime30CharacterNgramStatisticalEngine({profileJson,profileSha256});
 const result=await engine.analyze({text:"the quiet garden glows beside the old stone wall",languageTag:"en",requestedLayers:["orthography"]});
 assert.equal(result.engine,"statistical");
 assert.equal(result.evidence[0]?.layer,"orthography");
 assert.equal(result.evidence[0]?.status,"candidate");
 assert.equal(result.evidence[0]?.sourceKind,"authorized-statistical-profile");
 assert.equal(result.evidence[0]?.payload.languageAssignmentProduced,false);
 assert.deepEqual(result.evidence[0]?.payload.requestedLanguage,{requestedTag:"en",baseLanguage:"en",profileTag:"en",resolution:"exact-base-language-profile",localeSpecificProfileUsed:false,rank:1,logLikelihoodScore:result.evidence[0]?.payload.candidates[0]?.logLikelihoodScore,includedInCandidateSet:true});
 assert.match(result.evidence[0]?.scoreMeaning??"",/not a probability/);
});

test("uses adjacent same-locale document context for fragment orthographic scoring without returning raw context",async()=>{
 const {profileJson,profileSha256}=makeProfile();
 const engine=new Runtime30CharacterNgramStatisticalEngine({profileJson,profileSha256});
 const before="A quiet garden stood behind ";
 const target="the old stone wall";
 const after=" beside the house.";
 const result=await engine.analyze({
  text:target,contextBefore:before,contextAfter:after,
  languageTag:"en",requestedLayers:["orthography"]
 });
 const context=result.evidence[0]?.payload.contextualScoring;
 assert.deepEqual(context,{
  used:true,
  contextBeforeLengthUtf16:before.length,
  targetLengthUtf16:target.length,
  contextAfterLengthUtf16:after.length,
  totalScoredLengthUtf16:before.length+target.length+after.length,
  policy:"both adjacent contexts contribute to orthographic likelihood; no raw context is returned",
 });
 assert.equal(JSON.stringify(result).includes(before),false);
 assert.equal(JSON.stringify(result).includes(after),false);
});

test("does not perform orthographic scoring when the layer was not requested",async()=>{
 const {profileJson,profileSha256}=makeProfile();
 const engine=new Runtime30CharacterNgramStatisticalEngine({profileJson,profileSha256});
 const result=await engine.analyze({text:"the key",languageTag:"en",requestedLayers:["semantics"]});
 assert.equal(result.evidence.length,0);
 assert.match(result.diagnostics[0]??"",/was not requested/);
});

test("rejects a checkpoint/profile digest mismatch at construction",()=>{
 const {profileJson}=makeProfile();
 assert.throws(()=>new Runtime30CharacterNgramStatisticalEngine({profileJson,profileSha256:"f".repeat(64)}),/Statistical profile rejected/);
});

test("resolves a regional request to its base-language evidence without assigning a locale",async()=>{
 const {profileJson,profileSha256}=makeProfile();
 const engine=new Runtime30CharacterNgramStatisticalEngine({profileJson,profileSha256});
 const result=await engine.analyze({text:"the quiet garden glows beside the old stone wall",languageTag:"en-GB",requestedLayers:["orthography"]});
 const requested=result.evidence[0]?.payload.requestedLanguage;
 assert.equal(requested.requestedTag,"en-GB");
 assert.equal(requested.baseLanguage,"en");
 assert.equal(requested.profileTag,"en");
 assert.equal(requested.resolution,"base-language-fallback");
 assert.equal(requested.localeSpecificProfileUsed,false);
 assert.equal(requested.includedInCandidateSet,true);
 assert.equal(typeof requested.rank,"number");
 assert.equal(result.evidence[0]?.payload.languageAssignmentProduced,false);
});

test("assigns a distinct evidence identifier to repeated analyses with identical text",async()=>{
 const {profileJson,profileSha256}=makeProfile();
 const engine=new Runtime30CharacterNgramStatisticalEngine({profileJson,profileSha256});
 const input={text:"the quiet garden glows beside the old stone wall",languageTag:"en",requestedLayers:["orthography"]};
 const first=await engine.analyze(input);
 const second=await engine.analyze(input);
 assert.notEqual(first.evidence[0]?.evidenceId,second.evidence[0]?.evidenceId);
});


test("abstains for unsupported and non-canonical language tags instead of silently scoring",async()=>{
 const {profileJson,profileSha256}=makeProfile();
 const engine=new Runtime30CharacterNgramStatisticalEngine({profileJson,profileSha256});
 for(const languageTag of ["xx","EN-us","es-CO"]) {
  const result=await engine.analyze({text:"the quiet garden",languageTag,requestedLayers:["orthography"]});
  assert.equal(result.evidence.length,0);
  assert.match(result.diagnostics.join(" "),/not an exact catalogued RUNTIME-30 tag/);
 }
});

test("abstains when the requested language is absent from a partial statistical profile",async()=>{
 const accumulator=createCharacterNgramAccumulator();
 addCharacterNgramRecord(accumulator,{
  languageBase:"en",sourceLanguageCode:"eng",
  text:"the quiet garden glows beside the old stone wall",
  source:"project-owned-fixture",license:"project-owned",
 });
 const profile=finalizeCharacterNgramModel(accumulator,{alpha:0.1,manifestSha256:"c".repeat(64)});
 const profileJson=JSON.stringify(profile,null,2)+"\n";
 const profileSha256=createHash("sha256").update(profileJson).digest("hex");
 const engine=new Runtime30CharacterNgramStatisticalEngine({profileJson,profileSha256});
 const result=await engine.analyze({
  text:"la casa tranquila brilla junto al muro de piedra",
  languageTag:"es",requestedLayers:["orthography"],
 });
 assert.equal(result.evidence.length,1);
 assert.equal(result.evidence[0]?.status,"abstained");
 assert.equal(result.evidence[0]?.score,undefined);
 assert.equal(result.evidence[0]?.payload.requestedLanguage.includedInCandidateSet,false);
 assert.equal(result.evidence[0]?.payload.requestedLanguage.rank,null);
 assert.match(result.evidence[0]?.abstentionReason??"",/absent from the verified statistical profile/);
});

test("declares base-language fallback for every catalogued regional variant without inventing locale profiles",async()=>{
 const {LANGUAGE_CATALOG,resolveLanguageTag}=await import("../dist/language-catalog.js");
 const {profileJson,profileSha256}=makeProfile();
 const engine=new Runtime30CharacterNgramStatisticalEngine({profileJson,profileSha256});
 const variants=LANGUAGE_CATALOG.flatMap(language=>language.variants.map(tag=>({tag,base:language.tag})));
 assert.equal(variants.length,67);
 for(const variant of variants){
  const resolution=resolveLanguageTag(variant.tag);
  assert.equal(resolution.status,"catalogued",variant.tag);
  assert.equal(resolution.canonicalTag,variant.tag,variant.tag);
  assert.equal(resolution.baseLanguage,variant.base,variant.tag);
  const result=await engine.analyze({
   text:"the quiet garden glows beside the old stone wall",
   languageTag:variant.tag,
   requestedLayers:["orthography"],
  });
  assert.equal(result.evidence.length,1,variant.tag);
  const requested=result.evidence[0]?.payload.requestedLanguage;
  assert.equal(requested.requestedTag,variant.tag,variant.tag);
  assert.equal(requested.baseLanguage,variant.base,variant.tag);
  assert.equal(requested.profileTag,variant.base,variant.tag);
  assert.equal(requested.resolution,"base-language-fallback",variant.tag);
  assert.equal(requested.localeSpecificProfileUsed,false,variant.tag);
  assert.equal(result.evidence[0]?.payload.languageAssignmentProduced,false,variant.tag);
 }
});
