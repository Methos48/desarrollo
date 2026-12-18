import test from "node:test";
import assert from "node:assert/strict";
import {
  buildRuntime30NarrativeState,
  extendRuntime30NarrativeState,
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

test("reconstructs a character goal trajectory only from chronologically ordered supported state evidence", () => {
  const input = story();
  input.states = [
    {characterId:"mira",attribute:"goal",value:"keep the key hidden",atEventId:"hide",status:"supported",evidence:[ev("Mira hid the key","goal-hidden-evidence")]},
    {characterId:"mira",attribute:"goal",value:"protect the key",atEventId:"find",status:"supported",evidence:[ev("Tomas found it","goal-protect-evidence")]},
    {characterId:"mira",attribute:"trust",value:"suspicious",atEventId:"open",status:"supported",evidence:[ev("He opened the gate","trust-suspicious-evidence")]},
  ];
  const state = buildRuntime30NarrativeState(input);
  const answer = answerRuntime30NarrativeQuestion(state, {
    kind:"character-trajectory",eventId:"open",characterId:"mira",attribute:"goal"
  });
  assert.equal(answer.status,"answered");
  assert.equal(answer.answer,
    "mira — goal: keep the key hidden (at hid the key) → protect the key (at found the key)");
  assert.ok(answer.evidence.some(item=>item.evidenceId==="goal-hidden-evidence"));
  assert.ok(answer.evidence.some(item=>item.evidenceId==="goal-protect-evidence"));
  assert.match(answer.explanation,/not inferred mental states/i);
});


test("reconstructs long character trajectories through the accredited chronology index", () => {
  const eventCount = 240;
  const clauses = Array.from({length:eventCount},(_,index)=>
    "Mira changed state " + String(index).padStart(3,"0") + "."
  );
  const source = clauses.join(" ");
  const spans = new Map();
  let cursor = 0;
  for (let index=0;index<clauses.length;index++) {
    const quote = clauses[index];
    const startUtf16 = cursor;
    spans.set(index,{
      startUtf16,
      endUtf16:startUtf16+quote.length,
      quote,
      evidenceId:"long-trajectory-event-"+index,
      engine:"reviewed-test-fixture",
      provenance:["fixture:long-trajectory-chronology"]
    });
    cursor += quote.length + 1;
  }
  const mentionStart = clauses[0].indexOf("Mira");
  const firstSpan = spans.get(0);
  const mention = {
    ...firstSpan,
    startUtf16:firstSpan.startUtf16+mentionStart,
    endUtf16:firstSpan.startUtf16+mentionStart+4,
    quote:"Mira",
    evidenceId:"long-trajectory-character-mention"
  };
  const events = clauses.map((clause,index)=>({
    id:"event-"+index,
    predicate:"changed state "+String(index).padStart(3,"0"),
    participants:["mira"],
    timeIndex:index,
    status:"supported",
    evidence:[spans.get(index)]
  }));
  const states = clauses.map((clause,index)=>({
    characterId:"mira",
    attribute:"goal",
    value:"goal-"+String(index).padStart(3,"0"),
    atEventId:"event-"+index,
    status:"supported",
    evidence:[spans.get(index)]
  }));
  const state = buildRuntime30NarrativeState({
    storyId:"long-character-trajectory",
    languageTag:"en",
    text:source,
    characters:[{
      id:"mira",
      aliases:["Mira"],
      identityStatus:"confirmed",
      mentions:[mention]
    }],
    events,
    relations:[],
    states
  });
  assert.equal(state.chronologicalEventIds.length,eventCount);
  const answer = answerRuntime30NarrativeQuestion(state,{
    kind:"character-trajectory",
    eventId:"event-"+(eventCount-1),
    characterId:"mira",
    attribute:"goal"
  });
  assert.equal(answer.status,"answered");
  assert.ok(answer.answer.startsWith("mira — goal: goal-000"));
  assert.ok(answer.answer.endsWith("goal-239 (at changed state 239)"));
  assert.ok(answer.evidence.some(item=>item.evidenceId==="long-trajectory-event-0"));
  assert.ok(answer.evidence.some(item=>item.evidenceId==="long-trajectory-event-239"));
});

test("withholds a character trajectory when state changes cannot be chronologically compared", () => {
  const input = story();
  input.events = input.events.map(item=>({...item,timeIndex:undefined}));
  input.relations = input.relations.filter(item=>item.id==="hide-before-find");
  input.states = [
    {characterId:"mira",attribute:"goal",value:"hide key",atEventId:"hide",status:"supported",evidence:[ev("Mira hid the key","goal-first-evidence")]},
    {characterId:"mira",attribute:"goal",value:"protect key",atEventId:"open",status:"supported",evidence:[ev("He opened the gate","goal-second-evidence")]},
  ];
  const state = buildRuntime30NarrativeState(input);
  const answer = answerRuntime30NarrativeQuestion(state, {
    kind:"character-trajectory",eventId:"open",characterId:"mira",attribute:"goal"
  });
  assert.equal(answer.status,"unknown");
  assert.equal(answer.answer,null);
  assert.match(answer.explanation,/temporally incomparable/i);
  assert.ok(answer.evidence.some(item=>item.evidenceId==="goal-first-evidence"));
  assert.ok(answer.evidence.some(item=>item.evidenceId==="goal-second-evidence"));
});

test("surfaces candidate goal changes as ambiguous rather than factual character development", () => {
  const input = story();
  input.states = [
    {characterId:"mira",attribute:"goal",value:"protect Tomas",atEventId:"find",status:"candidate",evidence:[ev("Tomas found it","candidate-goal-evidence")]},
  ];
  const state = buildRuntime30NarrativeState(input);
  const answer = answerRuntime30NarrativeQuestion(state, {
    kind:"character-trajectory",eventId:"open",characterId:"mira",attribute:"goal"
  });
  assert.equal(answer.status,"ambiguous");
  assert.equal(answer.answer,null);
  assert.match(answer.explanation,/candidate/i);
  assert.ok(answer.evidence.some(item=>item.evidenceId==="candidate-goal-evidence"));
});

test("returns ambiguous when two supported goal values conflict at the same narrative point", () => {
  const input = story();
  input.states = [
    {characterId:"mira",attribute:"goal",value:"protect Tomas",atEventId:"open",status:"supported",evidence:[ev("He opened the gate","goal-protect-evidence")]},
    {characterId:"mira",attribute:"goal",value:"hide the key",atEventId:"open",status:"supported",evidence:[ev("He opened the gate","goal-hide-evidence")]},
  ];
  const state = buildRuntime30NarrativeState(input);
  const answer = answerRuntime30NarrativeQuestion(state, {
    kind:"character-trajectory",eventId:"open",characterId:"mira",attribute:"goal"
  });
  assert.equal(answer.status,"ambiguous");
  assert.equal(answer.answer,null);
  assert.ok(answer.evidence.some(item=>item.evidenceId==="goal-protect-evidence"));
  assert.ok(answer.evidence.some(item=>item.evidenceId==="goal-hide-evidence"));
});

test("answers character-state questions using the latest supported state before an event",()=>{
  const input=story();
  input.states=[
    {characterId:"tomas",attribute:"trust",value:"distrustful",atEventId:"find",status:"supported",evidence:[ev("Tomas found it","trust-before")]},
    {characterId:"tomas",attribute:"trust",value:"trusting",atEventId:"open",status:"supported",evidence:[ev("He opened the gate","trust-after")]}
  ];
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"character-state",eventId:"open",characterId:"tomas"});
  assert.equal(answer.status,"answered");
  assert.equal(answer.answer,"tomas: trust=trusting");
  assert.deepEqual(answer.evidence.map(item=>item.evidenceId),["open-evidence","trust-after"]);
});

test("does not infer character-state chronology from event input order alone",()=>{
  const input=story();
  input.events=input.events.map(item=>({...item,timeIndex:undefined}));
  input.states=[
    {characterId:"tomas",attribute:"trust",value:"trusting",atEventId:"find",status:"supported",evidence:[ev("Tomas found it","unordered-trust")]}
  ];
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"character-state",eventId:"open",characterId:"tomas"});
  assert.equal(answer.status,"unknown");
  assert.equal(answer.answer,null);
  assert.match(answer.explanation,/cannot be ordered/i);
});

test("uses explicit before/after evidence to resolve character state without numeric time indices",()=>{
  const input=story();
  input.events=input.events.map(item=>({...item,timeIndex:undefined}));
  input.relations.push({
    id:"find-before-open",from:"find",to:"open",kind:"before",status:"supported",
    evidence:[ev("Tomas found it","find-before-open-evidence")]
  });
  input.states=[
    {characterId:"tomas",attribute:"trust",value:"trusting",atEventId:"find",status:"supported",evidence:[ev("Tomas found it","ordered-trust")]}
  ];
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"character-state",eventId:"open",characterId:"tomas"});
  assert.equal(answer.status,"answered");
  assert.equal(answer.answer,"tomas: trust=trusting");
  assert.ok(answer.evidence.some(item=>item.evidenceId==="ordered-trust"));
  assert.ok(answer.evidence.some(item=>item.evidenceId==="find-before-open-evidence"),
    "the temporal relation used to order the state must remain in the answer evidence");
});

