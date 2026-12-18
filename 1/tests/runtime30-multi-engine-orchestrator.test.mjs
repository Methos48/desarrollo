import test from "node:test";
import assert from "node:assert/strict";
import { analyzeWithRuntime30Engines, createRuntime30EngineRequest } from "../dist/runtime30-multi-engine-orchestrator.js";

const request=createRuntime30EngineRequest({
  text:"The old key opened the door.",
  languageTag:"en",
  requestedLayers:["morphology","syntax","semantics","ambiguity"],
  contextBefore:"She found a key.",
});
const evidence=(engine,status,layer="semantics",id=engine)=>({
  evidenceId:id,engine,engineVersion:"test-1",languageTag:"en",layer,status,
  payload:{reading:id},score:0.9,scoreMeaning:"test score, not calibrated",
  sourceKind:"project-owned",provenance:[engine],
});
const response=(engine,items)=>({engine,engineVersion:"test-1",evidence:items,diagnostics:[]});

test("runs all three engines concurrently and retains their complete evidence ledger",async()=>{
  const bundle={
    statistical:{kind:"statistical",analyze:async()=>response("statistical",[evidence("statistical","candidate")])},
    neural:{kind:"neural",modelId:"own-model",modelVersion:"0.1",analyze:async()=>response("neural",[evidence("neural","candidate")])},
    linguisticSpecialist:{kind:"linguistic-specialist",analyze:async()=>response("linguistic-specialist",[evidence("linguistic-specialist","candidate","syntax")])},
  };
  const result=await analyzeWithRuntime30Engines(bundle,request);
  assert.equal(result.status,"complete");
  assert.deepEqual(result.executedEngines,["statistical","neural","linguistic-specialist"]);
  assert.equal(result.evidence.length,3);
  assert.equal(result.reconciliation.evidence.length,3);
  assert.equal(result.reconciliation.status,"insufficient-evidence");
});

test("does not discard contradictions when engines disagree",async()=>{
  const bundle={
    statistical:{kind:"statistical",analyze:async()=>response("statistical",[evidence("statistical","supported","semantics","literal")])},
    neural:{kind:"neural",modelId:"own-model",modelVersion:"0.1",analyze:async()=>response("neural",[evidence("neural","contradicted","semantics","figurative")])},
    linguisticSpecialist:{kind:"linguistic-specialist",analyze:async()=>response("linguistic-specialist",[])},
  };
  const result=await analyzeWithRuntime30Engines(bundle,request);
  assert.equal(result.reconciliation.status,"ambiguous");
  assert.equal(result.evidence.length,2);
  assert.deepEqual(result.reconciliation.unresolvedEvidenceIds,["literal","figurative"]);
});

test("returns partial evidence if one engine fails and does not hide its failure",async()=>{
  const bundle={
    statistical:{kind:"statistical",analyze:async()=>response("statistical",[evidence("statistical","candidate")])},
    neural:{kind:"neural",modelId:"own-model",modelVersion:"0.1",analyze:async()=>{throw new Error("checkpoint unavailable");}},
    linguisticSpecialist:{kind:"linguistic-specialist",analyze:async()=>response("linguistic-specialist",[])},
  };
  const result=await analyzeWithRuntime30Engines(bundle,request);
  assert.equal(result.status,"partial");
  assert.deepEqual(result.unavailableEngines,["neural"]);
  assert.match(result.failures[0].message,/details were withheld/);
  assert.doesNotMatch(result.failures[0].message,/checkpoint unavailable/);
  assert.equal(result.evidence.length,1);
});

test("validates and deduplicates requested layers without inventing context",()=>{
  assert.deepEqual(request.requestedLayers,["morphology","syntax","semantics","ambiguity"]);
  assert.equal(request.contextAfter,undefined);
  assert.throws(()=>createRuntime30EngineRequest({text:"",languageTag:"en",requestedLayers:["syntax"]}),/must not be empty/);
});


test("rejects unknown or non-canonical locale tags instead of silently falling back",()=>{
  for(const languageTag of ["en-ZZ","EN","und","mul","xx"]) {
    assert.throws(
      ()=>createRuntime30EngineRequest({text:"hello",languageTag,requestedLayers:["syntax"]}),
      /exact canonical tag/,
    );
  }
  assert.equal(createRuntime30EngineRequest({text:"hello",languageTag:"pt-BR",requestedLayers:["syntax"]}).languageTag,"pt-BR");
});

