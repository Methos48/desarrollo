import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

test("Common Voice Spontaneous Speech v6 verifies short catalog names, CC0, exact dataset page and privacy gates",async()=>{
  const source=await import("../scripts/discover-common-voice-spontaneous-cc0-candidates.mjs");
  assert.equal(typeof source.discoverCommonVoiceSpontaneousCandidates,"function");
  assert.equal(typeof source.verifySummary,"function");
  assert.equal(typeof source.verifyDetail,"function");
  assert.equal(typeof source.classifyAccessPricing,"function");
  assert.equal(typeof source.verifyCroissant,"function");
  assert.equal(typeof source.verifyCommonVoiceSpontaneousPrivacyPage,"function");

  const summary={
    id:"0000000000000000000000001",
    name:"CV 5 English",
    shortDescription:"Common Voice English dataset version 6.0",
    slug:"mcv-en-v6.0",
    locale:"en",
    licenseAbbreviation:"CC0-1.0",
    license:"Creative Commons Zero v1.0 Universal (CC0-1.0)",
    task:"ASR"
  };
  assert.equal(source.verifySummary(summary),true);
  assert.equal(source.verifySummary({...summary,licenseAbbreviation:"CC-BY-4.0"}),false);
  assert.equal(source.verifySummary({...summary,isPaid:true}),true);
  assert.deepEqual(source.classifyAccessPricing({pricing:{isPaid:true,basePriceCents:900}}),
    {verified:true,status:"compensated",paymentRequired:true,priceAmountsCents:[900]});
  assert.deepEqual(source.classifyAccessPricing({pricing:{isPaid:false,totalPriceCents:100}}),
    {verified:false,status:"contradictory",paymentRequired:null,priceAmountsCents:[100]});
  assert.deepEqual(source.classifyAccessPricing({pricing:{isPaid:false,basePriceCents:0,totalPriceCents:0}}),
    {verified:true,status:"free",paymentRequired:false,priceAmountsCents:[0,0]});
  assert.equal(source.verifySummary({...summary,shortDescription:"Common Voice English dataset version 4.0",slug:"mcv-en-v4.0"}),false);
  const detail={...summary,format:"MP3",pricing:{isPaid:false,basePriceCents:0,totalPriceCents:0}};
  assert.equal(source.verifyDetail(detail,summary),true);
  assert.equal(source.verifyDetail({...detail,pricing:{isPaid:true,basePriceCents:500}},
    {...summary,pricing:{isPaid:false}}),false);
  const croissant={
    "@type":"sc:Dataset",
    "@id":"https://mozilladatacollective.com/datasets/"+summary.id,
    name:summary.name,
    inLanguage:"en",
    license:"https://spdx.org/licenses/CC0-1.0.html",
    version:"6.0",
    "rai:mlTask":"ASR",
    encodingFormat:["audio/mpeg"]
  };
  assert.equal(source.verifyCroissant(croissant,detail),true);
  assert.equal(source.verifyCroissant({...croissant,version:""},detail),false);
  assert.equal(source.verifyCroissant({...croissant,"@id":"https://mozilladatacollective.com/datasets/other"},detail),false);

  const page="<html><h1>Common Voice Spontaneous Speech 6.0 - English</h1>"+
    "<p>Dataset ID: "+summary.id+"</p><h2>Forbidden Usage</h2>"+
    "<p>It is forbidden to attempt to determine the identity of speakers in the Common Voice datasets.</p>"+
    "<p>It is forbidden to re-host or re-share this dataset.</p></html>";
  assert.equal(source.verifyCommonVoiceSpontaneousPrivacyPage(page,summary),true);
  assert.equal(source.verifyCommonVoiceSpontaneousPrivacyPage(page.replace("Spontaneous Speech 6.0","Scripted Speech 6.0"),summary),false);
  assert.equal(source.verifyCommonVoiceSpontaneousPrivacyPage(page.replace("re-host or re-share","share"),summary),false);
  assert.equal(source.verifyCommonVoiceSpontaneousPrivacyPage("<html><script>"+page+"</script></html>",summary),false);

  const rows=[summary,{...summary,id:"0000000000000000000000002",name:"CV 5 French",shortDescription:"Common Voice French dataset version 6.0",slug:"mcv-fr-v6.0",locale:"fr"}];
  const fetchImpl=async(input)=>{
    const url=new URL(String(input));
    if(url.pathname==="/api/datasets"){
      assert.equal(url.searchParams.get("task"),"ASR");
      assert.equal(url.searchParams.get("license"),"CC0-1.0");
      assert.equal(url.searchParams.has("pricing"),false);
      return new Response(JSON.stringify({items:rows,total:rows.length}),{status:200,headers:{"content-type":"application/json"}});
    }
    const parts=url.pathname.split("/").filter(Boolean);
    if(parts.length===2&&parts[0]==="datasets"){
      const row=rows.find(item=>item.id===parts[1]);
      if(!row)throw new Error("Unknown official spontaneous dataset page.");
      return new Response("<html><h1>Common Voice Spontaneous Speech 6.0 - "+row.locale+"</h1>"+
        "<p>Dataset ID: "+row.id+"</p><h2>Forbidden Usage</h2>"+
        "<p>It is forbidden to attempt to determine the identity of speakers in the Common Voice datasets.</p>"+
        "<p>It is forbidden to re-host or re-share this dataset.</p></html>",{status:200,headers:{"content-type":"text/html"}});
    }
    if(parts.length===3&&parts[0]==="api"&&parts[1]==="datasets"){
      const row=rows.find(item=>item.id===parts[2]);
      if(!row)throw new Error("Unknown spontaneous dataset details URL.");
      const pricing=row.locale==="en" ? {isPaid:true,basePriceCents:900,totalPriceCents:900} :
        {isPaid:false,basePriceCents:0,totalPriceCents:0};
      return new Response(JSON.stringify({...row,format:"MP3",pricing}),{status:200,headers:{"content-type":"application/json"}});
    }
    if(parts.length===4&&parts[0]==="api"&&parts[1]==="datasets"&&parts[3]==="metadata"){
      const row=rows.find(item=>item.id===parts[2]);
      if(!row)throw new Error("Unknown spontaneous Croissant URL.");
      return new Response(JSON.stringify({
        "@type":"sc:Dataset",
        "@id":"https://mozilladatacollective.com/datasets/"+row.id,
        name:row.name,inLanguage:row.locale,
        license:"https://spdx.org/licenses/CC0-1.0.html",
        version:"6.0","rai:mlTask":"ASR",encodingFormat:["audio/mpeg"]
      }),{status:200,headers:{"content-type":"application/json"}});
    }
    throw new Error("Unexpected URL: "+url.href);
  };
  const report=await source.discoverCommonVoiceSpontaneousCandidates({fetchImpl,maxConcurrentMetadataAudits:2});
  assert.equal(report.candidates.length,2);
  assert.equal(report.privacyRejectedCount,0);
  assert.equal(report.freeAccessCandidateCount,1);
  assert.equal(report.paymentRequiredCandidateCount,1);
  assert.equal(report.trainingAuthorizedCandidateCount,0);
  assert.equal(report.candidates.find(item=>item.locale==="en").paymentRequired,true);
  assert.ok(report.candidates.every(item=>item.trainingAuthorized===false));
  assert.equal(report.downloadPerformed,false);
  assert.equal(report.termsAccepted,false);
  assert.equal(report.acquisitionStatus,"not-acquired");
  assert.equal(report.trainingStatus,"not-trained");
  assert.ok(report.candidates.every(item=>
    item.privacyRestrictionVerified===true &&
    item.rehostingProhibited===true &&
    item.termsAcceptedByThisDiscovery===false &&
    item.downloadPerformed===false &&
    item.datasetVersion==="6.0" &&
    item.privacyEvidenceUrl.includes(item.datasetId) &&
    item.requiredReviewBeforeTraining.some(step=>step.includes("overlap"))
  ));
});