test("does not choose a latest state when two assertions are temporally incomparable",()=>{
  const input=story();
  input.events=input.events.map(item=>({...item,timeIndex:undefined}));
  input.relations=input.relations.filter(item=>item.id!=="hide-before-find");
  input.states=[
    {characterId:"tomas",attribute:"trust",value:"trusting",atEventId:"find",status:"supported",evidence:[ev("Tomas found it","trust-first")]}
  ];
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"character-state",eventId:"open",characterId:"tomas"});
  assert.equal(answer.status,"unknown");
  assert.equal(answer.answer,null);
});

test("preserves candidate character-state assertions as ambiguous when they may affect the requested state",()=>{
  const input=story();
  input.states=[
    {characterId:"tomas",attribute:"trust",value:"trusting",atEventId:"find",status:"candidate",evidence:[ev("Tomas found it","candidate-trust")]}
  ];
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"character-state",eventId:"open",characterId:"tomas"});
  assert.equal(answer.status,"ambiguous");
  assert.equal(answer.answer,null);
  assert.ok(answer.evidence.some(item=>item.evidenceId==="candidate-trust"));
  assert.match(answer.explanation,/unresolved hypothesis/i);
});

test("returns ambiguous for conflicting latest supported character states",()=>{
  const input=story();
  input.states=[
    {characterId:"tomas",attribute:"trust",value:"trusting",atEventId:"open",status:"supported",evidence:[ev("He opened the gate","trust-one")]},
    {characterId:"tomas",attribute:"trust",value:"distrustful",atEventId:"open",status:"supported",evidence:[ev("He opened the gate","trust-two")]}
  ];
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"character-state",eventId:"open",characterId:"tomas"});
  assert.equal(answer.status,"ambiguous");
  assert.equal(answer.answer,null);
});

test("counts semantic argument evidence in narrative coverage",()=>{
  const input=story();
  input.events[2]={
    ...input.events[2],
    arguments:[{role:"agent",text:"He",evidence:[ev("He","counted-argument")]}]
  };
  const state=buildRuntime30NarrativeState(input);
  assert.equal(state.coverage.evidenceCount,9);
});

test("does not treat location or other adjunct roles as character participants",()=>{
  const input=story();
  input.events[2]={
    ...input.events[2],participants:[],
    arguments:[{role:"location",text:"He",evidence:[ev("He","location-argument")]}]
  };
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"who-participated",eventId:"open"});
  assert.equal(answer.status,"unknown");
  assert.equal(answer.answer,null);
});

test("resolves a semantic event argument to a character only with a unique source-mentioned identity",()=>{
  const input=story();
  input.events[2]={
    ...input.events[2],participants:[],
    arguments:[{role:"agent",text:"He",evidence:[ev("He","agent-he")]}]
  };
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"who-participated",eventId:"open"});
  assert.equal(answer.status,"answered");
  assert.equal(answer.answer,"tomas");
  assert.ok(answer.evidence.some(item=>item.evidenceId==="he-mention"));
  assert.ok(answer.evidence.some(item=>item.evidenceId==="agent-he"));
  assert.ok(answer.evidence.some(item=>item.evidenceId==="he-mention"),
    "the exact event-local character mention must be included in the participant evidence");
});

for (const role of ["co-agent","co-patient","causer"]) {
  test(`includes ${role} arguments in the final who-participated answer`,()=>{
    const input=story();
    input.events[2]={
      ...input.events[2],participants:[],
      arguments:[{role,text:"He",evidence:[ev("He",`${role}-he`)]}]
    };
    const state=buildRuntime30NarrativeState(input);
    const answer=answerRuntime30NarrativeQuestion(state,{kind:"who-participated",eventId:"open"});
    assert.equal(answer.status,"answered");
    assert.equal(answer.answer,"tomas");
    assert.ok(answer.evidence.some(item=>item.evidenceId===`${role}-he`));
    assert.ok(answer.evidence.some(item=>item.evidenceId==="he-mention"));
  });
}

test("does not accept a declared participant without an event-local source-grounded mention",()=>{
  const input=story();
  input.events[2]={
    ...input.events[2],
    evidence:[ev("Mira hid the key","unrelated-event-evidence")]
  };
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"who-participated",eventId:"open"});
  assert.equal(answer.status,"ambiguous");
  assert.equal(answer.answer,null);
  assert.match(answer.explanation,/lacks an event-local source-grounded mention/i);
});

test("does not return a partial participant list when a participant argument has no exact character identity",()=>{
  const input=story();
  const extendedText=text+" They celebrated.";
  const startUtf16=extendedText.indexOf("They");
  input.text=extendedText;
  input.events[2]={
    ...input.events[2],
    arguments:[{
      role:"recipient",text:"They",
      evidence:[{
        startUtf16,endUtf16:startUtf16+"They".length,quote:"They",
        evidenceId:"unlinked-recipient-argument",
        engine:"test-extractor",provenance:["fixture:unlinked-participant"]
      }]
    }]
  };
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"who-participated",eventId:"open"});
  assert.equal(answer.status,"ambiguous");
  assert.equal(answer.answer,null);
  assert.ok(answer.evidence.some(item=>item.evidenceId==="unlinked-recipient-argument"));
});

for (const role of ["co-agent","co-patient"]) {
  test("does not omit an unresolved " + role + " argument from who-participated",()=>{
    const input=story();
    const extendedText=text+" They celebrated."; 
    const startUtf16=extendedText.indexOf("They");
    input.text=extendedText;
    input.events[2]={
      ...input.events[2],
      arguments:[{
        role,text:"They",
        evidence:[{
          startUtf16,endUtf16:startUtf16+"They".length,quote:"They",
          evidenceId:"unlinked-"+role,
          engine:"test-extractor",provenance:["fixture:unlinked-participant"]
        }]
      }]
    };
    const state=buildRuntime30NarrativeState(input);
    const answer=answerRuntime30NarrativeQuestion(state,{kind:"who-participated",eventId:"open"});
    assert.equal(answer.status,"ambiguous");
    assert.equal(answer.answer,null);
    assert.ok(answer.evidence.some(item=>item.evidenceId==="unlinked-"+role));
  });
}
test("does not accept an event participant when the exact source mention maps to multiple character identities",()=>{
  const input=story();
  input.characters.push({
    id:"other-he",aliases:["He"],mentions:[ev("He","other-he-mention")]
  });
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"who-participated",eventId:"open"});
  assert.equal(answer.status,"ambiguous");
  assert.equal(answer.answer,null);
  assert.ok(answer.evidence.some(item=>item.evidenceId==="he-mention"));
  assert.ok(answer.evidence.some(item=>item.evidenceId==="other-he-mention"));
});

test("does not guess character identity when an argument surface is shared by two characters",()=>{
  const input=story();
  input.characters.push({id:"other-tomas",aliases:["Tomas"],mentions:[ev("Tomas","other-tomas-mention")]});
  input.events[1]={
    ...input.events[1],participants:[],
    arguments:[{role:"agent",text:"Tomas",evidence:[ev("Tomas","agent-tomas")]}]
  };
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"who-participated",eventId:"find"});
  assert.equal(answer.status,"ambiguous");
  assert.equal(answer.answer,null);
});

test("answers causal questions only from supported causal edges and cites source evidence",()=>{
  const state=buildRuntime30NarrativeState(story());
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"why",eventId:"open"});
  assert.equal(answer.status,"answered");
  assert.equal(answer.answer,"found the key —causes→ opened the gate");
  assert.deepEqual(answer.evidence.map(item=>item.quote),["Tomas found it","He opened the gate","He opened the gate"]);
  assert.ok(answer.evidence.some(item=>item.evidenceId==="cause-1"),
    "the causal relation itself must remain cited, even when its span overlaps the target event");
  const unknown=answerRuntime30NarrativeQuestion(state,{kind:"why",eventId:"find"});
  assert.equal(unknown.status,"unknown");
  assert.equal(unknown.answer,null);
});

test("traces a multi-step supported causal chain and cites every event and edge",()=>{
  const input=story();
  input.events.push({id:"escape",predicate:"escaped",participants:["tomas"],timeIndex:4,status:"supported",evidence:[ev("He opened the gate","escape-event")]});
  input.relations.push(
    {id:"hide-causes-find",from:"hide",to:"find",kind:"causes",status:"supported",evidence:[ev("hid the key","hide-cause-link")]},
    {id:"open-enables-escape",from:"open",to:"escape",kind:"causes",status:"supported",evidence:[ev("opened the gate","escape-link")]}
  );
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"why",eventId:"escape"});
  assert.equal(answer.status,"answered");
  assert.equal(answer.answer,"hid the key —causes→ found the key —causes→ opened the gate —causes→ escaped");
  assert.deepEqual(new Set(answer.evidence.map(item=>item.evidenceId)).size,7);
});