test("rejects unsupported layers, malformed context and oversized requests",()=>{
  assert.throws(
    ()=>createRuntime30EngineRequest({text:"hello",languageTag:"en",requestedLayers:["translation"]}),
    /layer is not supported/,
  );
  assert.throws(
    ()=>createRuntime30EngineRequest({text:"hello",languageTag:"en",requestedLayers:["syntax"],contextBefore:42}),
    /contextBefore must be a string/,
  );
  assert.throws(
    ()=>createRuntime30EngineRequest({text:"x".repeat(1_048_577),languageTag:"en",requestedLayers:["syntax"]}),
    /analysis limit/,
  );
  assert.throws(
    ()=>createRuntime30EngineRequest({text:"hello",languageTag:"en",requestedLayers:["syntax"],contextBefore:"x".repeat(65_537)}),
    /context limit/,
  );
});


test("times out a stalled engine independently while preserving other engines' results",async()=>{
  const bundle={
    statistical:{kind:"statistical",analyze:async()=>new Promise(()=>{})},
    neural:{kind:"neural",modelId:"own-model",modelVersion:"0.1",analyze:async()=>response("neural",[evidence("neural","candidate")])},
    linguisticSpecialist:{kind:"linguistic-specialist",analyze:async()=>response("linguistic-specialist",[])},
  };
  const result=await analyzeWithRuntime30Engines(bundle,request,{timeoutMs:10});
  assert.equal(result.status,"partial");
  assert.deepEqual(result.unavailableEngines,["statistical"]);
  assert.equal(result.failures[0]?.code,"ENGINE_TIMEOUT");
  assert.deepEqual(result.executedEngines,["neural","linguistic-specialist"]);
  assert.equal(result.evidence.length,1);
});

test("validates per-engine execution deadlines",async()=>{
  const bundle={
    statistical:{kind:"statistical",analyze:async()=>response("statistical",[])},
    linguisticSpecialist:{kind:"linguistic-specialist",analyze:async()=>response("linguistic-specialist",[])},
  };
  await assert.rejects(()=>analyzeWithRuntime30Engines(bundle,request,{timeoutMs:0}),/between 1 and 60000/);
  await assert.rejects(()=>analyzeWithRuntime30Engines(bundle,request,{timeoutMs:60_001}),/between 1 and 60000/);
});

test("does not copy exception text that could contain manuscript or corpus fragments into diagnostics",async()=>{
  const secret="PRIVATE-MANUSCRIPT-FRAGMENT-DO-NOT-LOG";
  const bundle={
    statistical:{kind:"statistical",analyze:async()=>{throw new Error("parser failed near "+secret);}},
    linguisticSpecialist:{kind:"linguistic-specialist",analyze:async()=>response("linguistic-specialist",[])},
  };
  const result=await analyzeWithRuntime30Engines(bundle,request);
  assert.equal(result.status,"partial");
  assert.doesNotMatch(JSON.stringify(result.failures),new RegExp(secret));
  assert.match(result.failures[0].message,/withheld to protect source text/);
});

test("rejects evidence emitted for a different locale or unrequested layer",async()=>{
  const bundle={
    statistical:{kind:"statistical",analyze:async()=>response("statistical",[
      {...evidence("statistical","candidate","syntax","wrong-locale"),languageTag:"fr"}
    ])},
    linguisticSpecialist:{kind:"linguistic-specialist",analyze:async()=>response("linguistic-specialist",[])},
  };
  assert.deepEqual(Reflect.ownKeys(bundle),["statistical","linguisticSpecialist"]);
  assert.equal(Reflect.getOwnPropertyDescriptor(bundle,"neural"),undefined);
  const result=await analyzeWithRuntime30Engines(bundle,request);
  assert.equal(result.status,"partial");
  assert.deepEqual(result.executedEngines,["linguistic-specialist"]);
  assert.deepEqual(result.unavailableEngines,["statistical","neural"]);
  assert.equal(result.evidence.length,0);
});

