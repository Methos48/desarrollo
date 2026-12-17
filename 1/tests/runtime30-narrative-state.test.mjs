import test from "node:test";
import assert from "node:assert/strict";
import {
  buildRuntime30NarrativeState,
  answerRuntime30NarrativeQuestion
} from "../dist/runtime30-narrative-state.js";

const text = "Mira hid the key. Tomas found it. He opened the gate.";
const ev = (quote, id) => {
  const startUtf16 = text.indexOf(quote);
  return {startUtf16,endUtf16:startUtf16+quote.length,quote,evidenceId:id,engine:"test-extractor",provenance:["fixture:story-1"]};
};
const story = () => ({
  storyId:"story-1",languageTag:"en",text,
  characters:[
    {id:"mira",aliases:["Mira"],mentions:[ev("Mira","mira-mention")]},
    {id:"tomas",aliases:["Tomas","He"],mentions:[ev("Tomas","tomas-mention"),ev("He","he-mention")]}
  ],
  events:[
    {id:"hide",predicate:"hid the key",participants:["mira"],timeIndex:1,status:"supported",evidence:[ev("Mira hid the key","hide-evidence")]},
    {id:"find",predicate:"found the key",participants:["tomas"],timeIndex:2,status:"supported",evidence:[ev("Tomas found it","find-evidence")]},
    {id:"open",predicate:"opened the gate",participants:["tomas"],timeIndex:3,status:"supported",evidence:[ev("He opened the gate","open-evidence")]}
  ],
  relations:[
    {id:"hide-before-find",from:"hide",to:"find",kind:"before",status:"supported",evidence:[ev("Mira hid the key","time-1")]},
    {id:"find-causes-open",from:"find",to:"open",kind:"causes",status:"supported",evidence:[ev("He opened the gate","cause-1")]}
  ]
});

test("assembles a multi-event story graph and preserves cross-paragraph character identity links",()=>{
  const state=buildRuntime30NarrativeState(story());
  assert.deepEqual(state.chronologicalEventIds,["hide","find","open"]);
  assert.equal(state.characters[1].mentions.length,2);
  assert.equal(state.coverage.supportedEvents,3);
  assert.equal(state.coverage.evidenceCount,8);
});

test("answers causal questions only from supported causal edges and cites source evidence",()=>{
  const state=buildRuntime30NarrativeState(story());
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"why",eventId:"open"});
  assert.equal(answer.status,"answered");
  assert.equal(answer.answer,"found the key");
  assert.deepEqual(answer.evidence.map(item=>item.quote),["Tomas found it","He opened the gate"]);
  const unknown=answerRuntime30NarrativeQuestion(state,{kind:"why",eventId:"find"});
  assert.equal(unknown.status,"unknown");
  assert.equal(unknown.answer,null);
});

test("does not promote candidate events into factual answers",()=>{
  const input=story();
  input.events[2]={...input.events[2],status:"candidate"};
  const state=buildRuntime30NarrativeState(input);
  assert.equal(answerRuntime30NarrativeQuestion(state,{kind:"what-happened",eventId:"open"}).status,"unknown");
});

test("detects contradictory chronology rather than silently selecting an order",()=>{
  const input=story();
  input.relations.push({id:"reverse-time",from:"find",to:"hide",kind:"before",status:"supported",evidence:[ev("Tomas found it","reverse-time") ]});
  const state=buildRuntime30NarrativeState(input);
  assert.ok(state.issues.some(issue=>issue.code==="TEMPORAL_CYCLE"));
});

test("rejects fabricated evidence offsets and unknown participant IDs",()=>{
  const badSpan=story();
  badSpan.events[0]={...badSpan.events[0],evidence:[{...ev("Mira hid the key","bad"),startUtf16:1}]};
  assert.throws(()=>buildRuntime30NarrativeState(badSpan),/source-grounded evidence/);
  const badParticipant=story();
  badParticipant.events[0]={...badParticipant.events[0],participants:["ghost"]};
  assert.throws(()=>buildRuntime30NarrativeState(badParticipant),/known participants/);
});

test("keeps contradictory and unresolved assertions in the graph",()=>{
  const input=story();
  input.relations.push({id:"contradiction",from:"hide",to:"open",kind:"contradicts",status:"supported",evidence:[ev("Mira hid the key","contradiction-evidence")]});
  const state=buildRuntime30NarrativeState(input);
  assert.ok(state.issues.some(issue=>issue.code==="EXPLICIT_NARRATIVE_CONTRADICTION"));
  assert.equal(state.relations.length,3);
});

test("normalizes explicit after-relations into the same stable event chronology",()=>{
  const input=story();
  input.relations=[
    {id:"find-after-hide",from:"find",to:"hide",kind:"after",status:"supported",evidence:[ev("Tomas found it","after-evidence")]},
    {id:"open-after-find",from:"open",to:"find",kind:"after",status:"supported",evidence:[ev("He opened the gate","after-evidence-2")]}
  ];
  const state=buildRuntime30NarrativeState(input);
  assert.deepEqual(state.chronologicalEventIds,["hide","find","open"]);
});

test("detects cycles that are expressed with mixed before and after relations",()=>{
  const input=story();
  input.relations=[
    {id:"hide-before-find",from:"hide",to:"find",kind:"before",status:"supported",evidence:[ev("Mira hid the key","mixed-cycle-1")]},
    {id:"hide-after-find",from:"hide",to:"find",kind:"after",status:"supported",evidence:[ev("Tomas found it","mixed-cycle-2")]}
  ];
  const state=buildRuntime30NarrativeState(input);
  assert.ok(state.issues.some(issue=>issue.code==="TEMPORAL_CYCLE"));
  assert.equal(state.chronologicalEventIds.length,3);
});