test("returns unknown rather than inventing a causal explanation when a cycle exists",()=>{
  const input=story();
  input.relations.push({id:"open-causes-find-cycle",from:"open",to:"find",kind:"causes",status:"supported",evidence:[ev("opened the gate","cycle-link")]});
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"why",eventId:"open"});
  assert.equal(answer.status,"unknown");
  assert.equal(answer.answer,null);
  assert.match(answer.explanation,/cycle/i);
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
  assert.deepEqual(state.chronologicalEventIds,[],
    "a cyclic temporal graph must not expose an arbitrary linear ordering");
  const when=answerRuntime30NarrativeQuestion(state,{kind:"when",eventId:"hide"});
  assert.equal(when.status,"ambiguous");
  assert.equal(when.answer,null);
});

test("isolates the actual temporal cycle from downstream events",()=>{
  const input=story();
  input.relations=[
    {id:"hide-before-find",from:"hide",to:"find",kind:"before",status:"supported",evidence:[ev("Mira hid the key","cycle-edge-1")]},
    {id:"find-before-hide",from:"hide",to:"find",kind:"after",status:"supported",evidence:[ev("Tomas found it","cycle-edge-2")]},
    {id:"find-before-open",from:"find",to:"open",kind:"before",status:"supported",evidence:[ev("He opened the gate","cycle-exit-edge")]}
  ];
  const state=buildRuntime30NarrativeState(input);
  const cycle=state.issues.find(issue=>issue.code==="TEMPORAL_CYCLE");
  assert.ok(cycle);
  assert.deepEqual(new Set(cycle.subjectIds),new Set(["hide","find"]));
  assert.ok(!cycle.subjectIds.includes("open"),
    "an event downstream from a cycle must not be mislabeled as a cycle member");
  assert.deepEqual(state.chronologicalEventIds,[],
    "a cycle still prevents publication of a complete linear chronology");
  const inside=answerRuntime30NarrativeQuestion(state,{kind:"when",eventId:"hide"});
  assert.equal(inside.status,"ambiguous");
  assert.equal(inside.answer,null);
  const downstream=answerRuntime30NarrativeQuestion(state,{kind:"when",eventId:"open"});
  assert.equal(downstream.status,"answered");
  assert.match(downstream.answer,/after unresolved temporal component/);
  assert.match(downstream.answer,/found the key/);
  assert.ok(downstream.evidence.some(item=>item.evidenceId==="cycle-exit-edge"));
  assert.ok(downstream.evidence.some(item=>item.evidenceId==="cycle-edge-1"));
  assert.ok(downstream.evidence.some(item=>item.evidenceId==="cycle-edge-2"),
    "an unresolved temporal component must cite every internal cycle edge as well as its path to the target");
});

test("uses a transitive stable tie-break when only some events have ordinal indices",()=>{
  const input=story();
  input.events=[
    {...input.events[2],timeIndex:undefined},
    input.events[1],
    input.events[0]
  ];
  input.relations=[];
  const state=buildRuntime30NarrativeState(input);
  assert.deepEqual(state.chronologicalEventIds,[],
    "partial ordinal metadata cannot establish a complete chronology when events are otherwise unordered");
});

test("extends a multi-segment story, rebases evidence, and links only explicitly reused character IDs",()=>{
  const firstText="Mira hid the key. ";
  const firstInput=story();
  firstInput.text=firstText;
  firstInput.characters=[{id:"mira",aliases:["Mira"],mentions:[{...ev("Mira","first-mira"),startUtf16:0,endUtf16:4,quote:"Mira"}]}];
  firstInput.events=[{id:"hide",predicate:"hid the key",participants:["mira"],timeIndex:1,status:"supported",evidence:[{...ev("Mira hid the key","first-hide"),startUtf16:0,endUtf16:17,quote:"Mira hid the key."}]}];
  firstInput.relations=[];
  const first=buildRuntime30NarrativeState(firstInput);
  const secondText="Mira found a map.";
  const localSpan={startUtf16:0,endUtf16:17,quote:secondText,evidenceId:"second-find",engine:"test-extractor",provenance:["fixture:story-1"]};
  const segment={
    storyId:"story-1",languageTag:"en",text:secondText,
    characters:[
      {id:"mira",aliases:["she"],mentions:[{...localSpan,startUtf16:0,endUtf16:4,quote:"Mira",evidenceId:"second-mira"}]},
      {id:"unresolved-lookalike",aliases:["Mira"],mentions:[{...localSpan,startUtf16:0,endUtf16:4,quote:"Mira",evidenceId:"lookalike-mira"}]}
    ],
    events:[{id:"find",predicate:"found a map",participants:["mira"],timeIndex:2,status:"supported",
      arguments:[{role:"agent",text:"Mira",evidence:[{...localSpan,endUtf16:4,quote:"Mira",evidenceId:"second-find-agent"}]}],
      evidence:[localSpan]}],
    relations:[{id:"hide-before-find",from:"hide",to:"find",kind:"before",status:"supported",evidence:[localSpan]}]
  };
  const extended=extendRuntime30NarrativeState(first,firstText,segment);
  assert.equal(extended.sourceLengthUtf16,firstText.length+secondText.length);
  assert.equal(extended.characters.length,2);
  assert.deepEqual(extended.characters[0].aliases,["Mira","she"]);
  assert.equal(extended.characters[1].id,"unresolved-lookalike");
  assert.equal(extended.characters[0].mentions[1].startUtf16,firstText.length);
  assert.equal(extended.events[1].evidence[0].quote,secondText);
  assert.equal(extended.events[1].arguments[0].evidence[0].startUtf16,firstText.length);
  assert.equal(extended.events[1].arguments[0].evidence[0].quote,"Mira");
  assert.deepEqual(extended.chronologicalEventIds,["hide","find"]);
});

test("rejects a narrative extension if the supplied prior text invalidates stored evidence",()=>{
  const input=story();
  const initial=buildRuntime30NarrativeState(input);
  assert.throws(()=>extendRuntime30NarrativeState(initial,"x".repeat(text.length),{
    storyId:input.storyId,languageTag:input.languageTag,text:"Next.",
    characters:[],events:[],relations:[]
  }),/valid mention evidence/);
});


test("follows a supported motivational relation when answering why without relabeling it as physical causation", () => {
  const input = story();
  input.relations.push({
    id: "hide-motivates-find",
    from: "hide",
    to: "find",
    kind: "motivates",
    status: "supported",
    evidence: [ev("hid the key", "motive-evidence")],
  });
  const state = buildRuntime30NarrativeState(input);
  const answer = answerRuntime30NarrativeQuestion(state, { kind: "why", eventId: "find" });
  assert.equal(answer.status, "answered");
  assert.equal(answer.answer, "hid the key —motivates→ found the key");
  assert.ok(answer.evidence.some(item => item.evidenceId === "motive-evidence"));
});

test("answers a bounded counterfactual from explicit supported cause and prevention edges", () => {
  const input = story();
  input.relations.push({
    id: "hide-prevents-find",
    from: "hide",
    to: "find",
    kind: "prevents",
    status: "supported",
    evidence: [ev("hid the key", "prevention-evidence")],
  });
  const state = buildRuntime30NarrativeState(input);
  const removingFind = answerRuntime30NarrativeQuestion(state, { kind: "what-if-absent", eventId: "find" });
  assert.equal(removingFind.status, "answered");
  assert.match(removingFind.answer, /would lose its recorded cause/);
  assert.match(removingFind.explanation, /not a claim that the hypothetical outcome occurred/);
  assert.ok(removingFind.evidence.some(item => item.evidenceId === "cause-1"));

  const removingHide = answerRuntime30NarrativeQuestion(state, { kind: "what-if-absent", eventId: "hide" });
  assert.equal(removingHide.status, "answered");
  assert.match(removingHide.answer, /could become possible, but the graph does not establish that it would happen/);
  assert.ok(removingHide.evidence.some(item => item.evidenceId === "prevention-evidence"));
});