test("rejects duplicate evidence identifiers from one engine",async()=>{
  const duplicate=evidence("statistical","candidate","syntax","duplicate-id");
  const bundle={
    statistical:{kind:"statistical",analyze:async()=>response("statistical",[duplicate,{...duplicate,payload:{reading:"second"}}])},
    linguisticSpecialist:{kind:"linguistic-specialist",analyze:async()=>response("linguistic-specialist",[])},
  };
  const result=await analyzeWithRuntime30Engines(bundle,request);
  assert.equal(result.status,"partial");
  assert.deepEqual(result.unavailableEngines,["statistical","neural"]);
  assert.equal(result.evidence.length,0);
});


test("rejects malformed evidence metadata, non-finite scores and out-of-range spans",async()=>{
  const invalidItems=[
    {...evidence("statistical","candidate"),score:Number.NaN},
    {...evidence("statistical","candidate"),span:{start:-1,end:2}},
    {...evidence("statistical","candidate"),span:{start:2,end:999}},
    {...evidence("statistical","candidate"),provenance:[]},
    {...evidence("statistical","candidate"),scoreMeaning:""},
    {...evidence("statistical","candidate"),sourceKind:"unknown"},
  ];
  for(const invalid of invalidItems){
    const bundle={
      statistical:{kind:"statistical",analyze:async()=>response("statistical",[invalid])},
      linguisticSpecialist:{kind:"linguistic-specialist",analyze:async()=>response("linguistic-specialist",[])},
    };
    const result=await analyzeWithRuntime30Engines(bundle,request);
    assert.equal(result.status,"partial");
    assert.deepEqual(result.unavailableEngines,["statistical","neural"]);
    assert.equal(result.evidence.length,0);
  }
});

test("rejects empty engine versions and malformed diagnostics",async()=>{
  const invalidResponses=[
    {...response("statistical",[]),engineVersion:"  "},
    {...response("statistical",[]),diagnostics:[42]},
  ];
  for(const invalidResponse of invalidResponses){
    const bundle={
      statistical:{kind:"statistical",analyze:async()=>invalidResponse},
      linguisticSpecialist:{kind:"linguistic-specialist",analyze:async()=>response("linguistic-specialist",[])},
    };
    const result=await analyzeWithRuntime30Engines(bundle,request);
    assert.equal(result.status,"partial");
    assert.deepEqual(result.unavailableEngines,["statistical","neural"]);
  }
});


test("revalidates direct JavaScript requests before exposing text to any engine",async()=>{
  let calls=0;
  const bundle={
    statistical:{kind:"statistical",analyze:async()=>{calls++;return response("statistical",[]);}},
    linguisticSpecialist:{kind:"linguistic-specialist",analyze:async()=>{calls++;return response("linguistic-specialist",[]);}},
  };
  await assert.rejects(
    ()=>analyzeWithRuntime30Engines(bundle,{text:"hello",languageTag:"en-ZZ",requestedLayers:["syntax"]}),
    /exact canonical tag/,
  );
  await assert.rejects(
    ()=>analyzeWithRuntime30Engines(bundle,{text:"hello",languageTag:"en",requestedLayers:["translation"]}),
    /layer is not supported/,
  );
  await assert.rejects(
    ()=>analyzeWithRuntime30Engines(bundle,{text:"hello",languageTag:"en",requestedLayers:["syntax"],contextBefore:"x".repeat(65_537)}),
    /context limit/,
  );
  assert.equal(calls,0,"invalid input must be rejected before any engine receives it");
});

test("snapshots mutable direct requests so engine execution uses a frozen deduplicated layer list",async()=>{
  let received;
  const direct={text:"hello",languageTag:"en",requestedLayers:["syntax","syntax"]};
  const bundle={
    statistical:{kind:"statistical",analyze:async value=>{received=value;return response("statistical",[]);}},
    linguisticSpecialist:{kind:"linguistic-specialist",analyze:async()=>response("linguistic-specialist",[])},
  };
  await analyzeWithRuntime30Engines(bundle,direct);
  direct.requestedLayers.push("semantics");
  assert.deepEqual(received.requestedLayers,["syntax"]);
  assert.equal(Object.isFrozen(received),true);
  assert.equal(Object.isFrozen(received.requestedLayers),true);
});