test("Common Voice scripted discovery source (multiple releases) is explicitly metadata-only and CC0-gated", async()=>{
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

test("MDC metadata accepts canonical SPDX CC0 and discovers multiple scripted releases", async()=>{
  const {classifyAccessPricing,verifyCroissant,verifyDetail,verifySummary}=await import("../scripts/discover-common-voice-cc0-candidates.mjs");
  const summary={
    id:"dataset-1",
    name:"CV 27 English",
    shortDescription:"Common Voice English dataset version 27.0",
    slug:"mcv-en-v27.0",
    locale:"en",
    licenseAbbreviation:"CC0-1.0",
    license:"Creative Commons Zero v1.0 Universal (CC0-1.0)",
    task:"ASR"
  };
  const croissant={
    "@type":"sc:Dataset",
    "@id":"https://mozilladatacollective.com/datasets/dataset-1",
    name:"CV 27 English",
    inLanguage:"en",
    license:"https://spdx.org/licenses/CC0-1.0.html",
    version:"1.0",
    "rai:mlTask":"ASR",
    encodingFormat:["audio/mpeg"]
  };
  assert.equal(verifySummary(summary),true);
  assert.equal(verifySummary({...summary,licenseAbbreviation:"CC-BY-4.0"}),false);
  assert.equal(verifySummary({...summary,isPaid:true}),true);
  assert.deepEqual(classifyAccessPricing({pricing:{isPaid:true,basePriceCents:250}}),
    {verified:true,status:"compensated",paymentRequired:true,priceAmountsCents:[250]});
  assert.deepEqual(classifyAccessPricing({pricing:{isPaid:false,basePriceCents:250}}),
    {verified:false,status:"contradictory",paymentRequired:null,priceAmountsCents:[250]});
  const detail={...summary,pricing:{isPaid:false,basePriceCents:0,totalPriceCents:0}};
  assert.equal(verifyDetail(detail,summary),true);
  assert.equal(verifyCroissant(croissant,detail),true);
  assert.equal(verifyCroissant({...croissant,license:"https://creativecommons.org/licenses/by/4.0/"},detail),false);
  assert.equal(verifyCroissant({...croissant,version:""},detail),false);
  assert.equal(verifyCroissant({...croissant,name:"CV 26 English"},detail),false);
  assert.equal(verifyCroissant({...croissant,"@id":"https://mozilladatacollective.com/datasets/other"},detail),false);

  const olderSummary={
    ...summary,name:"CV 26 English",
    shortDescription:"Common Voice English dataset version 26.0",
    slug:"mcv-en-v26.0"
  };
  assert.equal(verifySummary(olderSummary),true);
  const olderDetail={...olderSummary,pricing:{isPaid:false,basePriceCents:0,totalPriceCents:0}};
  assert.equal(verifyCroissant({...croissant,name:olderSummary.name,version:"1.0"},olderDetail),true);

  const newestSummary={
    ...summary,name:"Common Voice Scripted Speech 28.0 - English",
    shortDescription:"Common Voice Scripted Speech 28.0",
    slug:"mcv-en-v28.0"
  };
  assert.equal(verifySummary(newestSummary),true);
  const newestDetail={...newestSummary,pricing:{isPaid:false,basePriceCents:0,totalPriceCents:0}};
  assert.equal(verifyCroissant({...croissant,name:newestSummary.name,version:"1.0"},newestDetail),true);
});


test("Common Voice scripted public page requires exact identity and both Forbidden Usage restrictions",async()=>{
  const {verifyCommonVoicePrivacyPage}=await import("../scripts/discover-common-voice-cc0-candidates.mjs");
  const summary={id:"0000000000000000000000001",name:"CV 27 English"};
  const valid="<html><h1>Common Voice Scripted Speech 27.0 - English</h1><p>Dataset ID: "+summary.id+"</p><h2>Forbidden Usage</h2>"+
    "<p>It is forbidden to attempt to determine the identity of speakers in the Common Voice datasets.</p>"+
    "<p>It is forbidden to re-host or re-share this dataset.</p></html>";
  assert.equal(verifyCommonVoicePrivacyPage(valid,summary),true);
  assert.equal(verifyCommonVoicePrivacyPage(valid.replace("Scripted Speech 27.0","Scripted Speech 26.0"),summary),false);
  assert.equal(verifyCommonVoicePrivacyPage(valid.replace("re-host or re-share","share"),summary),false);
  assert.equal(verifyCommonVoicePrivacyPage(valid.replace("identity of speakers","identity of people"),summary),false);
  assert.equal(verifyCommonVoicePrivacyPage(valid.replace(summary.id,"0000000000000000000000002"),summary),false);
  assert.equal(verifyCommonVoicePrivacyPage("<html><script>"+valid+"</script></html>",summary),false);
  const structured = "<html><script type=\"application/ld+json\">" + JSON.stringify({
    name:"Common Voice Scripted Speech 28.0 - English",
    identifier:summary.id,
    description:"Forbidden Usage. It is forbidden to attempt to determine the identity of speakers in the Common Voice datasets. It is forbidden to re-host or re-share this dataset."
  }) + "</script></html>";
  assert.equal(verifyCommonVoicePrivacyPage(structured,{...summary,name:"Common Voice Scripted Speech 28.0 - English",
    shortDescription:"Common Voice Scripted Speech 28.0",slug:"mcv-en-v28.0"}),true);
  assert.equal(verifyCommonVoicePrivacyPage(structured.replace("re-host or re-share","redistribute"),{...summary,
    name:"Common Voice Scripted Speech 28.0 - English",shortDescription:"Common Voice Scripted Speech 28.0",slug:"mcv-en-v28.0"}),false);
});

test("audits exact-locale dataset metadata concurrently with a strict cap and deterministic order",async()=>{
  const {discoverCommonVoiceCandidates}=await import("../scripts/discover-common-voice-cc0-candidates.mjs");
  const localeSet=["en-US","en-GB","fr-CA"];
  const rows=localeSet.map((locale,index)=>({
    id:String(index+1).padStart(25,"0"),
    name:"CV 27 "+locale,
    shortDescription:"Common Voice "+locale+" dataset version 27.0",
    slug:"mcv-"+locale.toLowerCase()+"-v27.0",
    locale,
    licenseAbbreviation:"CC0-1.0",
    license:"Creative Commons Zero v1.0 Universal (CC0-1.0)",
    task:"ASR"
  }));
  let active=0,maxActive=0;
  const fetchImpl=async(input)=>{
    const url=new URL(String(input));
    if(url.pathname==="/api/datasets"){
      assert.equal(url.searchParams.get("task"),"ASR");
      assert.equal(url.searchParams.get("license"),"CC0-1.0");
      assert.equal(url.searchParams.has("pricing"),false);
      return new Response(JSON.stringify({items:rows,total:rows.length}),{status:200,headers:{"content-type":"application/json"}});
    }
    const parts=url.pathname.split("/").filter(Boolean);
    if(parts.length===2&&parts[0]==="datasets"){
    const summary=rows.find(row=>row.id===parts[1]);
    if(!summary)throw new Error("Unknown public dataset page URL");
    return new Response("<html><h1>Common Voice Scripted Speech 27.0 - "+summary.locale+"</h1><p>Dataset ID:"+summary.id+"</p><h2>Forbidden Usage</h2>"+
      "<p>It is forbidden to attempt to determine the identity of speakers in the Common Voice datasets.</p>"+
      "<p>It is forbidden to re-host or re-share this dataset.</p></html>",{status:200,headers:{"content-type":"text/html"}});
   }
   if(parts.length===3&&parts[0]==="api"&&parts[1]==="datasets"){
      active++; maxActive=Math.max(maxActive,active);
      await new Promise(resolve=>setTimeout(resolve,8));
      active--;
      const row=rows.find(item=>item.id===parts[2]);
      const pricing=row.locale==="fr-CA" ? {isPaid:true,basePriceCents:1500,totalPriceCents:1500} :
        {isPaid:false,basePriceCents:0,totalPriceCents:0};
      return new Response(JSON.stringify({...row,pricing}),{status:200,headers:{"content-type":"application/json"}});
    }
    if(parts.length===4&&parts[0]==="api"&&parts[1]==="datasets"&&parts[3]==="metadata"){
      active++; maxActive=Math.max(maxActive,active);
      await new Promise(resolve=>setTimeout(resolve,8));
      active--;
      const row=rows.find(item=>item.id===parts[2]);
      return new Response(JSON.stringify({
        "@type":"sc:Dataset",
        "@id":"https://mozilladatacollective.com/datasets/"+row.id,
        name:row.name,inLanguage:row.locale,
        license:"https://spdx.org/licenses/CC0-1.0.html",version:"1.0",
        "rai:mlTask":"ASR",encodingFormat:["audio/mpeg"]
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
  assert.ok(result.candidates.every(item=>
    item.privacyRestrictionVerified===true &&
    item.rehostingProhibited===true &&
    item.termsAcceptedByThisDiscovery===false &&
    item.downloadPerformed===false &&
    item.privacyEvidenceUrl.includes(item.datasetId) &&
    item.requiredReviewBeforeTraining.some(step=>step.includes("overlap"))
  ));
  assert.equal(result.privacyRejectedCount,0);
  assert.equal(result.freeAccessCandidateCount,2);
  assert.equal(result.paymentRequiredCandidateCount,1);
  assert.equal(result.trainingAuthorizedCandidateCount,0);
  assert.equal(result.candidates.find(item=>item.locale==="fr-CA").paymentRequired,true);
  assert.ok(result.candidates.every(item=>item.trainingAuthorized===false));
  assert.equal(result.downloadPerformed,false);
  assert.equal(result.termsAccepted,false);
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


test("Common Voice regional v26 discovery is read-only, exact-locale and CC0/privacy gated",async()=>{
 const source=await import("../scripts/discover-common-voice-regional-v26-candidates.mjs");
 assert.equal(typeof source.discoverCommonVoiceRegionalV26Candidates,"function");
 const good={
  id:"cmrumhr9h0005md07ph5dkxpp",
  name:"Common Voice Scripted Speech 26.0 - Canadian French",
  locale:"fr-CA",
  task:"ASR",
  licenseAbbreviation:"CC0-1.0",
  license:"Creative Commons Zero v1.0 Universal (CC0-1.0)",
  organization:{name:"MDC Curators",slug:"mdc-curators"},
  format:"MP3, TSV",
  sizeBytes:290660000,
  datasetUrl:"https://mozilladatacollective.com/datasets/cmrumhr9h0005md07ph5dkxpp"
 };
 assert.equal(source.verifyRegionalV26Summary(good),true);
 assert.equal(source.verifyRegionalV26Summary({...good,locale:"fr"}),false);
 assert.equal(source.verifyRegionalV26Summary({...good,licenseAbbreviation:"CC-BY-4.0"}),false);
 assert.equal(source.verifyRegionalV26Summary({...good,name:"Common Voice Scripted Speech 27.0 - Canadian French"}),false);
 assert.equal(source.verifyRegionalV26Summary({...good,organization:undefined}),false);
 assert.equal(source.verifyRegionalV26Summary({...good,datasetUrl:"https://attacker.example/dataset"}),false);
 const detail={
  ...good,
  pricing:{isPaid:false}
 };
 assert.equal(source.verifyRegionalV26Detail(detail,good),true);
 assert.equal(source.verifyRegionalV26SpeakerPrivacyPage(
  "<html><h1>"+good.name+"</h1><p>Dataset ID: "+good.id+"</p><h2>Forbidden Usage</h2><p>You agree not to attempt to determine the identity of speakers in this dataset.</p></html>",
  good
 ),true);
 assert.equal(source.verifyRegionalV26SpeakerPrivacyPage(
  "<html><h1>"+good.name+"</h1><p>Dataset ID: "+good.id+"</p><h2>Forbidden Usage</h2><p>General research use only.</p></html>",
  good
 ),false);
 assert.equal(source.verifyRegionalV26SpeakerPrivacyPage(
  "<html><h1>Different dataset</h1><h2>Forbidden Usage</h2><p>You agree not to attempt to determine the identity of speakers in this dataset.</p></html>",
  good
 ),false);
 assert.equal(source.verifyRegionalV26SpeakerPrivacyPage(
  "<html><script>Forbidden Usage You agree not to attempt to determine the identity of speakers in this dataset.</script></html>",
  good
 ),false);
 assert.equal(source.verifyRegionalV26Detail({...detail,format:"MP3"},good),true);
 assert.equal(source.verifyRegionalV26Detail({...detail,format:"TSV"},good),false);
 assert.equal(source.verifyRegionalV26Detail(detail,{...good,format:"MP3"}),false);
 assert.equal(source.verifyRegionalV26Detail({...detail,pricing:{isPaid:true}},good),false);
 assert.equal(source.verifyRegionalV26Detail({...detail,isPaid:true},good),false);
 assert.equal(source.verifyRegionalV26Detail({...detail,pricing:{isPaid:false,basePriceCents:500}},good),false);
 assert.equal(source.verifyRegionalV26Detail({...detail,pricing:{isPaid:false,basePriceCents:0},basePriceCents:500},good),false);
 assert.equal(source.verifyRegionalV26Detail({...detail,pricing:undefined},good),true);
 assert.equal(source.verifyRegionalV26Croissant({
  "@type":"sc:Dataset",name:good.name,inLanguage:"fr-CA",
  license:"https://creativecommons.org/publicdomain/zero/1.0/",
  encodingFormat:["audio/mpeg"]
 },detail),true);
 assert.equal(source.verifyRegionalV26Croissant({
  "@type":"sc:Dataset",name:good.name,inLanguage:"fr-CA",
  license:"https://creativecommons.org/licenses/by/4.0/",
  encodingFormat:["audio/mpeg"]
 },detail),false);
});

test("regional v26 catalogue discovery audits exact target locales without accepting terms or downloading archives",async()=>{
 const {discoverCommonVoiceRegionalV26Candidates}=await import("../scripts/discover-common-voice-regional-v26-candidates.mjs");
 const locales=["fr-CA","pt-BR","nl-BE"];
 const rows=locales.map((locale,index)=>({
  id:String(index+1).padStart(25,"0"),
  name:"Common Voice Scripted Speech 26.0 - "+locale,
  locale,task:"ASR",
  licenseAbbreviation:"CC0-1.0",
  license:"Creative Commons Zero v1.0 Universal (CC0-1.0)",
  organization:{name:"MDC Curators",slug:"mdc-curators"},
  format:"MP3, TSV",
  sizeBytes:2000000+index,
  datasetUrl:"https://mozilladatacollective.com/datasets/"+String(index+1).padStart(25,"0")
 }));
 const activeDatasetRequestCounts=new Map();
 const activeDatasetIds=new Set();
 let maxConcurrentDatasetAudits=0,nonGetRequests=0;
 const fetchImpl=async(input,options={})=>{
  const url=new URL(String(input));
  if((options.method??"GET")!=="GET")nonGetRequests++;
  const datasetMatch=url.pathname.match(/^\/(?:api\/)?datasets\/([a-z0-9]{25})(?:\/metadata)?$/u);
  const activeDatasetId=datasetMatch?.[1]??null;
  if(activeDatasetId){
   activeDatasetRequestCounts.set(activeDatasetId,(activeDatasetRequestCounts.get(activeDatasetId)??0)+1);
   activeDatasetIds.add(activeDatasetId);
   maxConcurrentDatasetAudits=Math.max(maxConcurrentDatasetAudits,activeDatasetIds.size);
  }
  try{
   await new Promise(resolve=>setTimeout(resolve,3));
   if(url.pathname==="/api/datasets"){
    assert.equal(url.searchParams.get("pricing"),"free");
    return new Response(JSON.stringify({items:rows,total:rows.length}),{status:200,headers:{"content-type":"application/json"}});
   }
   const parts=url.pathname.split("/").filter(Boolean);
   if(parts.length===2&&parts[0]==="datasets"){
    const summary=rows.find(row=>row.id===parts[1]);
    if(!summary)throw new Error("Unknown official public dataset page URL");
    const html="<html><h1>"+summary.name+"</h1><p>Dataset ID: "+summary.id+"</p>"+
     "<h2>Forbidden Usage</h2><p>You agree not to attempt to determine the identity of speakers in this dataset.</p></html>";
    return new Response(html,{status:200,headers:{"content-type":"text/html"}});
   }
   if(parts.length===3&&parts[0]==="api"&&parts[1]==="datasets"){
    const summary=rows.find(row=>row.id===parts[2]);
    if(!summary)throw new Error("Unknown dataset details URL");
    return new Response(JSON.stringify({
     ...summary,
     format:"MP3",
     pricing:{isPaid:false},
     organization:summary.organization
    }),{status:200,headers:{"content-type":"application/json"}});
   }
   if(parts.length===4&&parts[0]==="api"&&parts[1]==="datasets"&&parts[3]==="metadata"){
    const summary=rows.find(row=>row.id===parts[2]);
    if(!summary)throw new Error("Unknown Croissant metadata URL");
    return new Response(JSON.stringify({
     "@type":"sc:Dataset",name:summary.name,inLanguage:summary.locale,
     license:"https://spdx.org/licenses/CC0-1.0.html",version:"1.0",
     encodingFormat:["audio/mpeg"]
    }),{status:200,headers:{"content-type":"application/json"}});
   }
   throw new Error("Unexpected URL: "+url.href);
  }finally{
   if(activeDatasetId){
    const remaining=(activeDatasetRequestCounts.get(activeDatasetId)??1)-1;
    if(remaining<=0){activeDatasetRequestCounts.delete(activeDatasetId);activeDatasetIds.delete(activeDatasetId);}
    else activeDatasetRequestCounts.set(activeDatasetId,remaining);
   }
  }
 };
 const report=await discoverCommonVoiceRegionalV26Candidates({maxConcurrentMetadataAudits:2},{fetchImpl});
 assert.ok(maxConcurrentDatasetAudits<=2);
 assert.equal(nonGetRequests,0);
 assert.equal(report.status,"metadata-discovery-only");
 assert.equal(report.candidateCount,3);
 assert.deepEqual(report.exactVariantLocalesFound,[...locales].sort());
 assert.equal(report.acquisitionStatus,"not-acquired");
 assert.equal(report.trainingStatus,"not-trained");
 assert.equal(report.downloadPerformed,false);
 assert.equal(report.termsAccepted,false);
 assert.ok(report.candidates.every(candidate=>
  candidate.access.termsAcceptedByThisDiscovery===false &&
  candidate.privacyRestrictionVerified===true &&
  candidate.privacyEvidenceUrl.includes(candidate.datasetId) &&
  candidate.cataloguePricingFilter==="free" &&
  candidate.priceStatus==="filtered-free-public-catalog" &&
  candidate.acquisitionStatus==="not-acquired" &&
  candidate.trainingStatus==="not-trained" &&
  candidate.requiredReviewBeforeTraining.some(item=>item.includes("overlap"))
 ));
});



test("Common Voice scripted discovery retries a transient MDC catalog transport failure without weakening source gates", async()=>{
  const source=await import("../scripts/discover-common-voice-cc0-candidates.mjs");
  let attempts=0;
  const fetchImpl=async(input,options)=>{
    attempts++;
    assert.ok(options.signal instanceof AbortSignal);
    assert.equal(new URL(String(input)).hostname,"mozilladatacollective.com");
    if(attempts===1) throw new TypeError("temporary socket reset");
    return new Response(JSON.stringify({items:[],total:0}),{
      status:200,headers:{"content-type":"application/json"}
    });
  };
  const report=await source.discoverCommonVoiceCandidates({fetchImpl});
  assert.equal(attempts,2);
  assert.equal(report.candidates.length,0);
  assert.equal(report.trainingAuthorizedCandidateCount,0);
  assert.equal(report.downloadPerformed,false);
  assert.equal(report.termsAccepted,false);
  assert.equal(report.registryType,"discovery-candidates-not-training-allowlist");
});

test("Common Voice scripted discovery retries transient catalog HTTP 503 but not permanent 403", async()=>{
  const source=await import("../scripts/discover-common-voice-cc0-candidates.mjs");
  let attempts=0;
  const fetchImpl=async()=>{
    attempts++;
    return attempts===1
      ? new Response("temporarily unavailable",{status:503})
      : new Response(JSON.stringify({items:[],total:0}),{
          status:200,headers:{"content-type":"application/json"}
        });
  };
  const report=await source.discoverCommonVoiceCandidates({fetchImpl});
  assert.equal(attempts,2);
  assert.equal(report.candidates.length,0);

  let forbiddenAttempts=0;
  await assert.rejects(
    source.discoverCommonVoiceCandidates({fetchImpl:async()=>{
      forbiddenAttempts++;
      return new Response("forbidden",{status:403});
    }}),
    {code:"MDC_HTTP_ERROR"}
  );
  assert.equal(forbiddenAttempts,1);
});