test("traces graph-bounded counterfactual dependency cascades and cites every event and edge", () => {
  const input = story();
  input.relations.push({
    id: "hide-causes-find",
    from: "hide",
    to: "find",
    kind: "causes",
    status: "supported",
    evidence: [ev("Mira hid the key", "hide-causes-find-evidence")],
  });
  const state = buildRuntime30NarrativeState(input);
  const answer = answerRuntime30NarrativeQuestion(state, {
    kind: "what-if-consequences",
    eventId: "hide",
  });
  assert.equal(answer.status, "answered");
  assert.match(answer.answer, /Potentially affected event: "found the key"/);
  assert.match(answer.answer, /Potentially affected event: "opened the gate"/);
  assert.match(answer.answer, /hid the key → found the key → opened the gate/);
  assert.match(answer.explanation, /not inevitable outcomes/i);
  for (const evidenceId of [
    "hide-evidence",
    "find-evidence",
    "open-evidence",
    "hide-causes-find-evidence",
    "cause-1",
  ]) {
    assert.ok(answer.evidence.some(item => item.evidenceId === evidenceId),
      "the cascade must cite " + evidenceId);
  }
});

test("preserves a direct prevention as a possible unblocking effect without expanding it into a guaranteed event", () => {
  const input = story();
  input.relations.push({
    id: "hide-prevents-find",
    from: "hide",
    to: "find",
    kind: "prevents",
    status: "supported",
    evidence: [ev("Mira hid the key", "hide-prevents-find-evidence")],
  });
  const state = buildRuntime30NarrativeState(input);
  const answer = answerRuntime30NarrativeQuestion(state, {
    kind: "what-if-consequences",
    eventId: "hide",
  });
  assert.equal(answer.status, "answered");
  assert.match(answer.answer, /could become possible/);
  assert.match(answer.answer, /does not establish that it would occur/);
  assert.ok(answer.evidence.some(item => item.evidenceId === "hide-prevents-find-evidence"));
});

test("returns ambiguous for counterfactual edges that both enable and prevent the same outcome", () => {
  const input = story();
  input.relations.push({
    id: "find-prevents-open",
    from: "find",
    to: "open",
    kind: "prevents",
    status: "supported",
    evidence: [ev("Tomas found it", "prevent-open-evidence")],
  });
  const state = buildRuntime30NarrativeState(input);
  const answer = answerRuntime30NarrativeQuestion(state, { kind: "what-if-absent", eventId: "find" });
  assert.equal(answer.status, "ambiguous");
  assert.equal(answer.answer, null);
});

test("does not reason counterfactually from unsupported candidate or unknown outcomes", () => {
  const input = story();
  input.events[2] = { ...input.events[2], status: "candidate" };
  const state = buildRuntime30NarrativeState(input);
  const answer = answerRuntime30NarrativeQuestion(state, { kind: "what-if-absent", eventId: "find" });
  assert.equal(answer.status, "unknown");
  assert.equal(answer.answer, null);
});


test("returns ambiguous for disputed events instead of collapsing them into unknown", () => {
  const input = story();
  input.events[1] = { ...input.events[1], status: "disputed" };
  const state = buildRuntime30NarrativeState(input);
  const answer = answerRuntime30NarrativeQuestion(state, { kind: "what-happened", eventId: "find" });
  assert.equal(answer.status, "ambiguous");
  assert.equal(answer.answer, null);
  assert.ok(answer.evidence.some(item => item.evidenceId === "find-evidence"));
});

test("preserves both readings when a supported contradiction affects the queried event", () => {
  const input = story();
  input.relations.push({
    id: "hide-contradicts-open",
    from: "hide",
    to: "open",
    kind: "contradicts",
    status: "supported",
    evidence: [ev("Mira hid the key", "contradiction-link")],
  });
  const state = buildRuntime30NarrativeState(input);
  const answer = answerRuntime30NarrativeQuestion(state, { kind: "what-happened", eventId: "open" });
  assert.equal(answer.status, "ambiguous");
  assert.equal(answer.answer, null);
  assert.ok(answer.evidence.some(item => item.evidenceId === "open-evidence"));
  assert.ok(answer.evidence.some(item => item.evidenceId === "hide-evidence"));
  assert.ok(answer.evidence.some(item => item.evidenceId === "contradiction-link"));
});


test("uses only explicitly linked enabling evidence in a narrative counterfactual", () => {
  const input = story();
  const extendedText = text + " Tomas escaped.";
  input.text = extendedText;
  const escapedQuote = "Tomas escaped.";
  const escapedStart = extendedText.indexOf(escapedQuote);
  const enablingQuote = "He opened the gate. Tomas escaped.";
  const enablingStart = extendedText.indexOf(enablingQuote);
  input.events.push({
    id: "escape",
    predicate: "escaped",
    participants: ["tomas"],
    timeIndex: 4,
    status: "supported",
    evidence: [{
      startUtf16: escapedStart,
      endUtf16: escapedStart + escapedQuote.length,
      quote: escapedQuote,
      evidenceId: "escape-evidence",
      engine: "test-extractor",
      provenance: ["fixture:story-1"],
    }],
  });
  input.relations.push({
    id: "open-enables-escape",
    from: "open",
    to: "escape",
    kind: "enables",
    status: "supported",
    evidence: [{
      startUtf16: enablingStart,
      endUtf16: enablingStart + enablingQuote.length,
      quote: enablingQuote,
      evidenceId: "enabling-evidence",
      engine: "test-extractor",
      provenance: ["fixture:story-1"],
    }],
  });
  const state = buildRuntime30NarrativeState(input);
  const answer = answerRuntime30NarrativeQuestion(state, { kind: "what-if-absent", eventId: "open" });
  assert.equal(answer.status, "answered");
  assert.match(answer.answer, /would lose a recorded enabling condition/);
  assert.ok(answer.evidence.some(item => item.evidenceId === "enabling-evidence"));
  assert.ok(answer.evidence.some(item => item.evidenceId === "escape-evidence"));
});

test("does not answer participation or character-state from mention-only identity nodes",()=>{
  const input=story();
  input.characters[1]={...input.characters[1],identityStatus:"mention-only"};
  const state=buildRuntime30NarrativeState(input);
  const participation=answerRuntime30NarrativeQuestion(state,{kind:"who-participated",eventId:"open"});
  assert.equal(participation.status,"ambiguous");
  assert.equal(participation.answer,null);
  assert.match(participation.explanation,/mention-only/i);
  const characterState=answerRuntime30NarrativeQuestion(state,{kind:"character-state",eventId:"open",characterId:"tomas"});
  assert.equal(characterState.status,"unknown");
  assert.equal(characterState.answer,null);
});

test("does not attach identity from an alias or a different same-surface source span",()=>{
  const input=story();
  const textWithTwoNames="Tomas waited. " + text;
  const secondStart=textWithTwoNames.indexOf("Tomas", text.indexOf("Tomas")+14);
  const secondMention={
    startUtf16:secondStart,endUtf16:secondStart+5,quote:"Tomas",
    evidenceId:"second-tomas",engine:"test-extractor",provenance:["fixture:second-occurrence"]
  };
  const firstArgument={
    startUtf16:0,endUtf16:5,quote:"Tomas",
    evidenceId:"first-tomas-argument",engine:"test-extractor",provenance:["fixture:first-occurrence"]
  };
  input.text=textWithTwoNames;
  const miraMention={...ev("Mira","mira-before-prefix"),
    startUtf16:ev("Mira","mira-before-prefix").startUtf16+"Tomas waited. ".length,
    endUtf16:ev("Mira","mira-before-prefix").endUtf16+"Tomas waited. ".length};
  input.characters=[
    {id:"mira",aliases:["Mira"],mentions:[miraMention]},
    {id:"tomas",aliases:["Tomas"],mentions:[secondMention]}
  ];
  input.events=input.events.map(item=>({
    ...item,
    participants:item.id==="find"?[]:item.participants,
    arguments:item.id==="find"?[{role:"agent",text:"Tomas",evidence:[firstArgument]}]:item.arguments,
    evidence:item.evidence.map(span=>({...span,startUtf16:span.startUtf16+"Tomas waited. ".length,endUtf16:span.endUtf16+"Tomas waited. ".length}))
  }));
  input.relations=input.relations.map(item=>({
    ...item,
    evidence:item.evidence.map(span=>({...span,startUtf16:span.startUtf16+"Tomas waited. ".length,endUtf16:span.endUtf16+"Tomas waited. ".length}))
  }));
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"who-participated",eventId:"find"});
  assert.equal(answer.status,"ambiguous");
  assert.equal(answer.answer,null);
  assert.ok(answer.evidence.some(item=>item.evidenceId==="first-tomas-argument"));
});

test("restores legacy generated mention IDs as mention-only instead of confirmed characters",()=>{
  const input=story();
  const nameSpan=ev("Tomas","legacy-tomas-name");
  input.characters=[
    {id:"mira",aliases:["Mira"],mentions:[ev("Mira","legacy-mira-name")]},
    {
      id:"segment-0-mention-"+nameSpan.startUtf16+"-"+nameSpan.endUtf16,
      aliases:["Tomas"],
      mentions:[nameSpan]
    }
  ];
  input.events=input.events.map(item=>item.id==="find"
    ? {...item,participants:[],arguments:[{role:"agent",text:"Tomas",evidence:[ev("Tomas","legacy-tomas-argument")]}]}
    : {...item,participants:item.participants.filter(id=>id!=="tomas")});
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"who-participated",eventId:"find"});
  assert.equal(answer.status,"ambiguous");
  assert.equal(answer.answer,null);
  assert.match(answer.explanation,/mention-only/i);
});