test("rejects evidence ID collisions across different engines to protect the shared reconciliation ledger",async()=>{
  const sharedId="cross-engine-collision";
  const bundle={
    statistical:{kind:"statistical",analyze:async()=>response("statistical",[
      evidence("statistical","candidate","semantics",sharedId)
    ])},
    neural:{kind:"neural",modelId:"own-model",modelVersion:"0.1",analyze:async()=>response("neural",[
      evidence("neural","candidate","semantics",sharedId)
    ])},
    linguisticSpecialist:{kind:"linguistic-specialist",analyze:async()=>response("linguistic-specialist",[])},
  };
  const result=await analyzeWithRuntime30Engines(bundle,request);
  assert.equal(result.status,"partial");
  assert.deepEqual(result.executedEngines,["statistical","linguistic-specialist"]);
  assert.deepEqual(result.unavailableEngines,["neural"]);
  assert.equal(result.evidence.length,1);
  assert.equal(result.evidence[0]?.evidenceId,sharedId);
  assert.equal(result.reconciliation.evidence.length,1);
});


test("rejects evidence spans that split a supplementary Unicode code point",async()=>{
  const unicodeRequest=createRuntime30EngineRequest({
    text:"A😀B",languageTag:"en",requestedLayers:["syntax"],
  });
  for(const span of [{start:1,end:2},{start:2,end:3}]){
    const bundle={
      statistical:{kind:"statistical",analyze:async()=>response("statistical",[
        {...evidence("statistical","candidate","syntax","split-surrogate"),span}
      ])},
      linguisticSpecialist:{kind:"linguistic-specialist",analyze:async()=>response("linguistic-specialist",[])},
    };
    const result=await analyzeWithRuntime30Engines(bundle,unicodeRequest);
    assert.equal(result.status,"partial");
    assert.deepEqual(result.unavailableEngines,["statistical","neural"]);
    assert.equal(result.evidence.length,0);
  }
});

test("accepts evidence spans covering a complete supplementary Unicode code point",async()=>{
  const unicodeRequest=createRuntime30EngineRequest({
    text:"A😀B",languageTag:"en",requestedLayers:["syntax"],
  });
  const bundle={
    statistical:{kind:"statistical",analyze:async()=>response("statistical",[
      {...evidence("statistical","candidate","syntax","whole-code-point"),span:{start:1,end:3}}
    ])},
    neural:{kind:"neural",modelId:"test-model",modelVersion:"test-1",analyze:async()=>response("neural",[])},
    linguisticSpecialist:{kind:"linguistic-specialist",analyze:async()=>response("linguistic-specialist",[])},
  };
  const result=await analyzeWithRuntime30Engines(bundle,unicodeRequest);
  assert.equal(result.status,"complete");
  assert.equal(result.evidence.length,1);
  assert.deepEqual(result.evidence[0].span,{start:1,end:3});
});


test("redacts exact manuscript and adjacent-context echoes from engine diagnostics",async()=>{
  const secret="PRIVATE-NARRATIVE-FRAGMENT-DO-NOT-EXPOSE";
  const context="PRIVATE-ADJACENT-CONTEXT-DO-NOT-EXPOSE";
  const safeRequest=createRuntime30EngineRequest({
    text:secret,contextBefore:context,languageTag:"en",requestedLayers:["syntax"],
  });
  const bundle={
    statistical:{kind:"statistical",analyze:async()=>response("statistical",[])},
    linguisticSpecialist:{kind:"linguistic-specialist",analyze:async()=>({
      ...response("linguistic-specialist",[]),
      diagnostics:["Unable to parse: "+secret,"Context unavailable: "+context],
    })},
  };
  const result=await analyzeWithRuntime30Engines(bundle,safeRequest);
  const serialized=JSON.stringify(result);
  assert.doesNotMatch(serialized,new RegExp(secret));
  assert.doesNotMatch(serialized,new RegExp(context));
  const specialist=result.responses.find(item=>item.engine==="linguistic-specialist");
  assert.equal(specialist?.diagnostics.length,2);
  assert.ok(specialist?.diagnostics.every(item=>item==="Engine diagnostic withheld because it echoed private source text."));
});

