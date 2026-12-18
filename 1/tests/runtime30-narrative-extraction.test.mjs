import test from "node:test";
import assert from "node:assert/strict";
import {
  extractRuntime30NarrativeCandidates,
  extractRuntime30NarrativeCandidatesFromResult,
  buildRuntime30NarrativeCandidateState,
  answerRuntime30NarrativeMemoryQuestion,
  resolveRuntime30NarrativeReferences,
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

test("preserves Reflex=Yes from specialist morphology through extraction, graph construction and reference resolution", () => {
  const text = "Mara saw herself.";
  const fixture = response();
  const evidence = fixture.evidence[0];
  evidence.span = {start:0,end:text.length};
  const predicateStart = text.indexOf("saw");
  evidence.payload.candidates[0].relations = [
    {
      semanticRole:"agent",supported:true,status:"syntax-supported",
      predicate:{text:"saw",lemma:"see",upos:"VERB",startUtf16:predicateStart,endUtf16:predicateStart+3},
      argument:{
        text:"Mara",lemma:"Mara",upos:"PROPN",startUtf16:0,endUtf16:4,
        morphologyStatus:"confirmed",
        morphologyAnalyses:[{
          lemma:"Mara",upos:"PROPN",featureBundle:"Gender=Fem|Number=Sing|Person=3",
          features:{Gender:["Fem"],Number:["Sing"],Person:["3"]}
        }]
      }
    },
    {
      semanticRole:"patient",supported:true,status:"syntax-supported",
      predicate:{text:"saw",lemma:"see",upos:"VERB",startUtf16:predicateStart,endUtf16:predicateStart+3},
      argument:{
        text:"herself",lemma:"herself",upos:"PRON",startUtf16:9,endUtf16:16,
        morphologyStatus:"confirmed",
        morphologyAnalyses:[{
          lemma:"herself",upos:"PRON",featureBundle:"Reflex=Yes|Gender=Fem|Number=Sing|Person=3",
          features:{Reflex:["Yes"],Gender:["Fem"],Number:["Sing"],Person:["3"]}
        }]
      }
    }
  ];
  const extraction=extractRuntime30NarrativeCandidates(text,"en",[fixture]);
  assert.equal(extraction.candidates.length,1);
  const extractedPronoun=extraction.candidates[0].arguments.find(item=>item.text==="herself");
  assert.deepEqual(extractedPronoun.morphologyAnalyses[0].features.Reflex,["Yes"]);
  const graph=buildRuntime30NarrativeCandidateState("reflexive-end-to-end",text,"en",extraction);
  const candidate=resolveRuntime30NarrativeReferences(graph).candidates.find(item=>item.expression.text==="herself");
  assert.ok(candidate);
  assert.equal(candidate.status,"candidate");
  assert.deepEqual(candidate.antecedents.map(item=>item.mention.text),["Mara"]);
  assert.equal(candidate.antecedents[0].scope,"same-event");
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
test("preserves causer role through extraction without promoting the cause to a confirmed identity",()=>{
  const engineResponse=response();
  engineResponse.evidence[0].payload.candidates[0].relations[0].semanticRole="causer";
  const extraction=extractRuntime30NarrativeCandidates(source,"en",[engineResponse]);
  const state=buildRuntime30NarrativeCandidateState("story-causer-role",source,"en",extraction);
  assert.equal(state.events[0].arguments[0].role,"causer");
  assert.equal(state.events[0].arguments[0].text,"Mara");
  assert.equal(state.characters[0].identityStatus,"mention-only");
  assert.deepEqual(state.events[0].participants,[]);
});

test("preserves co-agent and co-patient roles through extraction without promoting mention nodes to identities",()=>{
  const engineResponse=response();
  engineResponse.evidence[0].payload.candidates[0].relations[0].semanticRole="co-agent";
  engineResponse.evidence[0].payload.candidates[0].relations[1].semanticRole="co-patient";
  const extraction=extractRuntime30NarrativeCandidates(source,"en",[engineResponse]);
  const state=buildRuntime30NarrativeCandidateState("story-co-roles",source,"en",extraction);
  assert.deepEqual(state.events[0].arguments.map(item=>[item.role,item.text]),[
    ["co-agent","Mara"],["co-patient","gate"]
  ]);
  assert.deepEqual(state.characters.map(item=>[item.aliases[0],item.identityStatus]),[
    ["Mara","mention-only"]
  ]);
  assert.deepEqual(state.events[0].participants,[]);
});

test("splits repeated predicate occurrences and attaches each narrative state to its own event", () => {
  const text = "She wants to hide; he wants to flee";
  const firstStart = text.indexOf("wants");
  const secondStart = text.indexOf("wants", firstStart + 1);
  const firstTo = text.indexOf("to");
  const secondTo = text.indexOf("to", firstTo + 2);
  const hideStart = text.indexOf("hide");
  const fleeStart = text.indexOf("flee");
  const predicate = start => ({
    text: "wants", lemma: "want", upos: "VERB",
    startUtf16: start, endUtf16: start + "wants".length
  });
  const frameEvidence = response();
  const evidence = frameEvidence.evidence[0];
  evidence.span = { start: 0, end: text.length };
  evidence.payload.candidates = [{
    frameId: "WANT_GOAL",
    frameLabel: "a participant wants an action",
    relations: [
      {
        semanticRole: "experiencer", supported: true, status: "syntax-supported",
        predicate: predicate(firstStart),
        argument: { text: "She", lemma: "she", upos: "PRON",
          startUtf16: 0, endUtf16: 3, morphologyStatus: "not-supplied" }
      },
      {
        semanticRole: "goal-content", supported: true, status: "syntax-supported",
        predicate: predicate(firstStart),
        argument: { text: "hide", lemma: "hide", upos: "VERB",
          startUtf16: hideStart, endUtf16: hideStart + "hide".length, morphologyStatus: "not-supplied" }
      },
      {
        semanticRole: "experiencer", supported: true, status: "syntax-supported",
        predicate: predicate(secondStart),
        argument: { text: "he", lemma: "he", upos: "PRON",
          startUtf16: 19, endUtf16: 21, morphologyStatus: "not-supplied" }
      },
      {
        semanticRole: "goal-content", supported: true, status: "syntax-supported",
        predicate: predicate(secondStart),
        argument: { text: "flee", lemma: "flee", upos: "VERB",
          startUtf16: fleeStart, endUtf16: fleeStart + "flee".length, morphologyStatus: "not-supplied" }
      }
    ],
    narrativeStates: [
      {
        predicate: predicate(firstStart),
        attribute: "goal",
        subject: { text: "She", startUtf16: 0, endUtf16: 3 },
        value: { text: "to hide", startUtf16: firstTo, endUtf16: hideStart + "hide".length },
        evidence: { text: "She wants to hide", startUtf16: 0, endUtf16: 17 }
      },
      {
        predicate: predicate(secondStart),
        attribute: "goal",
        subject: { text: "he", startUtf16: 19, endUtf16: 21 },
        value: { text: "to flee", startUtf16: secondTo, endUtf16: fleeStart + "flee".length },
        evidence: { text: text.slice(19), startUtf16: 19, endUtf16: text.length }
      }
    ]
  }];

  const extraction = extractRuntime30NarrativeCandidates(text, "en", [frameEvidence]);
  assert.equal(extraction.candidates.length, 2);
  assert.deepEqual(extraction.candidates.map(item => [
    item.predicateStartUtf16, item.arguments.find(arg => arg.role === "experiencer")?.text,
    item.narrativeStates?.map(state => state.value)
  ]), [
    [firstStart, "She", ["to hide"]],
    [secondStart, "he", ["to flee"]]
  ]);

  const graph = buildRuntime30NarrativeCandidateState("two-goals-one-frame", text, "en", extraction);
  assert.equal(graph.events.length, 2);
  assert.equal(graph.states.length, 2);
  assert.deepEqual(graph.states.map(state => [
    state.value,
    graph.events.find(event => event.id === state.atEventId)?.predicate
  ]), [
    ["to hide", "wants"],
    ["to flee", "wants"]
  ]);
  assert.equal(graph.states.every(state => state.status === "candidate"), true);
  assert.equal(graph.characters.every(character => character.identityStatus === "mention-only"), true);
});

function temporalClauseEvidence(relation="temporal", source="Mara leaves when tides fall") {
  return {
    engine:"linguistic-specialist",engineVersion:"test-specialist@1",
    evidenceId:"specialist:grammatical-relations:temporal:1",
    languageTag:"en",layer:"grammatical-relations",status:"candidate",
    span:{start:0,end:source.length},
    payload:{status:"partial",source:{startUtf16:0,endUtf16:source.length,textLengthUtf16:source.length},
      candidates:[{clauseEvidence:{
        relation,construction:relation==="causal"?"subordinate-causal":"subordinate-temporal",
        clauses:[
          {text:"Mara leaves",role:"main",startUtf16:0,endUtf16:11},
          {text:"when tides fall",role:"subordinate",startUtf16:12,endUtf16:27}
        ],
        connector:{text:"when",role:"subordinating-conjunction",startUtf16:12,endUtf16:16},
        connectorAlignmentStatus:"within-clause",
        provenance:{sourceReference:"project-authored:temporal-en",reviewEvidenceReference:"review:temporal-en",
          reviewerReferences:["reviewer-a","reviewer-b"],reviewedAt:"2026-12-05T00:00:00.000Z",
          resourceSha256:"c".repeat(64)}
      }}]},
    scoreMeaning:"reviewed clause annotation",sourceKind:"project-owned",
    provenance:["runtime:reviewed-syntax:temporal-en"]
  };
}
function temporalEventEvidence(source,predicate,argument,evidenceId) {
  const predicateStart=source.indexOf(predicate);
  const argumentStart=source.indexOf(argument);
  return {
    engine:"linguistic-specialist",engineVersion:"test-specialist@1",diagnostics:[],
    evidence:[{
      evidenceId,engine:"linguistic-specialist",engineVersion:"test-specialist@1",
      languageTag:"en",layer:"semantic-relations",status:"candidate",
      span:{start:0,end:source.length},
      payload:{status:"complete",candidates:[{
        frameId:"TEMPORAL_TEST_FRAME",frameLabel:"source-grounded event",
        relations:[{semanticRole:"agent",supported:true,status:"syntax-supported",
          predicate:{text:predicate,lemma:predicate.toLowerCase(),upos:"VERB",
            startUtf16:predicateStart,endUtf16:predicateStart+predicate.length},
          argument:{text:argument,lemma:argument.toLowerCase(),upos:argument==="Mara"?"PROPN":"NOUN",
            startUtf16:argumentStart,endUtf16:argumentStart+argument.length,morphologyStatus:"not-supplied"}}]
      }]},
      scoreMeaning:"reviewed frame",sourceKind:"project-owned",provenance:["fixture:temporal-event"]
    }]
  };
}

test("links two event candidates through a reviewed temporal clause construction without inventing order",()=>{
  const text="Mara leaves when tides fall";
  const responses=[
    temporalEventEvidence(text,"leaves","Mara","event:leaves"),
    temporalEventEvidence(text,"fall","tides","event:fall"),
    {engine:"linguistic-specialist",engineVersion:"test-specialist@1",diagnostics:[],
      evidence:[{
      ...temporalClauseEvidence(),
      evidenceId:"reviewed-temporal-clause-evidence-".repeat(12)
    }]}
  ];
  const extracted=extractRuntime30NarrativeCandidates(text,"en",responses);
  assert.equal(extracted.candidates.length,2);
  assert.equal(extracted.relations?.length,1);
  const relation=extracted.relations[0];
  assert.equal(relation.kind,"temporal-context");
  assert.ok(relation.id.length<=160,"derived relation IDs must remain inside the graph ID budget");
  assert.equal(relation.status,"candidate");
  assert.equal(relation.from,extracted.candidates[0].id);
  assert.equal(relation.to,extracted.candidates[1].id);
  assert.ok(relation.evidence.some(item=>item.quote==="when"));
  assert.ok(relation.evidence.some(item=>item.provenance.includes("reviewer-a")));
  const state=buildRuntime30NarrativeCandidateState("story-temporal-context",text,"en",extracted);
  assert.equal(state.relations.length,1);
  assert.equal(state.relations[0].status,"candidate");
  assert.equal(state.events.every(item=>item.status==="candidate"),true);
  assert.equal(state.chronologicalEventIds.length,0,
    "temporal-context must not be silently converted into before/after order");
});

test("preserves a reviewed causal-clause link without turning it into a directed cause edge",()=>{
  const text="Because rain fell, the match stopped";
  const causalEvidence={
    ...temporalClauseEvidence("causal",text),
    evidenceId:"reviewed-causal-clause-en"
  };
  causalEvidence.payload.candidates[0].clauseEvidence.clauses=[
    {text:"Because rain fell",role:"subordinate-causal",startUtf16:0,endUtf16:17},
    {text:"the match stopped",role:"main",startUtf16:19,endUtf16:36}
  ];
  causalEvidence.payload.candidates[0].clauseEvidence.connector={
    text:"Because",role:"subordinating-conjunction",startUtf16:0,endUtf16:7
  };
  const extracted=extractRuntime30NarrativeCandidates(text,"en",[
    temporalEventEvidence(text,"fell","rain","event:rain-fell"),
    temporalEventEvidence(text,"stopped","match","event:match-stopped"),
    {engine:"linguistic-specialist",engineVersion:"test-specialist@1",diagnostics:[],
      evidence:[causalEvidence]}
  ]);
  assert.equal(extracted.relations?.length,1);
  assert.equal(extracted.relations[0].kind,"causal-context");
  assert.equal(extracted.relations[0].status,"candidate");
  const state=buildRuntime30NarrativeCandidateState("story-causal-context",text,"en",extracted);
  assert.equal(state.relations[0].kind,"causal-context");
  assert.ok(!state.relations.some(item=>item.kind==="causes"),
    "a clause-level causal label must not be promoted to a directed event cause");
});

test("uses reviewed cause/effect direction to connect candidate events and keeps why-answers provisional",()=>{
  const text="The match stopped because rain fell";
  const causalEvidence={
    ...temporalClauseEvidence("causal",text),
    evidenceId:"reviewed-causal-direction-en"
  };
  const effectClause="The match stopped";
  const causeClause="rain fell";
  // Deliberately put the cause first in the annotation array although it
  // occurs after the effect in the source text; indexes must survive sorting.
  causalEvidence.payload.candidates[0].clauseEvidence.clauses=[
    {text:causeClause,role:"cause",startUtf16:text.indexOf(causeClause),endUtf16:text.indexOf(causeClause)+causeClause.length},
    {text:effectClause,role:"effect",startUtf16:text.indexOf(effectClause),endUtf16:text.indexOf(effectClause)+effectClause.length}
  ];
  causalEvidence.payload.candidates[0].clauseEvidence.connector={
    text:"because",role:"subordinating-conjunction",
    startUtf16:text.indexOf("because"),endUtf16:text.indexOf("because")+"because".length
  };
  causalEvidence.payload.candidates[0].clauseEvidence.causalDirection={
    causeClauseIndex:0,effectClauseIndex:1
  };
  causalEvidence.payload.candidates[0].clauseEvidence.connectorAlignmentStatus="between-clauses";
  causalEvidence.payload.candidates[0].clauseEvidence.connectorClauseIndexes=[1,0];
  const extracted=extractRuntime30NarrativeCandidates(text,"en",[
    temporalEventEvidence(text,"stopped","match","event:match-stopped"),
    temporalEventEvidence(text,"fell","rain","event:rain-fell"),
    {engine:"linguistic-specialist",engineVersion:"test-specialist@1",diagnostics:[],
      evidence:[causalEvidence]}
  ]);
  assert.equal(extracted.relations?.length,1);
  const causeEvent=extracted.candidates.find(item=>item.predicate==="fell");
  const effectEvent=extracted.candidates.find(item=>item.predicate==="stopped");
  const relation=extracted.relations[0];
  assert.ok(causeEvent);
  assert.ok(effectEvent);
  assert.equal(relation.kind,"causes");
  assert.equal(relation.from,causeEvent.id);
  assert.equal(relation.to,effectEvent.id);
  assert.equal(relation.status,"candidate",
    "explicit clause direction is not proof that either event actually occurred");
  assert.ok(relation.evidence.some(item=>item.quote==="because"));
  assert.ok(relation.evidence.some(item=>
    item.provenance.includes("causal-direction:cause-clause:0") &&
    item.provenance.includes("causal-direction:effect-clause:1")
  ));

  const state=buildRuntime30NarrativeCandidateState("story-causal-direction",text,"en",extracted);
  assert.equal(state.relations[0].kind,"causes");
  assert.equal(state.relations[0].from,causeEvent.id);
  assert.equal(state.relations[0].to,effectEvent.id);
  const memory={
    state,
    sourceText:text,
    references:resolveRuntime30NarrativeReferences(state)
  };
  const answer=answerRuntime30NarrativeMemoryQuestion(memory,{
    kind:"why",eventId:effectEvent.id
  });
  assert.equal(answer.status,"ambiguous");
  assert.equal(answer.answer,null);
  assert.ok(answer.evidence.some(item=>item.evidenceId.includes("causal-clause:0:clause:0")));
  assert.match(answer.explanation,/Candidate or disputed causal evidence/);
});

test("abstains when an explicitly directed causal connector is geometrically inside one clause",()=>{
  const text="The match stopped because rain fell";
  const causalEvidence={
    ...temporalClauseEvidence("causal",text),
    evidenceId:"misaligned-causal-connector-en"
  };
  const causeClause="rain fell";
  const effectClause="The match stopped because";
  causalEvidence.payload.candidates[0].clauseEvidence.clauses=[
    {text:causeClause,role:"cause",startUtf16:text.indexOf(causeClause),endUtf16:text.indexOf(causeClause)+causeClause.length},
    {text:effectClause,role:"effect",startUtf16:text.indexOf(effectClause),endUtf16:text.indexOf(effectClause)+effectClause.length}
  ];
  causalEvidence.payload.candidates[0].clauseEvidence.connector={
    text:"because",role:"subordinating-conjunction",
    startUtf16:text.indexOf("because"),endUtf16:text.indexOf("because")+"because".length
  };
  causalEvidence.payload.candidates[0].clauseEvidence.connectorAlignmentStatus="within-clause";
  causalEvidence.payload.candidates[0].clauseEvidence.connectorClauseIndexes=[1];
  causalEvidence.payload.candidates[0].clauseEvidence.causalDirection={
    causeClauseIndex:0,effectClauseIndex:1
  };
  const extracted=extractRuntime30NarrativeCandidates(text,"en",[
    temporalEventEvidence(text,"stopped","match","event:match-stopped-misaligned"),
    temporalEventEvidence(text,"fell","rain","event:rain-fell-misaligned"),
    {engine:"linguistic-specialist",engineVersion:"test-specialist@1",diagnostics:[],
      evidence:[causalEvidence]}
  ]);
  assert.equal(extracted.relations?.length,0);
  assert.ok(extracted.abstentions.some(item=>
    item.startsWith("causal-clause-connector-not-between-cause-and-effect:")
  ));
});

test("abstains when reviewed causal direction metadata is malformed",()=>{
  const text="Because rain fell, the match stopped";
  const causalEvidence={
    ...temporalClauseEvidence("causal",text),
    evidenceId:"invalid-causal-direction-en"
  };
  causalEvidence.payload.candidates[0].clauseEvidence.clauses=[
    {text:"Because rain fell",role:"cause",startUtf16:0,endUtf16:17},
    {text:"the match stopped",role:"effect",startUtf16:19,endUtf16:36}
  ];
  causalEvidence.payload.candidates[0].clauseEvidence.connector={
    text:"Because",role:"subordinating-conjunction",startUtf16:0,endUtf16:7
  };
  causalEvidence.payload.candidates[0].clauseEvidence.causalDirection={
    causeClauseIndex:0,effectClauseIndex:0
  };
  const extracted=extractRuntime30NarrativeCandidates(text,"en",[
    temporalEventEvidence(text,"fell","rain","event:rain-fell-invalid"),
    temporalEventEvidence(text,"stopped","match","event:match-stopped-invalid"),
    {engine:"linguistic-specialist",engineVersion:"test-specialist@1",diagnostics:[],
      evidence:[causalEvidence]}
  ]);
  assert.equal(extracted.relations?.length,0);
  assert.ok(extracted.abstentions.some(item=>
    item.startsWith("causal-clause-direction-invalid:")
  ));
});

test("abstains when a temporal clause contains more than one possible event candidate",()=>{
  const text="Mara leaves when tides fall";
  const extracted=extractRuntime30NarrativeCandidates(text,"en",[
    temporalEventEvidence(text,"leaves","Mara","event:leaves"),
    temporalEventEvidence(text,"fall","tides","event:fall"),
    temporalEventEvidence(text,"leaves","Mara","event:leaves-duplicate"),
    {engine:"linguistic-specialist",engineVersion:"test-specialist@1",diagnostics:[],
      evidence:[temporalClauseEvidence()]}
  ]);
  assert.equal(extracted.relations?.length,0);
  assert.ok(extracted.abstentions.some(item=>item.startsWith("temporal-clause-event-mapping-not-unique:")));
});

test("rejects temporal clause spans that do not reproduce their exact source text",()=>{
  const text="Mara leaves when tides fall";
  const bad=temporalClauseEvidence();
  bad.payload.candidates[0].clauseEvidence.clauses[1].text="tides rise";
  const extracted=extractRuntime30NarrativeCandidates(text,"en",[
    temporalEventEvidence(text,"leaves","Mara","event:leaves"),
    temporalEventEvidence(text,"fall","tides","event:fall"),
    {engine:"linguistic-specialist",engineVersion:"test-specialist@1",diagnostics:[],evidence:[bad]}
  ]);
  assert.equal(extracted.relations?.length,0);
  assert.ok(extracted.abstentions.some(item=>item.startsWith("temporal-clause-source-span-mismatch:")));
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


test("projects explicit specialist narrative-state assertions only when participant and statement spans are exact", () => {
  const text = "Mara wants to hide the key.";
  const predicateStart = text.indexOf("wants");
  const subjectStart = text.indexOf("Mara");
  const valueStart = text.indexOf("to hide the key");
  const fixture = response();
  const evidence = fixture.evidence[0];
  evidence.span = { start: 0, end: text.length };
  evidence.payload.candidates[0].relations = [{
    semanticRole: "agent",
    supported: true,
    status: "syntax-supported",
    predicate: {
      text: "wants",
      lemma: "want",
      upos: "VERB",
      startUtf16: predicateStart,
      endUtf16: predicateStart + "wants".length,
    },
    argument: {
      text: "Mara",
      lemma: "Mara",
      upos: "PROPN",
      startUtf16: subjectStart,
      endUtf16: subjectStart + "Mara".length,
      morphologyStatus: "not-supplied",
    },
  }];
  evidence.payload.candidates[0].narrativeStates = [{
    predicate: {
      text: "wants", lemma: "want", upos: "VERB",
      startUtf16: predicateStart, endUtf16: predicateStart + "wants".length,
    },
    subject: {
      text: "Mara",
      startUtf16: subjectStart,
      endUtf16: subjectStart + "Mara".length,
    },
    attribute: "goal",
    value: {
      text: "to hide the key",
      startUtf16: valueStart,
      endUtf16: valueStart + "to hide the key".length,
    },
    evidence: { startUtf16: 0, endUtf16: text.length },
  }];

  const extraction = extractRuntime30NarrativeCandidates(text, "en", [fixture]);
  assert.equal(extraction.candidates.length, 1);
  assert.equal(extraction.candidates[0].narrativeStates.length, 1);
  assert.equal(extraction.candidates[0].narrativeStates[0].attribute, "goal");
  assert.equal(extraction.candidates[0].narrativeStates[0].value, "to hide the key");
  assert.equal(extraction.candidates[0].status, "candidate");

  const graph = buildRuntime30NarrativeCandidateState("state-candidate-story", text, "en", extraction);
  assert.equal(graph.characters.length, 1);
  assert.equal(graph.characters[0].identityStatus, "mention-only");
  assert.equal(graph.states.length, 1);
  assert.equal(graph.states[0].characterId, "mention-0-4");
  assert.equal(graph.states[0].attribute, "goal");
  assert.equal(graph.states[0].value, "to hide the key");
  assert.equal(graph.states[0].status, "candidate");
  assert.equal(graph.states[0].atEventId, graph.events[0].id);
  assert.equal(graph.states[0].evidence[0].quote, text);
});

test("retains an explicit goal attached to a pronoun as a mention-only state hypothesis", () => {
  const text = "She wants to hide the key.";
  const predicateStart = text.indexOf("wants");
  const subjectStart = text.indexOf("She");
  const valueStart = text.indexOf("to hide the key");
  const fixture = response();
  const evidence = fixture.evidence[0];
  evidence.span = { start: 0, end: text.length };
  evidence.payload.candidates[0].relations = [{
    semanticRole: "experiencer",
    supported: true,
    status: "syntax-supported",
    predicate: {
      text: "wants",
      lemma: "want",
      upos: "VERB",
      startUtf16: predicateStart,
      endUtf16: predicateStart + "wants".length,
    },
    argument: {
      text: "She",
      lemma: "she",
      upos: "PRON",
      startUtf16: subjectStart,
      endUtf16: subjectStart + "She".length,
      morphologyStatus: "confirmed",
      morphologyAnalyses: [{
        lemma: "she",
        upos: "PRON",
        featureBundle: "Person=3|Number=Sing|Gender=Fem",
        features: { Person: ["3"], Number: ["Sing"], Gender: ["Fem"] },
      }],
    },
  }];
  evidence.payload.candidates[0].narrativeStates = [{
    predicate: {
      text: "wants", lemma: "want", upos: "VERB",
      startUtf16: predicateStart, endUtf16: predicateStart + "wants".length,
    },
    subject: { text: "She", startUtf16: subjectStart, endUtf16: subjectStart + 3 },
    attribute: "goal",
    value: {
      text: "to hide the key",
      startUtf16: valueStart,
      endUtf16: valueStart + "to hide the key".length,
    },
    evidence: { startUtf16: 0, endUtf16: text.length },
  }];

  const extraction = extractRuntime30NarrativeCandidates(text, "en", [fixture]);
  assert.equal(extraction.candidates.length, 1);
  assert.equal(extraction.candidates[0].narrativeStates.length, 1);
  assert.equal(extraction.candidates[0].narrativeStates[0].participantQuote, "She");
  assert.equal(extraction.candidates[0].narrativeStates[0].attribute, "goal");
  const graph = buildRuntime30NarrativeCandidateState("pronoun-goal-story", text, "en", extraction);
  assert.equal(graph.characters.length, 1);
  assert.equal(graph.characters[0].aliases[0], "She");
  assert.equal(graph.characters[0].identityStatus, "mention-only");
  assert.equal(graph.characters[0].mentions[0].quote, "She");
  assert.equal(graph.states.length, 1);
  assert.equal(graph.states[0].characterId, "mention-0-3");
  assert.equal(graph.states[0].attribute, "goal");
  assert.equal(graph.states[0].value, "to hide the key");
  assert.equal(graph.states[0].status, "candidate");
});

test("abstains from narrative-state assertions whose evidence does not quote the participant and state value", () => {
  const text = "Mara wants to hide the key.";
  const predicateStart = text.indexOf("wants");
  const subjectStart = text.indexOf("Mara");
  const valueStart = text.indexOf("to hide the key");
  const fixture = response();
  const evidence = fixture.evidence[0];
  evidence.span = { start: 0, end: text.length };
  evidence.payload.candidates[0].relations = [{
    semanticRole: "agent",
    supported: true,
    status: "syntax-supported",
    predicate: {
      text: "wants", lemma: "want", upos: "VERB",
      startUtf16: predicateStart, endUtf16: predicateStart + 5,
    },
    argument: {
      text: "Mara", lemma: "Mara", upos: "PROPN",
      startUtf16: subjectStart, endUtf16: subjectStart + 4,
    },
  }];
  evidence.payload.candidates[0].narrativeStates = [{
    predicate: {
      text: "wants", lemma: "want", upos: "VERB",
      startUtf16: predicateStart, endUtf16: predicateStart + "wants".length,
    },
    subject: { text: "Mara", startUtf16: subjectStart, endUtf16: subjectStart + 4 },
    attribute: "goal",
    value: {
      text: "to hide the key",
      startUtf16: valueStart,
      endUtf16: valueStart + "to hide the key".length,
    },
    evidence: { startUtf16: valueStart, endUtf16: text.length },
  }];
  const extraction = extractRuntime30NarrativeCandidates(text, "en", [fixture]);
  assert.equal(extraction.candidates.length, 1);
  assert.equal(extraction.candidates[0].narrativeStates, undefined);
  assert.ok(extraction.abstentions.some(item => item.startsWith("narrative-state-source-span-mismatch:")));
  const graph = buildRuntime30NarrativeCandidateState("invalid-state-story", text, "en", extraction);
  assert.equal(graph.states.length, 0);
});