test("legacy generated mention IDs stay mention-only even when an event argument cites the exact same span",()=>{
  const input=story();
  const nameSpan=ev("Tomas","legacy-exact-name-span");
  input.characters=[
    {id:"mira",aliases:["Mira"],mentions:[ev("Mira","legacy-mira-name")]},
    {
      id:"segment-0-mention-"+nameSpan.startUtf16+"-"+nameSpan.endUtf16,
      aliases:["Tomas"],
      mentions:[nameSpan]
    }
  ];
  input.events=input.events.map(item=>item.id==="find"
    ? {...item,participants:[],arguments:[{role:"agent",text:"Tomas",evidence:[nameSpan]}]}
    : {...item,participants:item.participants.filter(id=>id!=="tomas")});
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"who-participated",eventId:"find"});
  assert.equal(answer.status,"ambiguous");
  assert.equal(answer.answer,null);
  assert.match(answer.explanation,/mention-only/i);
});

test("ambiguous causal explanations cite every competing antecedent event and relation",()=>{
  const input=story();
  input.events.push({
    id:"look",predicate:"looked for the key",participants:["mira"],timeIndex:0,
    status:"supported",evidence:[ev("Mira hid the key","look-evidence")]
  });
  input.relations.push({
    id:"look-causes-open",from:"look",to:"open",kind:"causes",status:"supported",
    evidence:[ev("Mira hid the key","look-open-cause")]
  });
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"why",eventId:"open"});
  assert.equal(answer.status,"ambiguous");
  assert.equal(answer.answer,null);
  const ids=new Set(answer.evidence.map(item=>item.evidenceId));
  assert.ok(ids.has("open-evidence"));
  assert.ok(ids.has("find-evidence"));
  assert.ok(ids.has("look-evidence"));
  assert.ok(ids.has("cause-1"));
  assert.ok(ids.has("look-open-cause"));
});

test("answers when from supported before/after paths without inventing a clock time",()=>{
  const input=story();
  input.events.push({
    id:"escape",predicate:"escaped",participants:["tomas"],status:"supported",
    evidence:[ev("He opened the gate","escape-event")]
  });
  input.relations.push(
    {id:"find-before-open",from:"find",to:"open",kind:"before",status:"supported",evidence:[ev("Tomas found it","find-before-open")]},
    {id:"open-before-escape",from:"open",to:"escape",kind:"before",status:"supported",evidence:[ev("He opened the gate","open-before-escape")]}
  );
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"when",eventId:"open"});
  assert.equal(answer.status,"answered");
  assert.equal(answer.answer,"after found the key; before escaped");
  const ids=new Set(answer.evidence.map(item=>item.evidenceId));
  assert.ok(ids.has("find-before-open"));
  assert.ok(ids.has("open-before-escape"));
  assert.ok(ids.has("open-evidence"));
  assert.ok(ids.has("find-evidence"));
  assert.ok(ids.has("escape-event"));
  assert.match(answer.explanation,/not a clock time/i);
});

test("labels a supplied event timeIndex as ordinal only rather than an actual timestamp",()=>{
  const state=buildRuntime30NarrativeState(story());
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"when",eventId:"open"});
  assert.equal(answer.status,"answered");
  assert.equal(answer.answer,"sequence index 3");
  assert.match(answer.explanation,/does not establish a clock time/i);
});

test("does not use a supported temporal edge to promote a candidate event into a when answer",()=>{
  const input=story();
  input.events=input.events.map(item=>({...item,timeIndex:undefined,
    status:item.id==="hide"?"candidate":item.status}));
  input.relations=[{
    id:"candidate-hide-before-open",from:"hide",to:"open",kind:"before",
    status:"supported",evidence:[ev("Mira hid the key","candidate-temporal-edge")]
  }];
  const state=buildRuntime30NarrativeState(input);
  assert.deepEqual(state.chronologicalEventIds,[]);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"when",eventId:"open"});
  assert.equal(answer.status,"unknown");
  assert.equal(answer.answer,null);
});

test("keeps a state assertion ambiguous when its supporting event is only a candidate",()=>{
  const input=story();
  input.events=input.events.map(item=>item.id==="find"?{...item,status:"candidate"}:item);
  input.states=[{
    characterId:"tomas",attribute:"trust",value:"fearful",atEventId:"find",
    status:"supported",evidence:[ev("Tomas found it","candidate-event-state")]
  }];
  input.relations=[];
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{
    kind:"character-state",eventId:"open",characterId:"tomas"
  });
  assert.equal(answer.status,"ambiguous");
  assert.equal(answer.answer,null);
  assert.ok(answer.evidence.some(item=>item.evidenceId==="candidate-event-state"));
  assert.ok(answer.evidence.some(item=>item.evidenceId==="find-evidence"));
});

test("does not publish input order as chronology when events have no temporal evidence",()=>{
  const input=story();
  input.events=input.events.map(item=>({...item,timeIndex:undefined}));
  input.relations=[];
  const state=buildRuntime30NarrativeState(input);
  assert.deepEqual(state.chronologicalEventIds,[],
    "input order alone is not a source-backed narrative chronology");
});

test("does not infer a directed why-answer from a supported direction-neutral causal clause link",()=>{
  const input=story();
  input.relations=input.relations.filter(item=>item.kind!=="causes");
  input.relations.push({
    id:"hide-causal-context-open",from:"hide",to:"open",
    kind:"causal-context",status:"supported",
    evidence:[ev("Mira hid the key","causal-context-evidence")]
  });
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"why",eventId:"open"});
  assert.equal(answer.status,"ambiguous");
  assert.equal(answer.answer,null);
  assert.match(answer.explanation,/direction-neutral/);
  assert.ok(answer.evidence.some(item=>item.evidenceId==="causal-context-evidence"));
  assert.ok(answer.evidence.some(item=>item.evidenceId==="hide-evidence"));
});

test("answers supported temporal context while explicitly leaving event order unspecified",()=>{
  const input=story();
  input.relations.push({
    id:"hide-temporal-context-open",from:"hide",to:"open",
    kind:"temporal-context",status:"supported",
    evidence:[ev("Mira hid the key","temporal-context-evidence")]
  });
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"when",eventId:"open"});
  assert.equal(answer.status,"answered");
  assert.match(answer.answer,/reviewed temporal construction with hid the key/);
  assert.match(answer.answer,/relative order unspecified/);
  assert.ok(answer.evidence.some(item=>item.evidenceId==="temporal-context-evidence"));
});

test("surfaces a candidate causal hypothesis as unresolved instead of silently discarding it", () => {
  const input = story();
  input.relations = input.relations.filter(item => item.kind !== "causes");
  input.relations.push({
    id:"candidate-hide-causes-open",
    from:"hide",to:"open",kind:"causes",status:"candidate",
    evidence:[ev("Mira hid the key","candidate-cause-evidence")]
  });
  const state = buildRuntime30NarrativeState(input);
  const answer = answerRuntime30NarrativeQuestion(state,{kind:"why",eventId:"open"});
  assert.equal(answer.status,"ambiguous");
  assert.equal(answer.answer,null);
  assert.match(answer.explanation,/candidate, disputed or unknown causal.*touches the supported explanation chain/i);
  assert.ok(answer.evidence.some(item=>item.evidenceId==="candidate-cause-evidence"));
  assert.ok(answer.evidence.some(item=>item.evidenceId==="hide-evidence"));
  assert.ok(answer.evidence.some(item=>item.evidenceId==="open-evidence"));
});

test("surfaces a candidate temporal hypothesis without promoting it to chronology", () => {
  const input = story();
  input.events = input.events.map(item=>({...item,timeIndex:undefined}));
  input.relations = [];
  input.relations.push({
    id:"candidate-hide-before-open",
    from:"hide",to:"open",kind:"before",status:"candidate",
    evidence:[ev("Mira hid the key","candidate-before-evidence")]
  });
  const state = buildRuntime30NarrativeState(input);
  assert.deepEqual(state.chronologicalEventIds,[]);
  const answer = answerRuntime30NarrativeQuestion(state,{kind:"when",eventId:"open"});
  assert.equal(answer.status,"ambiguous");
  assert.equal(answer.answer,null);
  assert.match(answer.explanation,/not confirmed ordering facts/i);
  assert.ok(answer.evidence.some(item=>item.evidenceId==="candidate-before-evidence"));
  assert.ok(answer.evidence.some(item=>item.evidenceId==="hide-evidence"));
  assert.ok(answer.evidence.some(item=>item.evidenceId==="open-evidence"));
});