test("integrates all three engines across the 30 canonical language tags without locale drift",async()=>{
  const { LANGUAGE_CATALOG } = await import("../dist/language-catalog.js");
  const samples={
    en:"the quick fox",zh:"汉字中文",es:"ñandú canción",fr:"éèçœ",de:"äöüß",
    ru:"Жизнь язык",ja:"日本語かな漢字",pt:"ação coração",it:"perché città",ar:"العربية لغة",
    ko:"한국어 문자",nl:"ijsselmeerë",hi:"हिन्दी भाषा",bn:"বাংলা ভাষা",ur:"اردو زبان",
    tr:"İğdır ş ç",pl:"Łódź żółć",sv:"åäö",fa:"فارسی زبان",id:"bahasa indonesia",
    vi:"tiếng việt đ",el:"ελληνικά γλώσσα",he:"עברית שפה",uk:"українська мова",
    ro:"șțăîâ",cs:"příliš žluťoučký",th:"ภาษาไทย",da:"rødgrød æøå",no:"norsk språk æøå",ta:"தமிழ் மொழி",
  };
  assert.deepEqual(Object.keys(samples).sort(),LANGUAGE_CATALOG.map(item=>item.tag).sort());
  for(const language of LANGUAGE_CATALOG){
    const text=samples[language.tag];
    const languageTag=language.tag;
    const request=createRuntime30EngineRequest({
      text,languageTag:language.tag,requestedLayers:["orthography","morphology","syntax"],
    });
    const make=(engine,layer)=>({
      kind:engine,
      ...(engine==="neural"?{modelId:"project-owned-test-model",modelVersion:"fixture-1"}:{}),
      analyze:async()=>response(engine,[{...evidence(engine,"candidate",layer,engine+"-"+language.tag),languageTag}]),
    });
    const result=await analyzeWithRuntime30Engines({
      statistical:make("statistical","orthography"),
      neural:make("neural","morphology"),
      linguisticSpecialist:make("linguistic-specialist","syntax"),
    },request);
    assert.equal(result.status,"complete",language.tag);
    assert.equal(result.evidence.length,3,language.tag);
    assert.ok(result.evidence.every(item=>item.languageTag===language.tag),language.tag);
    assert.deepEqual(result.executedEngines,["statistical","neural","linguistic-specialist"]);
  }
});

test("accepts Unicode evidence spans only at complete UTF-16 code-point boundaries",async()=>{
  const text="A😀漢字";
  const validRequest=createRuntime30EngineRequest({
    text,languageTag:"en",requestedLayers:["orthography"],
  });
  const validBundle={
    statistical:{kind:"statistical",analyze:async()=>response("statistical",[
      {...evidence("statistical","candidate","orthography","whole-emoji"),span:{start:1,end:3}},
    ])},
    neural:{kind:"neural",modelId:"test-model",modelVersion:"test-1",analyze:async()=>response("neural",[])},
    linguisticSpecialist:{kind:"linguistic-specialist",analyze:async()=>response("linguistic-specialist",[])},
  };
  const valid=await analyzeWithRuntime30Engines(validBundle,validRequest);
  assert.equal(valid.status,"complete");
  assert.deepEqual(valid.evidence[0].span,{start:1,end:3});

  const invalidBundle={
    statistical:{kind:"statistical",analyze:async()=>response("statistical",[
      {...evidence("statistical","candidate","orthography","split-emoji"),span:{start:2,end:3}},
    ])},
    neural:{kind:"neural",modelId:"test-model",modelVersion:"test-1",analyze:async()=>response("neural",[])},
    linguisticSpecialist:{kind:"linguistic-specialist",analyze:async()=>response("linguistic-specialist",[])},
  };
  const invalid=await analyzeWithRuntime30Engines(invalidBundle,validRequest);
  assert.equal(invalid.status,"partial");
  assert.deepEqual(invalid.unavailableEngines,["statistical"]);
  assert.equal(invalid.evidence.length,0);
});

test("aborts cooperative engine work after its independent deadline expires",async()=>{
  let observedAbort=false;
  const bundle={
    statistical:{kind:"statistical",analyze:async(_request,signal)=>new Promise((_,reject)=>{
      signal?.addEventListener("abort",()=>{
        observedAbort=signal.aborted;
        reject(Object.assign(new Error("cancelled"),{code:"ENGINE_ABORTED"}));
      },{once:true});
    })},
    neural:{kind:"neural",modelId:"own-model",modelVersion:"0.1",analyze:async()=>response("neural",[])},
    linguisticSpecialist:{kind:"linguistic-specialist",analyze:async()=>response("linguistic-specialist",[])},
  };
  const result=await analyzeWithRuntime30Engines(bundle,request,{timeoutMs:10});
  assert.equal(result.status,"partial");
  assert.equal(result.failures[0]?.code,"ENGINE_TIMEOUT");
  assert.equal(observedAbort,true);
  assert.deepEqual(result.executedEngines,["neural","linguistic-specialist"]);
});


