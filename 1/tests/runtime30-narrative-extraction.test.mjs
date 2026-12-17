import test from "node:test";
import assert from "node:assert/strict";
import {
  extractRuntime30NarrativeCandidates,
  extractRuntime30NarrativeCandidatesFromResult,
  buildRuntime30NarrativeCandidateState,
} from "../dist/index.js";

const source = "Mara opened the gate";
const response = () => ({
  engine:"linguistic-specialist",
  engineVersion:"language-document-runtime@0.6.41",
  diagnostics:[],
  evidence:[{
    evidenceId:"specialist:semantic-relations:1:sentence-0",
    engine:"linguistic-specialist",
    engineVersion:"language-document-runtime@0.6.41",
    languageTag:"en",
    layer:"semantic-relations",
    status:"candidate",
    payload:{status:"complete",candidates:[{
      entryId:"en:open:transitive",frameId:"OPEN_TRANSITIVE",
      frameLabel:"someone causes an object to become accessible",
      predicateLemma:"open",
      provenance:{resourceId:"semantic-relations-en",resourceSha256:"a".repeat(64),
        sourceReference:"project-authored:en",reviewEvidenceReference:"review:en",
        reviewerReferences:["reviewer-a","reviewer-b"],reviewMode:"human-double",reviewedAt:"2026-12-04T12:00:00.000Z"},
      relations:[
        {semanticRole:"agent",supported:true,status:"syntax-supported",
         predicate:{text:"opened",lemma:"open",upos:"VERB",startUtf16:5,endUtf16:11},
         argument:{text:"Mara",lemma:"Mara",upos:"PROPN",startUtf16:0,endUtf16:4,morphologyStatus:"not-supplied"}},
        {semanticRole:"patient",supported:true,status:"syntax-supported",
         predicate:{text:"opened",lemma:"open",upos:"VERB",startUtf16:5,endUtf16:11},
         argument:{text:"gate",lemma:"gate",upos:"NOUN",startUtf16:16,endUtf16:20,morphologyStatus:"not-supplied"}}
      ]
    }]},
    scoreMeaning:"reviewed dependency mapping",sourceKind:"project-owned",
    provenance:["runtime:language-document-runtime@0.6.41"]
  }]
});

test("projects reviewed semantic predicate and argument spans into a provisional event candidate",()=>{
  const result=extractRuntime30NarrativeCandidates(source,"en",[response()]);
  assert.equal(result.candidates.length,1);
  const event=result.candidates[0];
  assert.equal(event.status,"candidate");
  assert.equal(event.predicate,"opened");
  assert.equal(event.predicateQuote,source.slice(event.predicateStartUtf16,event.predicateEndUtf16));
  assert.deepEqual(event.arguments.map(item=>[item.role,item.quote]),[["agent","Mara"],["patient","gate"]]);
  assert.ok(event.provenance.includes("semantic-relations-en"));
  assert.equal(event.limitation,"single-clause-candidate-no-cross-sentence-resolution");
});
test("never upgrades engine candidates to supported narrative facts",()=>{
  assert.equal(extractRuntime30NarrativeCandidates(source,"en",[response()]).candidates[0].status,"candidate");
});
test("rejects predicate offsets that do not reproduce source text",()=>{
  const bad=response(); bad.evidence[0].payload.candidates[0].relations[0].predicate.startUtf16=4;
  const result=extractRuntime30NarrativeCandidates(source,"en",[bad]);
  assert.equal(result.candidates.length,0);
  assert.ok(result.abstentions.some(item=>item.startsWith("no-source-grounded-supported-role-frame:")));
});
test("does not mix semantic-frame evidence across language tags",()=>{
  const bad=response(); bad.evidence[0].languageTag="es";
  const result=extractRuntime30NarrativeCandidates(source,"en",[bad]);
  assert.equal(result.candidates.length,0);
  assert.ok(result.abstentions.some(item=>item.startsWith("language-tag-mismatch:")));
});
test("ignores other engines and non-semantic layers",()=>{
  const bad=response(); bad.evidence[0].layer="syntax";
  const result=extractRuntime30NarrativeCandidates(source,"en",[bad]);
  assert.equal(result.candidates.length,0);
  assert.deepEqual(result.abstentions,[]);
});

test("keeps extracted roles inside the engine-declared source evidence span",()=>{
  const bad=response();
  bad.evidence[0].span={start:7,end:source.length};
  const result=extractRuntime30NarrativeCandidates(source,"en",[bad]);
  assert.equal(result.candidates.length,0);
});

test("accepts the canonical multi-engine orchestration result directly",()=>{
  const result=extractRuntime30NarrativeCandidatesFromResult(source,"en",{
    responses:[response()],
    status:"partial",
    interpretationStatus:"insufficient-evidence",
    evidence:[],
    failures:[],
    reconciliation:{evidence:[],selectedEvidenceIds:[],unresolvedEvidenceIds:[],status:"insufficient-evidence",explanation:"test"},
    executedEngines:["linguistic-specialist"],
    unavailableEngines:[]
  });
  assert.equal(result.candidates.length,1);
});