test("returns unknown for when if neither a sequence index nor supported temporal edges exist",()=>{
  const input=story();
  input.events=input.events.map(item=>({...item,timeIndex:undefined}));
  input.relations=input.relations.filter(item=>item.kind!=="before"&&item.kind!=="after");
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"when",eventId:"open"});
  assert.equal(answer.status,"unknown");
  assert.equal(answer.answer,null);
});

test("flags a supported temporal relation that contradicts ordinal event indices",()=>{
  const input=story();
  input.events=input.events.map(item=>item.id==="find"
    ? {...item,timeIndex:4}
    : item.id==="open" ? {...item,timeIndex:2} : item);
  input.relations.push({
    id:"find-before-open-index-conflict",from:"find",to:"open",
    kind:"before",status:"supported",evidence:[ev("Tomas found it","find-before-open-index-conflict")]
  });
  const state=buildRuntime30NarrativeState(input);
  assert.ok(state.issues.some(issue=>
    issue.code==="TEMPORAL_INDEX_CONFLICT" &&
    issue.subjectIds.includes("find") && issue.subjectIds.includes("open")
  ));
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"when",eventId:"open"});
  assert.equal(answer.status,"ambiguous");
  assert.equal(answer.answer,null);
  assert.ok(answer.evidence.some(item=>item.evidenceId==="find-before-open-index-conflict"));
  assert.deepEqual(state.chronologicalEventIds,[],
    "conflicting supplied ordinal indices and supported before/after evidence must not publish a complete chronology");
  const overview=answerRuntime30NarrativeQuestion(state,{kind:"story-overview"});
  assert.equal(overview.status,"ambiguous");
  assert.equal(overview.answer,null);
});

test("answers relative chronology when multiple independent supported events precede the target",()=>{
  const input=story();
  input.events.push({
    id:"search",predicate:"searched the room",participants:["mira"],timeIndex:0,
    status:"supported",evidence:[ev("Mira hid the key","search-event")]
  });
  input.relations.push({
    id:"search-before-open",from:"search",to:"open",kind:"before",
    status:"supported",evidence:[ev("Mira hid the key","search-before-open")]
  });
  input.relations.push({
    id:"find-before-open",from:"find",to:"open",kind:"before",
    status:"supported",evidence:[ev("He opened the gate","find-before-open")]
  });
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"when",eventId:"open"});
  assert.equal(answer.status,"answered");
  assert.match(answer.answer,/after found the key/);
  assert.match(answer.answer,/after searched the room/);
  assert.match(answer.explanation,/Multiple preceding or following events are compatible constraints/);
});

test("ignores a supported contradiction link when the counterpart event is only a candidate", () => {
  const input = story();
  input.events = input.events.map(item => item.id === "hide"
    ? {...item, status:"candidate"}
    : item);
  input.relations.push({
    id:"candidate-hide-contradicts-open",
    from:"hide",to:"open",kind:"contradicts",status:"supported",
    evidence:[ev("Mira hid the key","candidate-contradiction-link")]
  });
  const state = buildRuntime30NarrativeState(input);
  assert.equal(state.issues.some(issue => issue.code === "EXPLICIT_NARRATIVE_CONTRADICTION"), false);
  const answer = answerRuntime30NarrativeQuestion(state,{kind:"why",eventId:"open"});
  assert.equal(answer.status,"answered");
  assert.equal(answer.answer,"found the key —causes→ opened the gate");
  assert.ok(answer.evidence.some(item => item.evidenceId === "cause-1"));
  assert.ok(!answer.evidence.some(item => item.evidenceId === "candidate-contradiction-link"));
});

test("does not let a candidate causal antecedent create a false why ambiguity", () => {
  const input = story();
  input.events.push({
    id:"candidate-antecedent",
    predicate:"possibly hid the key",
    participants:["mira"],
    status:"candidate",
    evidence:[ev("Mira hid the key","candidate-antecedent-event")]
  });
  input.relations.push({
    id:"candidate-antecedent-causes-open",
    from:"candidate-antecedent",to:"open",kind:"causes",status:"supported",
    evidence:[ev("Mira hid the key","candidate-antecedent-cause")]
  });
  const state = buildRuntime30NarrativeState(input);
  const answer = answerRuntime30NarrativeQuestion(state,{kind:"why",eventId:"open"});
  assert.equal(answer.status,"answered");
  assert.equal(answer.answer,"found the key —causes→ opened the gate");
  assert.ok(!answer.evidence.some(item => item.evidenceId === "candidate-antecedent-cause"));
});

test("does not let a candidate counterfactual target poison supported effects", () => {
  const input = story();
  input.events.push({
    id:"candidate-escape",
    predicate:"escaped",
    participants:["tomas"],
    status:"candidate",
    evidence:[ev("He opened the gate","candidate-escape-event")]
  });
  input.relations.push({
    id:"find-enables-candidate-escape",
    from:"find",to:"candidate-escape",kind:"enables",status:"supported",
    evidence:[ev("He opened the gate","find-candidate-escape-link")]
  });
  const state = buildRuntime30NarrativeState(input);
  const answer = answerRuntime30NarrativeQuestion(state,{kind:"what-if-absent",eventId:"find"});
  assert.equal(answer.status,"answered");
  assert.match(answer.answer,/opened the gate.*lose its recorded cause/i);
  assert.ok(!answer.evidence.some(item => item.evidenceId === "find-candidate-escape-link"));
});


test("reconstructs the supported story-wide narrative sequence and directed causal links", () => {
  const state = buildRuntime30NarrativeState(story());
  const answer = answerRuntime30NarrativeQuestion(state, { kind: "story-overview" });
  assert.equal(answer.status, "answered");
  assert.match(answer.answer, /Supported event sequence: hid the key.*found the key.*opened the gate/);
  assert.match(answer.answer, /"found the key" causes "opened the gate"/);
  assert.ok(answer.evidence.some(item => item.evidenceId === "hide-evidence"));
  assert.ok(answer.evidence.some(item => item.evidenceId === "find-evidence"));
  assert.ok(answer.evidence.some(item => item.evidenceId === "open-evidence"));
  assert.ok(answer.evidence.some(item => item.evidenceId === "time-1"));
  assert.ok(answer.evidence.some(item => item.evidenceId === "cause-1"));
  assert.match(answer.explanation, /unique supplied ordinal indices/i);
});

test("includes only supported character-state records attached to confirmed identities and supported events", () => {
  const input = story();
  input.states = [
    {
      characterId: "mira",
      attribute: "goal",
      value: "keep the key hidden",
      atEventId: "hide",
      status: "supported",
      evidence: [ev("Mira hid the key", "overview-supported-goal")],
    },
    {
      characterId: "mira",
      attribute: "trust",
      value: "trusts Tomas",
      atEventId: "open",
      status: "candidate",
      evidence: [ev("He opened the gate", "overview-candidate-trust")],
    },
  ];
  const state = buildRuntime30NarrativeState(input);
  const answer = answerRuntime30NarrativeQuestion(state, { kind: "story-overview" });
  assert.equal(answer.status, "answered");
  assert.match(answer.answer, /Supported character-state records.*Mira goal=keep the key hidden/);
  assert.match(answer.answer, /Unresolved character-state assertions.*candidate state for Mira: trust=trusts Tomas/i);
  assert.ok(answer.evidence.some(item => item.evidenceId === "overview-supported-goal"));
  assert.ok(answer.evidence.some(item => item.evidenceId === "overview-candidate-trust"));
  assert.match(answer.explanation, /not inferred from actions/i);
});

test("does not collapse conflicting supported character states at the same event into one story fact", () => {
  const input = story();
  input.states = [
    {
      characterId: "mira",
      attribute: "goal",
      value: "protect Tomas",
      atEventId: "hide",
      status: "supported",
      evidence: [ev("Mira hid the key", "overview-goal-protect")],
    },
    {
      characterId: "mira",
      attribute: "goal",
      value: "destroy the key",
      atEventId: "hide",
      status: "supported",
      evidence: [ev("Mira hid the key", "overview-goal-destroy")],
    },
  ];
  const state = buildRuntime30NarrativeState(input);
  const answer = answerRuntime30NarrativeQuestion(state, { kind: "story-overview" });
  assert.equal(answer.status, "answered");
  assert.ok(!answer.answer.includes("Supported character-state records:"));
  assert.match(answer.answer, /conflicting-values-at-same-event state for Mira: goal=/);
  assert.ok(answer.evidence.some(item => item.evidenceId === "overview-goal-protect"));
  assert.ok(answer.evidence.some(item => item.evidenceId === "overview-goal-destroy"));
  assert.match(answer.explanation, /not inferred from actions/i);
});