test("ignores inherited and accessor-backed neural engine properties without invoking getters",async()=>{
  let getterCalls=0;
  const inherited={
    kind:"neural",modelId:"inherited-model",modelVersion:"0.1",
    analyze:async()=>response("neural",[evidence("neural","candidate")]),
  };
  const prototype=Object.create(null);
  Object.defineProperty(prototype,"neural",{get(){getterCalls++;return inherited;}});
  const bundle=Object.assign(Object.create(prototype),{
    statistical:{kind:"statistical",analyze:async()=>response("statistical",[])},
    linguisticSpecialist:{kind:"linguistic-specialist",analyze:async()=>response("linguistic-specialist",[])},
  });
  assert.equal(Reflect.getOwnPropertyDescriptor(bundle,"neural"),undefined);
  const result=await analyzeWithRuntime30Engines(bundle,request);
  assert.equal(getterCalls,0);
  assert.deepEqual(result.executedEngines,["statistical","linguistic-specialist"]);
  assert.ok(result.unavailableEngines.includes("neural"));
});

test("does not activate an inherited neural engine from the bundle prototype",async()=>{
  const inheritedNeural={
    kind:"neural",modelId:"inherited-model",modelVersion:"0.1",
    analyze:async()=>response("neural",[evidence("neural","candidate")]),
  };
  const bundle=Object.assign(Object.create({neural:inheritedNeural}),{
    statistical:{kind:"statistical",analyze:async()=>response("statistical",[])},
    linguisticSpecialist:{kind:"linguistic-specialist",analyze:async()=>response("linguistic-specialist",[])},
  });
  const result=await analyzeWithRuntime30Engines(bundle,request);
  assert.equal(result.status,"partial");
  assert.deepEqual(result.executedEngines,["statistical","linguistic-specialist"]);
  assert.deepEqual(result.unavailableEngines,["neural"]);
  assert.equal(result.evidence.length,0);
});


test("accepts every exact canonical tag in the 97-tag catalogue at the orchestration boundary",async()=>{
  const { LANGUAGE_CATALOG } = await import("../dist/language-catalog.js");
  const tags=LANGUAGE_CATALOG.flatMap(language=>[language.tag,...language.variants]);
  assert.equal(LANGUAGE_CATALOG.length,30);
  assert.equal(tags.length,97);
  assert.equal(new Set(tags).size,97,"the catalogue must not contain duplicate canonical tags");
  for(const languageTag of tags){
    const request=createRuntime30EngineRequest({
      text:"RUNTIME-30 locale boundary check",
      languageTag,
      requestedLayers:["orthography","morphology","syntax"],
    });
    assert.equal(request.languageTag,languageTag,languageTag);
    assert.ok(Object.isFrozen(request),languageTag);
    assert.ok(Object.isFrozen(request.requestedLayers),languageTag);
  }
});

test("separates successful engine execution from insufficient linguistic evidence",async()=>{
  const bundle={
    statistical:{kind:"statistical",analyze:async()=>response("statistical",[])},
    neural:{kind:"neural",modelId:"own-model",modelVersion:"0.1",analyze:async()=>response("neural",[])},
    linguisticSpecialist:{kind:"linguistic-specialist",analyze:async()=>response("linguistic-specialist",[])},
  };
  const result=await analyzeWithRuntime30Engines(bundle,request);
  assert.equal(result.status,"complete","all engines executed successfully");
  assert.equal(result.interpretationStatus,"insufficient-evidence","zero evidence is not a linguistic interpretation");
  assert.equal(result.reconciliation.status,"insufficient-evidence");
  assert.equal(result.evidence.length,0);
});

test("does not treat candidate-only engine output as a resolved interpretation",async()=>{
  const bundle={
    statistical:{kind:"statistical",analyze:async()=>response("statistical",[evidence("statistical","candidate")])},
    neural:{kind:"neural",modelId:"own-model",modelVersion:"0.1",analyze:async()=>response("neural",[])},
    linguisticSpecialist:{kind:"linguistic-specialist",analyze:async()=>response("linguistic-specialist",[])},
  };
  const result=await analyzeWithRuntime30Engines(bundle,request);
  assert.equal(result.status,"complete");
  assert.equal(result.interpretationStatus,"insufficient-evidence");
});

