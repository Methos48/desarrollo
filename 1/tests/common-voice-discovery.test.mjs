import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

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
  const content=await readFile(new URL("../scripts/discover-common-voice-cc0-candidates.mjs",import.meta.url),"utf8");
  assert.match(content,/CC0-1\.0/u);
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



test("audits exact-locale dataset metadata concurrently with a strict cap and deterministic order",async()=>{
  const {discoverCommonVoiceCandidates}=await import("../scripts/discover-common-voice-cc0-candidates.mjs");
  const localeSet=["en-US","en-GB","fr-CA"];
  const rows=localeSet.map((locale,index)=>({
    id:"dataset-"+index,
    name:"Common Voice Scripted Speech 27.0 - "+locale,
    locale,
    licenseAbbreviation:"CC0-1.0",
    license:"Creative Commons Zero v1.0 Universal (CC0-1.0)",
    task:"ASR"
  }));
  let active=0,maxActive=0;
  const fetchImpl=async(input)=>{
    const url=new URL(String(input));
    if(url.pathname==="/api/datasets"){
      return new Response(JSON.stringify({items:rows,total:rows.length}),{status:200,headers:{"content-type":"application/json"}});
    }
    const parts=url.pathname.split("/").filter(Boolean);
    if(parts.length===3&&parts[0]==="api"&&parts[1]==="datasets"){
      active++; maxActive=Math.max(maxActive,active);
      await new Promise(resolve=>setTimeout(resolve,8));
      active--;
      const row=rows.find(item=>item.id===parts[2]);
      return new Response(JSON.stringify(row),{status:200,headers:{"content-type":"application/json"}});
    }
    if(parts.length===4&&parts[0]==="api"&&parts[1]==="datasets"&&parts[3]==="metadata"){
      active++; maxActive=Math.max(maxActive,active);
      await new Promise(resolve=>setTimeout(resolve,8));
      active--;
      const row=rows.find(item=>item.id===parts[2]);
      return new Response(JSON.stringify({
        "@type":"sc:Dataset",name:row.name,inLanguage:row.locale,
        license:"https://spdx.org/licenses/CC0-1.0.html",version:"1.0",
        encodingFormat:["audio/mpeg"]
      }),{status:200,headers:{"content-type":"application/json"}});
    }
    throw new Error("Unexpected URL: "+url.href);
  };
  const result=await discoverCommonVoiceCandidates({fetchImpl,maxConcurrentMetadataAudits:2});
  assert.ok(maxActive<=2,"metadata audit concurrency must stay within the configured limit");
  assert.ok(maxActive>1,"metadata audit should use the available bounded concurrency");
  assert.equal(result.metadataAuditConcurrency,2);
  assert.equal(result.auditedCandidateCount,rows.length);
  assert.deepEqual(result.candidates.map(item=>item.datasetId),rows.map(item=>item.id));
  assert.equal(result.acquisitionStatus,"not-acquired");
  assert.equal(result.trainingStatus,"not-trained");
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