test("returns supported story facts without inventing a total order for incomparable events", () => {
  const input = story();
  input.events = input.events.map(item => ({ ...item, timeIndex: undefined }));
  input.relations = input.relations.filter(item => item.kind !== "before");
  const state = buildRuntime30NarrativeState(input);
  const answer = answerRuntime30NarrativeQuestion(state, { kind: "story-overview" });
  assert.equal(answer.status, "answered");
  assert.match(answer.answer, /Supported events.*not arranged chronologically/);
  assert.match(answer.answer, /Chronology is partial: a unique total order is not established/i);
  assert.doesNotMatch(answer.answer, /Supported event sequence:/);
  assert.doesNotMatch(answer.answer, /hid the key → found the key → opened the gate/);
  assert.match(answer.answer, /hid the key/);
  assert.match(answer.answer, /found the key/);
  assert.match(answer.answer, /opened the gate/);
  assert.match(answer.answer, /"found the key" causes "opened the gate"/);
  assert.match(answer.explanation, /partial story overview/i);
  assert.ok(answer.evidence.some(item => item.evidenceId === "hide-evidence"));
  assert.ok(answer.evidence.some(item => item.evidenceId === "open-evidence"));
});

test("preserves explicit partial temporal constraints without ordering independent story events", () => {
  const input = story();
  input.events = input.events.map(item => ({ ...item, timeIndex: undefined }));
  const state = buildRuntime30NarrativeState(input);
  const answer = answerRuntime30NarrativeQuestion(state, { kind: "story-overview" });
  assert.equal(answer.status, "answered");
  assert.match(answer.answer, /Chronology is partial/i);
  assert.match(answer.answer, /Supported temporal constraints.*"hid the key" before "found the key"/);
  assert.match(answer.answer, /"found the key" causes "opened the gate"/);
  assert.doesNotMatch(answer.answer, /Supported event sequence:/);
  assert.ok(answer.evidence.some(item => item.evidenceId === "time-1"));
  assert.ok(answer.evidence.some(item => item.evidenceId === "cause-1"));
});

test("marks a story overview partial and keeps candidate events out of the factual sequence", () => {
  const input = story();
  const candidateQuote = "The storm arrived.";
  const candidateStart = input.text.length;
  input.text += " " + candidateQuote;
  input.events.push({
    id: "storm",
    predicate: "arrived",
    participants: [],
    status: "candidate",
    evidence: [{
      startUtf16: candidateStart + 1,
      endUtf16: candidateStart + 1 + candidateQuote.length,
      quote: candidateQuote,
      evidenceId: "candidate-storm-event",
      engine: "test-extractor",
      provenance: ["fixture:partial-story-overview"],
    }],
  });
  const state = buildRuntime30NarrativeState(input);
  const answer = answerRuntime30NarrativeQuestion(state, { kind: "story-overview" });
  assert.equal(answer.status, "answered");
  assert.match(answer.answer, /Supported event sequence:/);
  assert.match(answer.answer, /Unresolved event assertions, excluded from the factual sequence: candidate: "arrived"/);
  assert.match(answer.explanation, /partial story overview/i);
  assert.ok(answer.evidence.some(item => item.evidenceId === "candidate-storm-event"));
  assert.ok(!answer.answer.includes('"arrived" causes'));
});



test("reconstructs a long story overview without quadratic state-membership scans",()=>{
 const eventCount=512;
 const quotes=Array.from({length:eventCount},(_,index)=>
  "Mira recorded goal "+String(index).padStart(4,"0")+"."
 );
 const source=quotes.join(" ");
 const evidence=[];
 let cursor=0;
 for(let index=0;index<quotes.length;index++){
  const quote=quotes[index];
  evidence.push({
   startUtf16:cursor,
   endUtf16:cursor+quote.length,
   quote,
   evidenceId:"overview-scale-event-"+index,
   engine:"reviewed-test-fixture",
   provenance:["fixture:overview-state-scale"]
  });
  cursor+=quote.length+1;
 }
 const first=evidence[0];
 const mentionStart=quotes[0].indexOf("Mira");
 const characterMention={
  ...first,
  startUtf16:first.startUtf16+mentionStart,
  endUtf16:first.startUtf16+mentionStart+4,
  quote:"Mira",
  evidenceId:"overview-scale-character-mention"
 };
 const events=quotes.map((quote,index)=>({
  id:"overview-event-"+index,
  predicate:"recorded goal "+String(index).padStart(4,"0"),
  participants:["mira"],
  timeIndex:index,
  status:index===eventCount-1?"candidate":"supported",
  evidence:[evidence[index]]
 }));
 const states=quotes.map((quote,index)=>({
  characterId:"mira",
  attribute:"goal",
  value:"goal-"+String(index).padStart(4,"0"),
  atEventId:"overview-event-"+index,
  status:index===eventCount-1?"candidate":"supported",
  evidence:[evidence[index]]
 }));
 const state=buildRuntime30NarrativeState({
  storyId:"overview-scale-512",
  languageTag:"en",
  text:source,
  characters:[{
   id:"mira",
   aliases:["Mira"],
   identityStatus:"confirmed",
   mentions:[characterMention]
  }],
  events,
  relations:[],
  states
 });
 const answer=answerRuntime30NarrativeQuestion(state,{kind:"story-overview"});
 assert.equal(answer.status,"answered");
 assert.ok(answer.answer.includes("Mira goal=goal-0000"));
 assert.ok(answer.answer.includes("Mira goal=goal-0510"));
 assert.ok(answer.answer.includes("candidate state for Mira: goal=goal-0511"));
 assert.ok(answer.evidence.some(item=>item.evidenceId==="overview-scale-event-0"));
 assert.ok(answer.evidence.some(item=>item.evidenceId==="overview-scale-event-511"));
});

test("keeps a multi-step why answer ambiguous when a candidate cause touches an intermediate event",()=>{
  const input=story();
  const extra="Mira searched for the key.";
  input.text += " " + extra;
  const startUtf16=input.text.indexOf(extra);
  input.events.push({
    id:"search",
    predicate:"searched for the key",
    participants:["mira"],
    timeIndex:0,
    status:"supported",
    evidence:[{
      startUtf16,endUtf16:startUtf16+extra.length,quote:extra,
      evidenceId:"search-event-evidence",engine:"test-extractor",
      provenance:["fixture:upstream-causal-alternative"]
    }]
  });
  const relationQuote="Mira searched for the key";
  const relationStart=input.text.indexOf(relationQuote);
  input.relations.push({
    id:"candidate-search-causes-find",
    from:"search",
    to:"find",
    kind:"causes",
    status:"candidate",
    evidence:[{
      startUtf16:relationStart,endUtf16:relationStart+relationQuote.length,
      quote:relationQuote,evidenceId:"candidate-search-find-link",
      engine:"test-extractor",provenance:["fixture:upstream-causal-alternative"]
    }]
  });
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"why",eventId:"open"});
  assert.equal(answer.status,"ambiguous");
  assert.equal(answer.answer,null);
  const ids=new Set(answer.evidence.map(item=>item.evidenceId));
  assert.ok(ids.has("open-evidence"));
  assert.ok(ids.has("find-evidence"));
  assert.ok(ids.has("cause-1"));
  assert.ok(ids.has("search-event-evidence"));
  assert.ok(ids.has("candidate-search-find-link"));
  assert.match(answer.explanation,/intermediate explanation step/i);
});

test("keeps a multi-step why answer ambiguous when an upstream causal relation has no direction",()=>{
  const input=story();
  input.relations.push({
    id:"hide-find-neutral-causal-link",
    from:"hide",
    to:"find",
    kind:"causal-context",
    status:"supported",
    evidence:[ev("Mira hid the key","hide-find-neutral-link-evidence")]
  });
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"why",eventId:"open"});
  assert.equal(answer.status,"ambiguous");
  assert.equal(answer.answer,null);
  const ids=new Set(answer.evidence.map(item=>item.evidenceId));
  assert.ok(ids.has("hide-evidence"));
  assert.ok(ids.has("find-evidence"));
  assert.ok(ids.has("open-evidence"));
  assert.ok(ids.has("cause-1"));
  assert.ok(ids.has("hide-find-neutral-link-evidence"));
  assert.match(answer.explanation,/direction-neutral/i);
});


