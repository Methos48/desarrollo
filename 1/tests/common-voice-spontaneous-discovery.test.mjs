import test from "node:test";
import assert from "node:assert/strict";

test("Common Voice spontaneous v6 discovery is metadata-only and CC0-gated",async()=>{
 const source=await import("../scripts/discover-common-voice-spontaneous-cc0-candidates.mjs");
 assert.equal(typeof source.discoverCommonVoiceSpontaneousCandidates,"function");
 assert.equal(typeof source.verifySummary,"function");
 assert.equal(typeof source.verifyCroissant,"function");
 const summary={id:"0123456789abcdefghijklmno",name:"Common Voice Spontaneous Speech 6.0 - English",locale:"en",licenseAbbreviation:"CC0-1.0",license:"Creative Commons Zero v1.0 Universal (CC0-1.0)",task:"ASR"};
 assert.equal(source.verifySummary(summary),true);
 assert.equal(source.verifySummary({...summary,licenseAbbreviation:"CC-BY-4.0"}),false);
 const detail={...summary};
 const metadata={"@type":"sc:Dataset","@id":"https://mozilladatacollective.com/datasets/"+summary.id,name:summary.name,inLanguage:"en",license:"https://spdx.org/licenses/CC0-1.0.html",version:"1.0","rai:mlTask":"ASR",encodingFormat:["audio/mpeg"]};
 assert.equal(source.verifyCroissant(metadata,detail),true);
 assert.equal(source.verifyCroissant({...metadata,license:"https://creativecommons.org/licenses/by/4.0/"},detail),false);
 const rightsPage="<html><h1>Common Voice Spontaneous Speech 6.0 - English</h1><p>"+summary.id+"</p><h2>Forbidden Usage</h2>"+
  "<p>It is forbidden to attempt to determine the identity of speakers in the Common Voice datasets.</p>"+
  "<p>It is forbidden to re-host or re-share this dataset.</p></html>";
 assert.equal(source.verifyCommonVoiceSpontaneousPrivacyPage(rightsPage,summary),true);
 assert.equal(source.verifyCommonVoiceSpontaneousPrivacyPage(rightsPage.replace("6.0","5.0"),summary),false);

});



test("audits exact-locale dataset metadata concurrently with a strict cap and deterministic order",async()=>{
  const {discoverCommonVoiceSpontaneousCandidates}=await import("../scripts/discover-common-voice-spontaneous-cc0-candidates.mjs");
  const localeSet=["en-US","en-GB","fr-CA"];
  const rows=localeSet.map((locale,index)=>({
    id:"0123456789abcdefghijklmn"+(index+1),
    name:"Common Voice Spontaneous Speech 6.0 - "+locale,
    locale,
    licenseAbbreviation:"CC0-1.0",
    license:"Creative Commons Zero v1.0 Universal (CC0-1.0)",
    task:"ASR",
    pricing:{isPaid:false,basePriceCents:0,totalPriceCents:0}
  }));
  let active=0,maxActive=0;
  const fetchImpl=async(input)=>{
    const url=new URL(String(input));
    if(url.pathname==="/api/datasets"){
      return new Response(JSON.stringify({items:rows,total:rows.length}),{status:200,headers:{"content-type":"application/json"}});
    }
    const parts=url.pathname.split("/").filter(Boolean);
    if(parts.length===2&&parts[0]==="datasets"){
      const row=rows.find(item=>item.id===parts[1]);
      if(!row)throw new Error("Unknown spontaneous dataset page.");
      const html=`<html><h1>Common Voice Spontaneous Speech 6.0</h1><p>${row.id}</p><h2>Forbidden Usage</h2><p>It is forbidden to attempt to determine the identity of speakers in the Common Voice datasets.</p><p>It is forbidden to re-host or re-share this dataset.</p></html>`;
      return new Response(html,{status:200,headers:{"content-type":"text/html"}});
    }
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
        "@type":"sc:Dataset","@id":"https://mozilladatacollective.com/datasets/"+row.id,name:row.name,inLanguage:row.locale,
        license:"https://spdx.org/licenses/CC0-1.0.html",version:"1.0","rai:mlTask":"ASR",
        encodingFormat:["audio/mpeg"]
      }),{status:200,headers:{"content-type":"application/json"}});
    }
    throw new Error("Unexpected URL: "+url.href);
  };
  const result=await discoverCommonVoiceSpontaneousCandidates({fetchImpl,maxConcurrentMetadataAudits:2});
  assert.ok(maxActive<=2,"metadata audit concurrency must stay within the configured limit");
  assert.ok(maxActive>1,"metadata audit should use the available bounded concurrency");
  assert.equal(result.metadataAuditConcurrency,2);
  assert.equal(result.auditedCandidateCount,rows.length);
  assert.deepEqual(result.candidates.map(item=>item.datasetId),rows.map(item=>item.id));
  assert.equal(result.acquisitionStatus,"not-acquired");
  assert.equal(result.trainingStatus,"not-trained");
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