test("registers exact proper-noun participant spans as mention-only nodes without asserting identity or relations",()=>{
  const extraction=extractRuntime30NarrativeCandidates(source,"en",[response()]);
  const state=buildRuntime30NarrativeCandidateState("story-1",source,"en",extraction);
  assert.equal(state.events.length,1);
  assert.equal(state.events[0].status,"candidate");
  assert.equal(state.events[0].predicate,"opened");
  assert.deepEqual(state.events[0].participants,[]);
  assert.equal(state.characters.length,1);
  assert.equal(state.characters[0].id,"mention-0-4");
  assert.equal(state.characters[0].identityStatus,"mention-only");
  assert.deepEqual(state.characters[0].aliases,["Mara"]);
  assert.deepEqual(state.characters[0].mentions.map(item=>[item.startUtf16,item.endUtf16,item.quote]),[[0,4,"Mara"]]);
  assert.equal(state.relations.length,0);
  assert.equal(state.events[0].evidence.length,3);
  assert.deepEqual(state.events[0].arguments.map(item => [item.role,item.text]),[
    ["agent","Mara"],["patient","gate"]
  ]);
  for (const argument of state.events[0].arguments) {
    assert.equal(source.slice(argument.evidence[0].startUtf16,argument.evidence[0].endUtf16),argument.text);
  }
  for (const item of state.events[0].evidence) {
    assert.equal(source.slice(item.startUtf16,item.endUtf16),item.quote);
  }
});
test("rejects candidate-graph integration when source length or locale differs",()=>{
  const extraction=extractRuntime30NarrativeCandidates(source,"en",[response()]);
  assert.throws(()=>buildRuntime30NarrativeCandidateState("story-1",source+"!", "en", extraction));
  assert.throws(()=>buildRuntime30NarrativeCandidateState("story-1",source,"es", extraction));
});

test("rejects fabricated predicate or role text before projecting into the graph",()=>{
  const extraction=extractRuntime30NarrativeCandidates(source,"en",[response()]);
  const fabricatedPredicate={
    ...extraction,
    candidates:extraction.candidates.map(item=>({...item,predicate:"closed"}))
  };
  assert.throws(()=>buildRuntime30NarrativeCandidateState("story-1",source,"en",fabricatedPredicate));
  const fabricatedRole={
    ...extraction,
    candidates:extraction.candidates.map(item=>({...item,arguments:item.arguments.map((arg,index)=>index===0?{...arg,text:"Lara"}:arg)}))
  };
  assert.throws(()=>buildRuntime30NarrativeCandidateState("story-1",source,"en",fabricatedRole));
});

test("keeps identical proper-name surfaces as separate mention nodes when their source spans differ",()=>{
  const text="Mara greeted Mara";
  const predicateStart=text.indexOf("greeted");
  const secondStart=text.lastIndexOf("Mara");
  const predicate={
    text:"greeted",lemma:"greet",upos:"VERB",
    startUtf16:predicateStart,endUtf16:predicateStart+"greeted".length
  };
  const evidence={
    evidenceId:"two-mara-mentions",
    engine:"linguistic-specialist",
    engineVersion:"test-specialist@1",
    languageTag:"en",
    layer:"semantic-relations",
    status:"candidate",
    span:{start:0,end:text.length},
    payload:{status:"complete",candidates:[{
      frameId:"GREET_TWO_PARTICIPANTS",
      frameLabel:"one participant greets another participant",
      relations:[
        {semanticRole:"agent",supported:true,predicate,argument:{
          text:"Mara",lemma:"Mara",upos:"PROPN",startUtf16:0,endUtf16:4,
          morphologyStatus:"not-supplied"
        }},
        {semanticRole:"patient",supported:true,predicate,argument:{
          text:"Mara",lemma:"Mara",upos:"PROPN",startUtf16:secondStart,endUtf16:secondStart+4,
          morphologyStatus:"not-supplied"
        }}
      ]
    }]},
    scoreMeaning:"test-only frame",
    sourceKind:"project-owned",
    provenance:["fixture:repeated-name-spans"]
  };
  const extraction=extractRuntime30NarrativeCandidates(text,"en",[{
    engine:"linguistic-specialist",
    engineVersion:"test-specialist@1",
    diagnostics:[],
    evidence:[evidence]
  }]);
  const state=buildRuntime30NarrativeCandidateState("repeated-name-story",text,"en",extraction);
  assert.equal(state.characters.length,2);
  assert.deepEqual(state.characters.map(item=>item.id),["mention-0-4","mention-"+secondStart+"-"+(secondStart+4)]);
  assert.deepEqual(state.characters.map(item=>item.aliases),[["Mara"],["Mara"]]);
  assert.deepEqual(state.characters.map(item=>item.identityStatus),["mention-only","mention-only"]);
  assert.deepEqual(state.characters.map(item=>item.mentions[0].quote),["Mara","Mara"]);
});