test("does not let an unresolved downstream effect contaminate an otherwise supported why answer",()=>{
  const input=story();
  const extra="Mira smiled.";
  input.text += " " + extra;
  const startUtf16=input.text.indexOf(extra);
  input.events.push({
    id:"smile",
    predicate:"smiled",
    participants:["mira"],
    timeIndex:4,
    status:"supported",
    evidence:[{
      startUtf16,endUtf16:startUtf16+extra.length,quote:extra,
      evidenceId:"smile-event-evidence",engine:"test-extractor",
      provenance:["fixture:downstream-non-alternative"]
    }]
  });
  const relationQuote="Mira smiled";
  const relationStart=input.text.indexOf(relationQuote);
  input.relations.push({
    id:"candidate-find-causes-smile",
    from:"find",
    to:"smile",
    kind:"causes",
    status:"candidate",
    evidence:[{
      startUtf16:relationStart,endUtf16:relationStart+relationQuote.length,
      quote:relationQuote,evidenceId:"candidate-downstream-link",
      engine:"test-extractor",provenance:["fixture:downstream-non-alternative"]
    }]
  });
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"why",eventId:"open"});
  assert.equal(answer.status,"answered");
  assert.equal(answer.answer,"found the key —causes→ opened the gate");
  assert.ok(answer.evidence.some(item=>item.evidenceId==="cause-1"));
  assert.ok(!answer.evidence.some(item=>item.evidenceId==="candidate-downstream-link"));
});


test("preserves mixed motivational and causal semantics along one supported explanation chain",()=>{
  const input=story();
  input.relations.push({
    id:"hide-motivates-find-mixed-chain",
    from:"hide",
    to:"find",
    kind:"motivates",
    status:"supported",
    evidence:[ev("Mira hid the key","mixed-motivation-evidence")]
  });
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"why",eventId:"open"});
  assert.equal(answer.status,"answered");
  assert.equal(answer.answer,
    "hid the key —motivates→ found the key —causes→ opened the gate");
  const evidenceIds=new Set(answer.evidence.map(item=>item.evidenceId));
  assert.ok(evidenceIds.has("mixed-motivation-evidence"));
  assert.ok(evidenceIds.has("cause-1"));
  assert.match(answer.explanation,/Each edge is explicitly labeled as a cause or a motivation/i);
  assert.match(answer.explanation,/not presented as sufficient causes/i);
});


test("answers why with an explicitly labeled enabling condition when no cause or motivation is recorded",()=>{
  const input=story();
  input.relations=input.relations.filter(item=>item.id!=="find-causes-open");
  input.relations.push({
    id:"find-enables-open",
    from:"find",
    to:"open",
    kind:"enables",
    status:"supported",
    evidence:[ev("Tomas found it","find-enables-open-evidence")]
  });
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"why",eventId:"open"});
  assert.equal(answer.status,"answered");
  assert.equal(answer.answer,
    "\"found the key\" —enables→ \"opened the gate\" (enabling condition; not a complete cause)");
  const evidenceIds=new Set(answer.evidence.map(item=>item.evidenceId));
  assert.ok(evidenceIds.has("find-evidence"));
  assert.ok(evidenceIds.has("open-evidence"));
  assert.ok(evidenceIds.has("find-enables-open-evidence"));
  assert.match(answer.explanation,/not why it actually occurred/i);
});

test("adds supported enabling conditions without merging them into the causal chain",()=>{
  const input=story();
  input.relations.push({
    id:"hide-enables-open",
    from:"hide",
    to:"open",
    kind:"enables",
    status:"supported",
    evidence:[ev("Mira hid the key","hide-enables-open-evidence")]
  });
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"why",eventId:"open"});
  assert.equal(answer.status,"answered");
  assert.equal(answer.answer,
    "found the key —causes→ opened the gate. Recorded enabling conditions (not sufficient causes): \"hid the key\" —enables→ \"opened the gate\".");
  assert.ok(answer.evidence.some(item=>item.evidenceId==="hide-enables-open-evidence"));
});

test("keeps why ambiguous when a candidate enabling condition points into the explanation event",()=>{
  const input=story();
  input.relations.push({
    id:"candidate-hide-enables-open",
    from:"hide",
    to:"open",
    kind:"enables",
    status:"candidate",
    evidence:[ev("Mira hid the key","candidate-hide-enables-open-evidence")]
  });
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"why",eventId:"open"});
  assert.equal(answer.status,"ambiguous");
  assert.equal(answer.answer,null);
  assert.ok(answer.evidence.some(item=>item.evidenceId==="candidate-hide-enables-open-evidence"));
  assert.match(answer.explanation,/enabling alternative/i);
});


test("normalizes character-state attribute keys before detecting same-event conflicts",()=>{
  const input=story();
  input.states=[
    {
      characterId:"mira",attribute:"Goal",value:"hide the key",atEventId:"hide",
      status:"supported",evidence:[ev("Mira hid the key","goal-uppercase-evidence")]
    },
    {
      characterId:"mira",attribute:"goal",value:"reveal the key",atEventId:"hide",
      status:"supported",evidence:[ev("Mira hid the key","goal-lowercase-evidence")]
    }
  ];
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"character-state",eventId:"open",characterId:"mira"});
  assert.equal(answer.status,"ambiguous");
  assert.equal(answer.answer,null);
  const evidenceIds=new Set(answer.evidence.map(item=>item.evidenceId));
  assert.ok(evidenceIds.has("goal-uppercase-evidence"));
  assert.ok(evidenceIds.has("goal-lowercase-evidence"));
  assert.match(answer.explanation,/same latest narrative point/i);
});


test("does not let a candidate future character state alter an earlier supported state answer",()=>{
  const input=story();
  const future="Tomas left the house.";
  input.text += " " + future;
  const start=input.text.indexOf(future);
  input.events.push({
    id:"leave",
    predicate:"left the house",
    participants:["tomas"],
    timeIndex:4,
    status:"supported",
    evidence:[{
      startUtf16:start,endUtf16:start+future.length,quote:future,
      evidenceId:"leave-event-evidence",engine:"test-extractor",
      provenance:["fixture:future-state"]
    }]
  });
  input.states=[
    {characterId:"tomas",attribute:"trust",value:"trusting",atEventId:"open",status:"supported",evidence:[ev("He opened the gate","open-trust-state")]},
    {characterId:"tomas",attribute:"trust",value:"fearful",atEventId:"leave",status:"candidate",evidence:[{
      startUtf16:start,endUtf16:start+future.length,quote:future,
      evidenceId:"future-candidate-trust",engine:"test-extractor",
      provenance:["fixture:future-state"]
    }]}
  ];
  const state=buildRuntime30NarrativeState(input);
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"character-state",eventId:"open",characterId:"tomas"});
  assert.equal(answer.status,"answered");
  assert.equal(answer.answer,"tomas: trust=trusting");
  assert.ok(!answer.evidence.some(item=>item.evidenceId==="future-candidate-trust"));
});

test("withholds character state when a relevant temporal index conflicts with explicit before evidence",()=>{
  const input=story();
  input.events=input.events.map(item=>item.id==="find"?{...item,timeIndex:5}:item);
  input.relations.push({
    id:"find-before-open-conflicting-index",
    from:"find",to:"open",kind:"before",status:"supported",
    evidence:[ev("Tomas found it","state-index-conflict-evidence")]
  });
  input.states=[
    {characterId:"tomas",attribute:"trust",value:"distrustful",atEventId:"find",
      status:"supported",evidence:[ev("Tomas found it","state-before-conflict-evidence")]}
  ];
  const state=buildRuntime30NarrativeState(input);
  assert.ok(state.issues.some(issue=>issue.code==="TEMPORAL_INDEX_CONFLICT"));
  const answer=answerRuntime30NarrativeQuestion(state,{kind:"character-state",eventId:"open",characterId:"tomas"});
  assert.equal(answer.status,"ambiguous");
  assert.equal(answer.answer,null);
  assert.ok(answer.evidence.some(item=>item.evidenceId==="state-before-conflict-evidence"));
  assert.ok(answer.evidence.some(item=>item.evidenceId==="state-index-conflict-evidence"));
});


test("rejects malformed character state field types with the narrative validation error",()=>{
  const input=story();
  input.states=[{
    characterId:"mira",attribute:null,value:"hide the key",atEventId:"hide",
    status:"supported",evidence:[ev("Mira hid the key","malformed-state-attribute")]
  }];
  assert.throws(
    ()=>buildRuntime30NarrativeState(input),
    /Character states must reference known characters\/events and cite evidence/
  );
});

test("rejects malformed character state evidence fields without leaking a raw runtime exception",()=>{
  const input=story();
  input.states=[{
    characterId:"mira",attribute:"goal",value:"hide the key",atEventId:"hide",
    status:"supported",evidence:[{...ev("Mira hid the key","malformed-state-evidence"),evidenceId:null}]
  }];
  assert.throws(
    ()=>buildRuntime30NarrativeState(input),
    /Character states must reference known characters\/events and cite evidence/
  );
});

test("bounds the number of character-state assertions independently from relation and event limits",()=>{
  const input=story();
  input.states=Array.from({length:40_001},()=>({
    characterId:"mira",attribute:"goal",value:"hide the key",atEventId:"hide",
    status:"supported",evidence:[ev("Mira hid the key","oversized-state-evidence")]
  }));
  assert.throws(()=>buildRuntime30NarrativeState(input),/Narrative graph exceeds its configured limits/);
});