test("ignores inherited and accessor-backed statistical and specialist engines without invoking getters",async()=>{
  let getterCalls=0;
  const neural={
    kind:"neural",modelId:"own-model",modelVersion:"0.1",
    analyze:async()=>response("neural",[]),
  };
  const inheritedSpecialist={
    kind:"linguistic-specialist",
    analyze:async()=>response("linguistic-specialist",[evidence("linguistic-specialist","supported","syntax")]),
  };
  const bundle=Object.create({linguisticSpecialist:inheritedSpecialist});
  Object.defineProperty(bundle,"statistical",{get(){getterCalls++;return {
    kind:"statistical",analyze:async()=>response("statistical",[]),
  };}});
  Object.defineProperty(bundle,"neural",{value:neural,enumerable:true});
  const result=await analyzeWithRuntime30Engines(bundle,request);
  assert.equal(getterCalls,0);
  assert.deepEqual(result.executedEngines,["neural"]);
  assert.deepEqual(result.unavailableEngines,["statistical","linguistic-specialist"]);
  assert.equal(result.status,"partial");
  assert.equal(result.evidence.length,0);
});

test("does not invoke engine analyze getters and still accepts prototype data methods",async()=>{
  let getterCalls=0;
  const statistical={
    kind:"statistical",
    get analyze(){getterCalls++;return async()=>response("statistical",[]);},
  };
  const neural={
    kind:"neural",modelId:"own-model",modelVersion:"0.1",
    analyze:async()=>response("neural",[]),
  };
  class Specialist {
    kind="linguistic-specialist";
    analyze(){return Promise.resolve(response("linguistic-specialist",[]));}
  }
  const result=await analyzeWithRuntime30Engines({
    statistical,neural,linguisticSpecialist:new Specialist(),
  },request);
  assert.equal(getterCalls,0,"engine accessors must never be executed during validation");
  assert.deepEqual(result.executedEngines,["neural","linguistic-specialist"]);
  assert.deepEqual(result.unavailableEngines,["statistical"]);
  assert.equal(result.status,"partial");
});


test("retains structured narrative context as a separate bounded request field", () => {
  const contextual = createRuntime30EngineRequest({
    text: "Mara returned.",
    languageTag: "en",
    requestedLayers: ["semantic-relations"],
    contextBefore: "The prior source sentence.",
    narrativeContext: "[PRIOR STORY GRAPH] [candidate] Mara entered.",
  });
  assert.equal(contextual.contextBefore, "The prior source sentence.");
  assert.match(contextual.narrativeContext, /PRIOR STORY GRAPH/);
  assert.throws(
    () => createRuntime30EngineRequest({
      text: "target",
      languageTag: "en",
      requestedLayers: ["semantic-relations"],
      narrativeContext: "x".repeat(65_537),
    }),
    /context limit/,
  );
});


test("sends derived narrative context only to the linguistic specialist", async () => {
  const requestWithGraph = createRuntime30EngineRequest({
    text: "She returned.",
    languageTag: "en",
    requestedLayers: ["semantic-relations"],
    contextBefore: "Mara entered.",
    narrativeContext: "[PRIOR STORY GRAPH] candidate event: Mara entered.",
  });
  const received = {};
  const bundle = {
    statistical: {
      kind: "statistical",
      analyze: async request => {
        received.statistical = request.narrativeContext;
        return response("statistical", []);
      },
    },
    neural: {
      kind: "neural",
      modelId: "own-model",
      modelVersion: "0.1",
      analyze: async request => {
        received.neural = request.narrativeContext;
        return response("neural", []);
      },
    },
    linguisticSpecialist: {
      kind: "linguistic-specialist",
      analyze: async request => {
        received.specialist = request.narrativeContext;
        return response("linguistic-specialist", []);
      },
    },
  };
  const result = await analyzeWithRuntime30Engines(bundle, requestWithGraph);
  assert.equal(result.status, "complete");
  assert.equal(received.statistical, undefined);
  assert.equal(received.neural, undefined);
  assert.match(received.specialist, /PRIOR STORY GRAPH/);
});
