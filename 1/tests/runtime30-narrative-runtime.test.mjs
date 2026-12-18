import test from "node:test";
import assert from "node:assert/strict";
import {
  analyzeRuntime30NarrativeSegment,
  answerRuntime30NarrativeMemoryQuestion,
  buildRuntime30NarrativeState,
  resolveRuntime30NarrativeReferences,
  inferRuntime30NarrativeDiscourseCueRelations,
  RUNTIME30_NARRATIVE_CAPABILITY_BOUNDARY,
} from "../dist/index.js";

const version = "test-specialist@1";

function evidenceFor(text, evidenceId, predicateText, argumentText) {
  const predicateStart = text.indexOf(predicateText);
  const argumentStart = text.indexOf(argumentText);
  assert.notEqual(predicateStart, -1);
  assert.notEqual(argumentStart, -1);
  return {
    evidenceId,
    engine: "linguistic-specialist",
    engineVersion: version,
    languageTag: "en",
    layer: "semantic-relations",
    status: "candidate",
    span: { start: 0, end: text.length },
    payload: {
      status: "complete",
      candidates: [{
        frameId: "TEST_EVENT_FRAME",
        frameLabel: "test frame",
        relations: [{
          semanticRole: "agent",
          supported: true,
          status: "syntax-supported",
          predicate: {
            text: predicateText,
            lemma: predicateText,
            upos: "VERB",
            startUtf16: predicateStart,
            endUtf16: predicateStart + predicateText.length,
          },
          argument: {
            text: argumentText,
            lemma: argumentText,
            upos: /^(?:i|you|he|she|it|we|they|me|him|her|us|them)$/iu.test(argumentText)
              ? "PRON" : "PROPN",
            startUtf16: argumentStart,
            endUtf16: argumentStart + argumentText.length,
            morphologyStatus: "not-supplied",
          },
        }],
      }],
    },
    scoreMeaning: "test-only semantic frame",
    sourceKind: "project-owned",
    provenance: ["test-fixture:narrative-runtime"],
  };
}

function makeBundle(onSpecialist) {
  const calls = [];
  const empty = engine => ({
    engine,
    engineVersion: version,
    evidence: [],
    diagnostics: [],
  });
  return {
    calls,
    bundle: {
      statistical: {
        kind: "statistical",
        async analyze(request) {
          calls.push(["statistical", request]);
          return empty("statistical");
        },
      },
      neural: {
        kind: "neural",
        modelId: "test-neural",
        modelVersion: "fixture-1",
        async analyze(request) {
          calls.push(["neural", request]);
          return empty("neural");
        },
      },
      linguisticSpecialist: {
        kind: "linguistic-specialist",
        async analyze(request) {
          calls.push(["linguistic-specialist", request]);
          return onSpecialist(request);
        },
      },
    },
  };
}

test("wires concurrent engines to extraction and a source-grounded candidate story graph", async () => {
  const source = "Mara opened the gate.";
  const fixture = makeBundle(request => ({
    engine: "linguistic-specialist",
    engineVersion: version,
    diagnostics: [],
    evidence: [evidenceFor(source, "segment-event-0", "opened", "Mara")],
  }));

  const result = await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-integration-1",
    languageTag: "en",
    text: source,
  });

  assert.equal(fixture.calls.length, 3);
  assert.deepEqual(new Set(fixture.calls.map(item => item[0])),
    new Set(["statistical", "neural", "linguistic-specialist"]));
  assert.equal(result.execution.status, "complete");
  assert.equal(result.execution.interpretationStatus, "insufficient-evidence");
  assert.equal(result.extraction.candidates.length, 1);
  assert.equal(result.memory.state.events.length, 1);
  assert.equal(result.memory.state.events[0].status, "candidate");
  assert.deepEqual(result.memory.state.events[0].participants, []);
  assert.equal(result.memory.state.characters.length, 1);
  assert.equal(result.memory.state.characters[0].id, "segment-0-mention-0-4");
  assert.equal(result.memory.state.characters[0].identityStatus, "mention-only");
  assert.deepEqual(result.memory.state.characters[0].aliases, ["Mara"]);
  assert.equal(result.memory.state.relations.length, 0);
  assert.equal(result.narrativeStatus, "candidate-only");
  assert.equal(result.memory.state.events[0].evidence[0].quote, "opened");
  assert.equal(result.memory.state.events[0].arguments[0].text, "Mara");
  assert.match(result.capabilityBoundary, /not a confirmed identity/);
  assert.equal(result.capabilityBoundary, RUNTIME30_NARRATIVE_CAPABILITY_BOUNDARY);
});

test("links two source-grounded events with a provisional English causal connective", async () => {
  const source = "Mara opened the gate because Tomas knocked.";
  const fixture = makeBundle(() => ({
    engine: "linguistic-specialist",
    engineVersion: version,
    diagnostics: [],
    evidence: [
      evidenceFor(source, "segment-open-gate", "opened", "Mara"),
      evidenceFor(source, "segment-tomas-knock", "knocked", "Tomas"),
    ],
  }));
  const result = await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-explicit-because",
    languageTag: "en",
    text: source,
  });
  assert.equal(result.memory.state.events.length, 2);
  assert.equal(result.memory.state.relations.length, 1);
  const relation = result.memory.state.relations[0];
  assert.equal(relation.kind, "causes");
  assert.equal(relation.status, "candidate");
  assert.equal(relation.from, result.memory.state.events[1].id);
  assert.equal(relation.to, result.memory.state.events[0].id);
  assert.equal(relation.evidence[0].quote, "because");
  assert.equal(relation.evidence[0].engine, "project-owned");
});

test("does not treat English 'because of' nominal complements as a two-clause causal connective", () => {
  const text = "Tom left because of that warning, and the guard watched.";
  const makeEvent = (id, predicate) => {
    const startUtf16 = text.indexOf(predicate);
    assert.notEqual(startUtf16, -1);
    return {
      id, predicate, participants: [], status: "candidate",
      evidence: [{
        startUtf16, endUtf16: startUtf16 + predicate.length, quote: predicate,
        evidenceId: "fixture:" + id, engine: "linguistic-specialist",
        provenance: ["fixture:narrative-discourse"],
      }],
    };
  };
  const relations = inferRuntime30NarrativeDiscourseCueRelations(text, "en", [
    makeEvent("left", "left"),
    makeEvent("watched", "watched"),
  ]);
  assert.equal(relations.length, 0);
});

test("does not connect events across semicolon-separated clauses before because/after cues", () => {
  const makeEvents = (text, predicates) => predicates.map(([id, predicate]) => {
    const startUtf16 = text.indexOf(predicate);
    assert.notEqual(startUtf16, -1);
    return {
      id, predicate, participants: [], status: "candidate",
      evidence: [{
        startUtf16, endUtf16: startUtf16 + predicate.length, quote: predicate,
        evidenceId: "fixture:" + id, engine: "linguistic-specialist",
        provenance: ["fixture:narrative-discourse"],
      }],
    };
  });

  const temporalText = "Tom left; after the bell rang, Mary slept.";
  const temporal = inferRuntime30NarrativeDiscourseCueRelations(
    temporalText, "en", makeEvents(temporalText, [
      ["left", "left"], ["rang", "rang"], ["slept", "slept"],
    ])
  );
  assert.equal(temporal.length, 0);

  const causalText = "Tom waited; because the alarm rang, Mary left.";
  const causal = inferRuntime30NarrativeDiscourseCueRelations(
    causalText, "en", makeEvents(causalText, [
      ["waited", "waited"], ["rang", "rang"], ["left", "left"],
    ])
  );
  assert.equal(causal.length, 0);
});

test("abstains when an English before/after nominal complement ends before a coordinated clause", () => {
  const makeEvents = (text) => {
    const makeEvent = (id, predicate) => {
      const startUtf16 = text.indexOf(predicate);
      assert.notEqual(startUtf16, -1);
      return {
        id, predicate, participants: [], status: "candidate",
        evidence: [{
          startUtf16, endUtf16: startUtf16 + predicate.length, quote: predicate,
          evidenceId: "fixture:" + id, engine: "linguistic-specialist",
          provenance: ["fixture:narrative-discourse"],
        }],
      };
    };
    return [makeEvent("left", "left"), makeEvent("watched", "watched")];
  };

  const afterText = "Tom left after the concert, and the guard watched.";
  const afterRelations = inferRuntime30NarrativeDiscourseCueRelations(
    afterText, "en", makeEvents(afterText)
  );
  assert.equal(afterRelations.length, 0);

  const beforeText = "Tom left before the concert; the guard watched.";
  const beforeRelations = inferRuntime30NarrativeDiscourseCueRelations(
    beforeText, "en", makeEvents(beforeText)
  );
  assert.equal(beforeRelations.length, 0);
});

test("keeps temporal relations when the subordinate predicate occurs before its clause boundary", () => {
  const text = "Tom left after the concert ended, and the guard watched.";
  const makeEvent = (id, predicate) => {
    const startUtf16 = text.indexOf(predicate);
    assert.notEqual(startUtf16, -1);
    return {
      id, predicate, participants: [], status: "candidate",
      evidence: [{
        startUtf16, endUtf16: startUtf16 + predicate.length, quote: predicate,
        evidenceId: "fixture:" + id, engine: "linguistic-specialist",
        provenance: ["fixture:narrative-discourse"],
      }],
    };
  };
  const relations = inferRuntime30NarrativeDiscourseCueRelations(text, "en", [
    makeEvent("left", "left"),
    makeEvent("ended", "ended"),
    makeEvent("watched", "watched"),
  ]);
  assert.equal(relations.length, 1);
  assert.deepEqual([relations[0].from, relations[0].to], ["ended", "left"]);
  assert.equal(relations[0].kind, "before");
});

test("discourse cue candidates preserve Spanish causal direction and Chinese temporal order", () => {
  const makeEvent = (id, predicate, text) => {
    const startUtf16 = text.indexOf(predicate);
    assert.notEqual(startUtf16, -1);
    return {
      id, predicate, participants: [], status: "candidate",
      evidence: [{
        startUtf16, endUtf16: startUtf16 + predicate.length, quote: predicate,
        evidenceId: "fixture:" + id, engine: "linguistic-specialist",
        provenance: ["fixture:narrative-discourse"],
      }],
    };
  };
  const spanish = "Mara abrió la puerta porque Tomás llamó.";
  const spanishRelations = inferRuntime30NarrativeDiscourseCueRelations(spanish, "es", [
    makeEvent("opened", "abrió", spanish), makeEvent("called", "llamó", spanish),
  ]);
  assert.equal(spanishRelations.length, 1);
  assert.deepEqual([spanishRelations[0].from, spanishRelations[0].to], ["called", "opened"]);
  assert.equal(spanishRelations[0].kind, "causes");
  assert.equal(spanish.slice(spanishRelations[0].evidence[0].startUtf16, spanishRelations[0].evidence[0].endUtf16), "porque");

  const chinese = "甲离开之后乙到达";
  const chineseRelations = inferRuntime30NarrativeDiscourseCueRelations(chinese, "zh", [
    makeEvent("left", "离开", chinese), makeEvent("arrived", "到达", chinese),
  ]);
  assert.equal(chineseRelations.length, 1);
  assert.deepEqual([chineseRelations[0].from, chineseRelations[0].to], ["left", "arrived"]);
  assert.equal(chineseRelations[0].kind, "before");
  assert.equal(chinese.slice(chineseRelations[0].evidence[0].startUtf16, chineseRelations[0].evidence[0].endUtf16), "之后");

  const chineseBefore = "甲离开之前乙到达";
  const chineseBeforeRelations = inferRuntime30NarrativeDiscourseCueRelations(chineseBefore, "zh", [
    makeEvent("left-before", "离开", chineseBefore),
    makeEvent("arrived-before", "到达", chineseBefore),
  ]);
  assert.equal(chineseBeforeRelations.length, 1);
  assert.deepEqual([chineseBeforeRelations[0].from, chineseBeforeRelations[0].to], ["arrived-before", "left-before"]);
  assert.equal(chineseBeforeRelations[0].kind, "before");

  const korean = "미라가 떠나기 전에 토마스가 도착했다";
  const koreanRelations = inferRuntime30NarrativeDiscourseCueRelations(korean, "ko", [
    makeEvent("left-later", "떠나기", korean),
    makeEvent("arrived-earlier", "도착했다", korean),
  ]);
  assert.equal(koreanRelations.length, 1);
  assert.deepEqual([koreanRelations[0].from, koreanRelations[0].to], ["arrived-earlier", "left-later"]);
  assert.equal(koreanRelations[0].kind, "before");

  const regionalChinese = "甲离开之后乙到达";
  const regionalRelations = inferRuntime30NarrativeDiscourseCueRelations(regionalChinese, "zh-Hans", [
    makeEvent("left-zh-hans", "离开", regionalChinese),
    makeEvent("arrived-zh-hans", "到达", regionalChinese),
  ]);
  assert.equal(regionalRelations.length, 1);
  assert.deepEqual([regionalRelations[0].from, regionalRelations[0].to], ["left-zh-hans", "arrived-zh-hans"]);
  assert.equal(regionalRelations[0].kind, "before");

  const arabic = "غادر سامر بعد ذلك وصل يونس";
  const arabicRelations = inferRuntime30NarrativeDiscourseCueRelations(arabic, "ar", [
    makeEvent("left-ar", "غادر", arabic),
    makeEvent("right-ar", "وصل", arabic),
  ]);
  assert.equal(arabicRelations.length, 1);
  assert.deepEqual([arabicRelations[0].from, arabicRelations[0].to], ["left-ar", "right-ar"]);
  assert.equal(arabicRelations[0].kind, "before");

  const urdu = "وہ کھانے کے بعد سویا";
  const urduRelations = inferRuntime30NarrativeDiscourseCueRelations(urdu, "ur", [
    makeEvent("ate-ur", "کھانے", urdu),
    makeEvent("slept-ur", "سویا", urdu),
  ]);
  assert.equal(urduRelations.length, 1);
  assert.deepEqual([urduRelations[0].from, urduRelations[0].to], ["ate-ur", "slept-ur"]);
  assert.equal(urduRelations[0].kind, "before");

  const koreanAfter = "미라가 떠난 후에 토마스가 도착했다";
  const koreanAfterRelations = inferRuntime30NarrativeDiscourseCueRelations(koreanAfter, "ko", [
    makeEvent("left-after", "떠난", koreanAfter),
    makeEvent("arrived-after", "도착했다", koreanAfter),
  ]);
  assert.equal(koreanAfterRelations.length, 1);
  assert.deepEqual([koreanAfterRelations[0].from, koreanAfterRelations[0].to], ["left-after", "arrived-after"]);
  assert.equal(koreanAfterRelations[0].kind, "before");

  const separateSentences = "Mara opened the gate. Because Tomas knocked.";
  const separateSentenceRelations = inferRuntime30NarrativeDiscourseCueRelations(separateSentences, "en", [
    makeEvent("opened-prior", "opened", separateSentences),
    makeEvent("knocked-next", "knocked", separateSentences),
  ]);
  assert.equal(separateSentenceRelations.length, 0);

  const japanese = "彼が去った後で彼女が来た";
  const japaneseRelations = inferRuntime30NarrativeDiscourseCueRelations(japanese, "ja", [
    makeEvent("left-ja", "去った", japanese),
    makeEvent("came-ja", "来た", japanese),
  ]);
  assert.equal(japaneseRelations.length, 1);
  assert.deepEqual([japaneseRelations[0].from, japaneseRelations[0].to], ["left-ja", "came-ja"]);
  assert.equal(japaneseRelations[0].kind, "before");

  const thai = "เขาออกไปก่อนฉันมาถึง";
  const thaiRelations = inferRuntime30NarrativeDiscourseCueRelations(thai, "th", [
    makeEvent("left-th", "ออกไป", thai),
    makeEvent("arrived-th", "มาถึง", thai),
  ]);
  assert.equal(thaiRelations.length, 1);
  assert.deepEqual([thaiRelations[0].from, thaiRelations[0].to], ["left-th", "arrived-th"]);
  assert.equal(thaiRelations[0].kind, "before");
});

test("namespaces extracted temporal clause relations with their events in the story graph",async()=>{
  const source="Mara leaves when tides fall";
  const clauseEvidence={
    evidenceId:"segment-temporal-clause",
    engine:"linguistic-specialist",
    engineVersion:version,
    languageTag:"en",
    layer:"grammatical-relations",
    status:"candidate",
    span:{start:0,end:source.length},
    payload:{status:"partial",source:{startUtf16:0,endUtf16:source.length,textLengthUtf16:source.length},
      candidates:[{clauseEvidence:{
        relation:"temporal",construction:"subordinate-temporal",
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
    scoreMeaning:"reviewed clause annotation",
    sourceKind:"project-owned",
    provenance:["fixture:temporal-clause"]
  };
  const fixture=makeBundle(request=>({
    engine:"linguistic-specialist",
    engineVersion:version,
    diagnostics:[],
    evidence:[
      evidenceFor(request.text,"event-leaves","leaves","Mara"),
      evidenceFor(request.text,"event-fall","fall","tides"),
      clauseEvidence
    ]
  }));
  const result=await analyzeRuntime30NarrativeSegment(fixture.bundle,{
    storyId:"story-temporal-runtime",languageTag:"en",text:source
  });
  assert.equal(result.memory.state.events.length,2);
  assert.equal(result.memory.state.relations.length,1);
  const relation=result.memory.state.relations[0];
  assert.equal(relation.kind,"temporal-context");
  assert.equal(relation.status,"candidate");
  assert.deepEqual(
    new Set([relation.from,relation.to]),
    new Set(result.memory.state.events.map(item=>item.id))
  );
  assert.match(relation.id,/^segment-0-relation-0$/);
  assert.ok(relation.evidence.every(item=>item.evidenceId.startsWith("segment-0:")));
  assert.ok(relation.evidence.every(item=>
    source.slice(item.startUtf16,item.endUtf16)===item.quote
  ));
});

test("rebases extracted temporal-clause relation evidence when a later segment is appended", async () => {
  const firstText = "A bell rang.";
  const source = "Mara leaves when tides fall";
  const clauseEvidence = {
    evidenceId:"local-temporal-clause",
    engine:"linguistic-specialist",
    engineVersion:version,
    languageTag:"en",
    layer:"grammatical-relations",
    status:"candidate",
    span:{start:0,end:source.length},
    payload:{
      status:"partial",
      source:{startUtf16:0,endUtf16:source.length,textLengthUtf16:source.length},
      candidates:[{clauseEvidence:{
        relation:"temporal",
        construction:"subordinate-temporal",
        clauses:[
          {text:"Mara leaves",role:"main",startUtf16:0,endUtf16:11},
          {text:"when tides fall",role:"subordinate",startUtf16:12,endUtf16:27}
        ],
        connector:{text:"when",role:"subordinating-conjunction",startUtf16:12,endUtf16:16},
        connectorAlignmentStatus:"within-clause",
        provenance:{
          sourceReference:"project-authored:temporal-en",
          reviewEvidenceReference:"review:temporal-en",
          reviewerReferences:["reviewer-a","reviewer-b"],
          reviewedAt:"2026-12-05T00:00:00.000Z",
          resourceSha256:"d".repeat(64)
        }
      }}]
    },
    scoreMeaning:"reviewed clause annotation",
    sourceKind:"project-owned",
    provenance:["fixture:temporal-clause-later-segment"]
  };
  const fixture=makeBundle(request=>({
    engine:"linguistic-specialist",
    engineVersion:version,
    diagnostics:[],
    evidence:request.text===firstText
      ? [evidenceFor(firstText,"first-segment-event","rang","bell")]
      : [
          evidenceFor(source,"later-leaves-event","leaves","Mara"),
          evidenceFor(source,"later-fall-event","fall","tides"),
          clauseEvidence
        ]
  }));
  const first=await analyzeRuntime30NarrativeSegment(fixture.bundle,{
    storyId:"story-temporal-later-segment",
    languageTag:"en",
    text:firstText
  });
  const second=await analyzeRuntime30NarrativeSegment(fixture.bundle,{
    storyId:"story-temporal-later-segment",
    languageTag:"en",
    text:source,
    previous:first.memory
  });
  const fullText=firstText+source;
  const offset=firstText.length;
  const relation=second.memory.state.relations[0];
  assert.ok(relation);
  assert.equal(relation.kind,"temporal-context");
  assert.equal(relation.status,"candidate");
  assert.equal(relation.id,"segment-"+offset+"-relation-0");
  assert.deepEqual(
    new Set([relation.from,relation.to]),
    new Set(second.segmentEventIds)
  );
  assert.ok(relation.evidence.every(item=>item.evidenceId.startsWith("segment-"+offset+":")));
  assert.ok(relation.evidence.every(item=>
    fullText.slice(item.startUtf16,item.endUtf16)===item.quote
  ));
  assert.ok(relation.evidence.some(item=>item.startUtf16===offset));
  assert.ok(relation.evidence.some(item=>item.startUtf16===offset+12));
});

test("preserves a directed causal hypothesis through long-story segment extension and keeps why-answers provisional", async () => {
  const firstText = "A bell rang.";
  const source = "The match stopped because rain fell.";
  const effectClause = "The match stopped";
  const causeClause = "rain fell";
  const span = quote => {
    const startUtf16 = source.indexOf(quote);
    assert.notEqual(startUtf16, -1);
    return {text:quote,startUtf16,endUtf16:startUtf16+quote.length};
  };
  const causalEvidence = {
    evidenceId:"reviewed-directed-causal-segment",
    engine:"linguistic-specialist",
    engineVersion:version,
    languageTag:"en",
    layer:"grammatical-relations",
    status:"candidate",
    span:{start:0,end:source.length},
    payload:{
      status:"partial",
      source:{startUtf16:0,endUtf16:source.length,textLengthUtf16:source.length},
      candidates:[{clauseEvidence:{
        relation:"causal",
        construction:"subordinate-causal",
        // Deliberately reverse source order: direction indexes refer to the
        // original annotation order, not the extractor's sorted span order.
        clauses:[{...span(causeClause),role:"cause"},{...span(effectClause),role:"effect"}],
        connector:{
          text:"because",role:"subordinating-conjunction",
          startUtf16:source.indexOf("because"),
          endUtf16:source.indexOf("because")+"because".length
        },
        connectorAlignmentStatus:"between-clauses",
        causalDirection:{causeClauseIndex:0,effectClauseIndex:1},
        provenance:{
          sourceReference:"project-authored:causal-direction-en",
          reviewEvidenceReference:"review:causal-direction-en",
          reviewerReferences:["reviewer-a","reviewer-b"],
          reviewedAt:"2026-12-18T00:00:00.000Z",
          resourceSha256:"e".repeat(64)
        }
      }}]
    },
    scoreMeaning:"reviewed cause/effect clause direction",
    sourceKind:"project-owned",
    provenance:["fixture:directed-causal-long-story"]
  };
  const fixture=makeBundle(request=>({
    engine:"linguistic-specialist",
    engineVersion:version,
    diagnostics:[],
    evidence:request.text===firstText
      ? [evidenceFor(firstText,"first-bell-event","rang","bell")]
      : [
          evidenceFor(source,"event-match-stopped","stopped","match"),
          evidenceFor(source,"event-rain-fell","fell","rain"),
          causalEvidence
        ]
  }));

  const first=await analyzeRuntime30NarrativeSegment(fixture.bundle,{
    storyId:"story-directed-causal-continuation",
    languageTag:"en",
    text:firstText
  });
  const second=await analyzeRuntime30NarrativeSegment(fixture.bundle,{
    storyId:"story-directed-causal-continuation",
    languageTag:"en",
    text:source,
    previous:first.memory
  });
  const fullText=firstText+source;
  const offset=firstText.length;
  const state=second.memory.state;
  const causeEvent=state.events.find(item=>item.predicate==="fell");
  const effectEvent=state.events.find(item=>item.predicate==="stopped");
  assert.ok(causeEvent);
  assert.ok(effectEvent);
  assert.equal(state.events.length,3);
  assert.equal(state.relations.length,1);
  const relation=state.relations[0];
  assert.equal(relation.kind,"causes");
  assert.equal(relation.status,"candidate");
  assert.equal(relation.from,causeEvent.id);
  assert.equal(relation.to,effectEvent.id);
  assert.equal(relation.id,"segment-"+offset+"-relation-0");
  assert.ok(relation.evidence.some(item=>item.quote==="because"));
  assert.ok(relation.evidence.every(item=>item.evidenceId.startsWith("segment-"+offset+":")));
  assert.ok(relation.evidence.every(item=>
    fullText.slice(item.startUtf16,item.endUtf16)===item.quote
  ));
  assert.ok(relation.evidence.some(item=>item.startUtf16===offset+source.indexOf(causeClause)));
  assert.ok(relation.evidence.some(item=>item.startUtf16===offset+source.indexOf(effectClause)));

  const answer=answerRuntime30NarrativeMemoryQuestion(second.memory,{
    kind:"why",eventId:effectEvent.id
  });
  assert.equal(answer.status,"ambiguous");
  assert.equal(answer.answer,null);
  assert.match(answer.explanation,/not been confirmed/i);
  assert.ok(answer.evidence.some(item=>item.quote==="because"));
  assert.ok(answer.evidence.some(item=>item.evidenceId==="segment-"+offset+":reviewed-directed-causal-segment:causal-clause:0:clause:0"));
});

test("connects an explicitly annotated prior story event to a current event without lexical guessing", async () => {
  const firstText="Mara warned Tom.";
  const secondText="Tom left because of that warning.";
  const evidenceQuote="because of that warning";
  const start=secondText.indexOf(evidenceQuote);
  let priorEventId="";
  const fixture=makeBundle(request=>{
    if(request.text===firstText) {
      return {
        engine:"linguistic-specialist",engineVersion:version,diagnostics:[],
        evidence:[evidenceFor(firstText,"prior-warning-event","warned","Mara")]
      };
    }
    const current=evidenceFor(secondText,"current-departure-event","left","Tom");
    current.payload.candidates[0].narrativeRelations=[{
      fromEventId:priorEventId,
      kind:"motivates",
      evidence:{
        text:evidenceQuote,
        startUtf16:start,
        endUtf16:start+evidenceQuote.length
      }
    }];
    return {engine:"linguistic-specialist",engineVersion:version,diagnostics:[],evidence:[current]};
  });
  const first=await analyzeRuntime30NarrativeSegment(fixture.bundle,{
    storyId:"story-cross-segment-motivation",languageTag:"en",text:firstText
  });
  priorEventId=first.segmentEventIds[0];
  const second=await analyzeRuntime30NarrativeSegment(fixture.bundle,{
    storyId:"story-cross-segment-motivation",languageTag:"en",text:secondText,previous:first.memory
  });
  const targetId=second.segmentEventIds[0];
  const sourceId=first.segmentEventIds[0];
  assert.equal(second.crossSegmentRelationsApplied,1);
  assert.equal(second.sameSegmentRelationsApplied,0);
  assert.deepEqual(second.crossSegmentRelationAbstentions,[]);
  assert.equal(second.memory.state.relations.length,1);
  const relation=second.memory.state.relations[0];
  assert.equal(relation.kind,"motivates");
  assert.equal(relation.status,"candidate");
  assert.equal(relation.from,sourceId);
  assert.equal(relation.to,targetId);
  assert.equal(relation.id,"segment-"+firstText.length+"-cross-relation-0");
  const fullText=firstText+secondText;
  assert.ok(relation.evidence.some(item=>item.quote==="warned"));
  assert.ok(relation.evidence.some(item=>item.quote==="left"));
  assert.ok(relation.evidence.some(item=>item.quote===evidenceQuote));
  assert.ok(relation.evidence.every(item=>
    fullText.slice(item.startUtf16,item.endUtf16)===item.quote
  ));
  const answer=answerRuntime30NarrativeMemoryQuestion(second.memory,{
    kind:"why",eventId:targetId
  });
  assert.equal(answer.status,"ambiguous");
  assert.equal(answer.answer,null);
  assert.ok(answer.evidence.some(item=>item.quote===evidenceQuote));
});

test("abstains from frame-level cross-segment links when one semantic frame contains multiple target predicates", async () => {
  const firstText = "Mara warned Tom.";
  const secondText = "Tom left because of that warning, and the guard watched.";
  const evidenceQuote = "because of that warning";
  const evidenceStart = secondText.indexOf(evidenceQuote);
  let priorEventId = "";
  const fixture = makeBundle(request => {
    if (request.text === firstText) {
      return {
        engine: "linguistic-specialist",
        engineVersion: version,
        diagnostics: [],
        evidence: [evidenceFor(firstText, "prior-multi-target-warning", "warned", "Mara")],
      };
    }
    const current = evidenceFor(secondText, "multi-target-frame", "left", "Tom");
    const existing = current.payload.candidates[0].relations[0];
    current.payload.candidates[0].relations.push({
      ...existing,
      predicate: {
        text: "watched",
        lemma: "watch",
        upos: "VERB",
        startUtf16: secondText.indexOf("watched"),
        endUtf16: secondText.indexOf("watched") + "watched".length,
      },
      argument: {
        text: "guard",
        lemma: "guard",
        upos: "NOUN",
        startUtf16: secondText.indexOf("guard"),
        endUtf16: secondText.indexOf("guard") + "guard".length,
        morphologyStatus: "not-supplied",
      },
    });
    current.payload.candidates[0].narrativeRelations = [{
      fromEventId: priorEventId,
      kind: "motivates",
      evidence: {
        text: evidenceQuote,
        startUtf16: evidenceStart,
        endUtf16: evidenceStart + evidenceQuote.length,
      },
    }];
    return {
      engine: "linguistic-specialist",
      engineVersion: version,
      diagnostics: [],
      evidence: [current],
    };
  });
  const first = await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-multiple-target-predicates",
    languageTag: "en",
    text: firstText,
  });
  priorEventId = first.segmentEventIds[0];
  const second = await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-multiple-target-predicates",
    languageTag: "en",
    text: secondText,
    previous: first.memory,
  });
  assert.equal(second.segmentEventIds.length, 2);
  assert.equal(second.crossSegmentRelationsApplied, 0);
  assert.equal(second.memory.state.relations.length, 0);
  assert.ok(second.extraction.abstentions.some(item =>
    item.startsWith("cross-segment-target-predicate-ambiguous:")
  ));
});

test("resolves a multi-predicate frame-level narrative link only through its exact targetPredicate span", async () => {
  const firstText = "Mara warned Tom.";
  const secondText = "Tom left, and the guard watched because of that warning.";
  const evidenceQuote = "because of that warning";
  const evidenceStart = secondText.indexOf(evidenceQuote);
  const watchedStart = secondText.indexOf("watched");
  let priorEventId = "";
  const fixture = makeBundle(request => {
    if (request.text === firstText) {
      return {
        engine: "linguistic-specialist",
        engineVersion: version,
        diagnostics: [],
        evidence: [evidenceFor(firstText, "prior-warning-explicit-target", "warned", "Mara")],
      };
    }
    const current = evidenceFor(secondText, "explicit-target-frame", "left", "Tom");
    const existing = current.payload.candidates[0].relations[0];
    current.payload.candidates[0].relations.push({
      ...existing,
      predicate: {
        text: "watched",
        lemma: "watch",
        upos: "VERB",
        startUtf16: watchedStart,
        endUtf16: watchedStart + "watched".length,
      },
      argument: {
        text: "guard",
        lemma: "guard",
        upos: "NOUN",
        startUtf16: secondText.indexOf("guard"),
        endUtf16: secondText.indexOf("guard") + "guard".length,
        morphologyStatus: "not-supplied",
      },
    });
    current.payload.candidates[0].narrativeRelations = [{
      fromEventId: priorEventId,
      kind: "motivates",
      targetPredicate: {
        text: "watched",
        startUtf16: watchedStart,
        endUtf16: watchedStart + "watched".length,
      },
      evidence: {
        text: evidenceQuote,
        startUtf16: evidenceStart,
        endUtf16: evidenceStart + evidenceQuote.length,
      },
    }];
    return {
      engine: "linguistic-specialist",
      engineVersion: version,
      diagnostics: [],
      evidence: [current],
    };
  });
  const first = await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-explicit-multi-predicate-target",
    languageTag: "en",
    text: firstText,
  });
  priorEventId = first.segmentEventIds[0];
  const second = await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-explicit-multi-predicate-target",
    languageTag: "en",
    text: secondText,
    previous: first.memory,
  });
  assert.equal(second.segmentEventIds.length, 2);
  assert.equal(second.crossSegmentRelationsApplied, 1);
  assert.deepEqual(second.crossSegmentRelationAbstentions, []);
  assert.equal(second.memory.state.relations.length, 1);
  const target = second.memory.state.events.find(event => event.predicate === "watched");
  assert.ok(target);
  assert.equal(second.memory.state.relations[0].from, first.segmentEventIds[0]);
  assert.equal(second.memory.state.relations[0].to, target.id);
  assert.equal(second.memory.state.relations[0].kind, "motivates");
});

test("connects same-segment events through an explicit source-grounded narrative relation", async () => {
  const text="Mara warned Tom. Tom left because of that warning.";
  const evidenceQuote="because of that warning";
  const evidenceStart=text.indexOf(evidenceQuote);
  const sourceEventCandidateId="same-segment-warning-event:frame:0:"+text.indexOf("warned");
  const fixture=makeBundle(()=>{
    const source=evidenceFor(text,"same-segment-warning-event","warned","Mara");
    const target=evidenceFor(text,"same-segment-departure-event","left","Tom");
    target.payload.candidates[0].narrativeRelations=[{
      fromEventId:sourceEventCandidateId,
      kind:"motivates",
      evidence:{
        text:evidenceQuote,
        startUtf16:evidenceStart,
        endUtf16:evidenceStart+evidenceQuote.length
      }
    }];
    return {
      engine:"linguistic-specialist",
      engineVersion:version,
      diagnostics:[],
      evidence:[source,target]
    };
  });
  const result=await analyzeRuntime30NarrativeSegment(fixture.bundle,{
    storyId:"story-same-segment-motivation",
    languageTag:"en",
    text
  });
  assert.equal(result.memory.state.events.length,2);
  assert.equal(result.crossSegmentRelationsApplied,0);
  assert.equal(result.sameSegmentRelationsApplied,1);
  assert.deepEqual(result.crossSegmentRelationAbstentions,[]);
  assert.equal(result.memory.state.relations.length,1);
  const sourceEvent=result.memory.state.events.find(item=>item.predicate==="warned");
  const targetEvent=result.memory.state.events.find(item=>item.predicate==="left");
  const relation=result.memory.state.relations[0];
  assert.ok(sourceEvent);
  assert.ok(targetEvent);
  assert.equal(relation.kind,"motivates");
  assert.equal(relation.status,"candidate",
    "an explicit specialist relation remains a hypothesis, not a proven motive");
  assert.equal(relation.from,sourceEvent.id);
  assert.equal(relation.to,targetEvent.id);
  assert.ok(relation.evidence.some(item=>item.quote==="warned"));
  assert.ok(relation.evidence.some(item=>item.quote==="left"));
  assert.ok(relation.evidence.some(item=>item.quote===evidenceQuote));
  assert.ok(relation.evidence.every(item=>
    text.slice(item.startUtf16,item.endUtf16)===item.quote
  ));
  assert.ok(relation.evidence.some(item=>
    item.provenance.includes("narrative-link-source-scope:current-segment")
  ));
  const answer=answerRuntime30NarrativeMemoryQuestion(result.memory,{
    kind:"why",
    eventId:targetEvent.id
  });
  assert.equal(answer.status,"ambiguous");
  assert.equal(answer.answer,null);
  assert.ok(answer.evidence.some(item=>item.quote===evidenceQuote));
});

test("rejects a cross-segment link whose prior event ID is not in the previous graph", async () => {
  const firstText="Mara warned Tom.";
  const secondText="Tom left because of that warning.";
  const evidenceQuote="because of that warning";
  const start=secondText.indexOf(evidenceQuote);
  const fixture=makeBundle(request=>{
    if(request.text===firstText) return {
      engine:"linguistic-specialist",engineVersion:version,diagnostics:[],
      evidence:[evidenceFor(firstText,"prior-warning-event","warned","Mara")]
    };
    const current=evidenceFor(secondText,"current-departure-event","left","Tom");
    current.payload.candidates[0].narrativeRelations=[{
      fromEventId:"event-that-never-existed",
      kind:"causes",
      evidence:{text:evidenceQuote,startUtf16:start,endUtf16:start+evidenceQuote.length}
    }];
    return {engine:"linguistic-specialist",engineVersion:version,diagnostics:[],evidence:[current]};
  });
  const first=await analyzeRuntime30NarrativeSegment(fixture.bundle,{
    storyId:"story-cross-segment-unknown-source",languageTag:"en",text:firstText
  });
  const second=await analyzeRuntime30NarrativeSegment(fixture.bundle,{
    storyId:"story-cross-segment-unknown-source",languageTag:"en",text:secondText,previous:first.memory
  });
  assert.equal(second.crossSegmentRelationsApplied,0);
  assert.ok(second.crossSegmentRelationAbstentions.some(item=>
    item.startsWith("cross-segment-source-event-not-found-or-unresolved:")
  ));
  assert.equal(second.memory.state.relations.length,0);
});

test("does not accept a cross-segment source event when the runtime has no previous memory", async () => {
  const text="Tom left because of that warning.";
  const evidenceQuote="because of that warning";
  const start=text.indexOf(evidenceQuote);
  const fixture=makeBundle(()=> {
    const current=evidenceFor(text,"current-event-without-history","left","Tom");
    current.payload.candidates[0].narrativeRelations=[{
      fromEventId:"segment-0-event-0",
      kind:"motivates",
      evidence:{text:evidenceQuote,startUtf16:start,endUtf16:start+evidenceQuote.length}
    }];
    return {engine:"linguistic-specialist",engineVersion:version,diagnostics:[],evidence:[current]};
  });
  const result=await analyzeRuntime30NarrativeSegment(fixture.bundle,{
    storyId:"story-cross-segment-no-history",languageTag:"en",text
  });
  assert.equal(result.crossSegmentRelationsApplied,0);
  assert.ok(result.crossSegmentRelationAbstentions.some(item=>
    item.startsWith("cross-segment-requires-previous-memory:")
  ));
  assert.equal(result.memory.state.relations.length,0);
});

test("abstains from cross-segment relations whose explicit evidence quote does not match the current source", async () => {
  const firstText="Mara warned Tom.";
  const secondText="Tom left because of that warning.";
  const evidenceQuote="because of that warning";
  let priorEventId="";
  const start=secondText.indexOf(evidenceQuote);
  const fixture=makeBundle(request=>{
    if(request.text===firstText) return {
      engine:"linguistic-specialist",engineVersion:version,diagnostics:[],
      evidence:[evidenceFor(firstText,"prior-warning-event","warned","Mara")]
    };
    const current=evidenceFor(secondText,"current-departure-event","left","Tom");
    current.payload.candidates[0].narrativeRelations=[{
      fromEventId:priorEventId,
      kind:"motivates",
      evidence:{text:"because of an unrelated cause",startUtf16:start,endUtf16:start+evidenceQuote.length}
    }];
    return {engine:"linguistic-specialist",engineVersion:version,diagnostics:[],evidence:[current]};
  });
  const first=await analyzeRuntime30NarrativeSegment(fixture.bundle,{
    storyId:"story-cross-segment-bad-quote",languageTag:"en",text:firstText
  });
  priorEventId=first.segmentEventIds[0];
  const second=await analyzeRuntime30NarrativeSegment(fixture.bundle,{
    storyId:"story-cross-segment-bad-quote",languageTag:"en",text:secondText,previous:first.memory
  });
  assert.equal(second.crossSegmentRelationsApplied,0);
  assert.ok(second.extraction.abstentions.some(item=>
    item.startsWith("cross-segment-relation-source-evidence-invalid:")
  ));
  assert.equal(second.memory.state.relations.length,0);
});

test("persists a pronoun-subject goal as an unresolved mention hypothesis across story segments", async () => {
  const firstText = "Mara waits outside.";
  const secondText = "She wants to hide the key.";
  const secondSubjectStart = secondText.indexOf("She");
  const predicateStart = secondText.indexOf("wants");
  const valueStart = secondText.indexOf("to hide the key");
  const fixture = makeBundle(request => {
    if (request.text === firstText) {
      return {
        engine: "linguistic-specialist",
        engineVersion: version,
        diagnostics: [],
        evidence: [evidenceFor(firstText, "prior-mara-wait", "waits", "Mara")],
      };
    }
    const evidence = evidenceFor(secondText, "she-goal-event", "wants", "She");
    evidence.span = { start: 0, end: secondText.length };
    evidence.payload.candidates[0].narrativeStates = [{
      predicate: {
        text: "wants", lemma: "want", upos: "VERB",
        startUtf16: predicateStart, endUtf16: predicateStart + "wants".length,
      },
      subject: { text: "She", startUtf16: secondSubjectStart, endUtf16: secondSubjectStart + 3 },
      attribute: "goal",
      value: {
        text: "to hide the key",
        startUtf16: valueStart,
        endUtf16: valueStart + "to hide the key".length,
      },
      evidence: { startUtf16: 0, endUtf16: secondText.length },
    }];
    return {
      engine: "linguistic-specialist",
      engineVersion: version,
      diagnostics: [],
      evidence: [evidence],
    };
  });
  const first = await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-pronoun-goal-continuation",
    languageTag: "en",
    text: firstText,
  });
  const second = await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-pronoun-goal-continuation",
    languageTag: "en",
    text: secondText,
    previous: first.memory,
  });
  const mentionId = "segment-" + firstText.length + "-mention-" +
    secondSubjectStart + "-" + (secondSubjectStart + 3);
  const pronounMention = second.memory.state.characters.find(item => item.id === mentionId);
  assert.ok(pronounMention);
  assert.equal(pronounMention.identityStatus, "mention-only");
  assert.deepEqual(pronounMention.aliases, ["She"]);
  const goal = second.memory.state.states.find(item => item.characterId === mentionId);
  assert.ok(goal);
  assert.equal(goal.attribute, "goal");
  assert.equal(goal.value, "to hide the key");
  assert.equal(goal.status, "candidate");
  assert.equal(goal.atEventId, second.segmentEventIds[0]);
  assert.ok(goal.evidence.every(item =>
    second.memory.sourceText.slice(item.startUtf16, item.endUtf16) === item.quote
  ));
  assert.ok(second.references.candidates.some(item =>
    item.expression.text === "She" && item.candidateCharacterIds.includes("segment-0-mention-0-4")
  ));
  const query = answerRuntime30NarrativeMemoryQuestion(second.memory, {
    kind: "character-state",
    eventId: second.segmentEventIds[0],
    characterId: mentionId,
  });
  assert.equal(query.status, "ambiguous");
  assert.equal(query.answer, null);
  assert.ok(query.evidence.some(item => item.quote === "She wants to hide the key."));
  // The possible antecedent may see the hypothesis, but cannot inherit it as
  // a confirmed goal while the pronoun-to-character link remains provisional.
  const maraQuery = answerRuntime30NarrativeMemoryQuestion(second.memory, {
    kind: "character-state",
    eventId: second.segmentEventIds[0],
    characterId: "segment-0-mention-0-4",
  });
  assert.equal(maraQuery.status, "ambiguous");
  assert.equal(maraQuery.answer, null);
  assert.ok(maraQuery.evidence.some(item => item.quote === "Mara"));
  assert.ok(maraQuery.evidence.some(item => item.quote === "She wants to hide the key."));
  const thirdText = "The guard arrived.";
  await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-pronoun-goal-continuation",
    languageTag: "en",
    text: thirdText,
    previous: second.memory,
  });
  const thirdRequest = fixture.calls.filter(item => item[0] === "linguistic-specialist")[2][1];
  assert.match(thirdRequest.narrativeContext, /"goal"\|"to hide the key"/u);
  assert.match(thirdRequest.narrativeContext, /mention-only/);
});

test("appends later segments, rebases evidence and supplies bounded prior context without inventing identity", async () => {
  const firstText = "Mara opened the gate.";
  const secondText = "She escaped.";
  const fixture = makeBundle(request => ({
    engine: "linguistic-specialist",
    engineVersion: version,
    diagnostics: [],
    evidence: [evidenceFor(
      request.text,
      "segment-event-0",
      request.text === firstText ? "opened" : "escaped",
      request.text === firstText ? "Mara" : "She",
    )],
  }));

  const first = await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-integration-2",
    languageTag: "en",
    text: firstText,
  });
  const second = await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-integration-2",
    languageTag: "en",
    text: secondText,
    previous: first.memory,
  });

  assert.equal(second.memory.sourceText, firstText + secondText);
  assert.equal(second.memory.state.events.length, 2);
  assert.deepEqual(second.segmentEventIds, ["segment-" + firstText.length + "-event-0"]);
  assert.equal(second.memory.state.events[0].id, "segment-0-event-0");
  assert.equal(second.memory.state.events[1].id, second.segmentEventIds[0]);
  assert.notEqual(
    second.memory.state.events[0].evidence[0].evidenceId,
    second.memory.state.events[1].evidence[0].evidenceId,
    "evidence ledger IDs must remain unique across appended segments",
  );
  assert.match(second.memory.state.events[1].evidence[0].evidenceId,
    new RegExp("^segment-" + firstText.length + ":"));
  assert.equal(second.memory.state.events[1].evidence[0].startUtf16,
    firstText.length + secondText.indexOf("escaped"));
  assert.equal(second.memory.state.events[1].arguments[0].evidence[0].startUtf16, firstText.length);
  const priorRequest = fixture.calls.filter(item => item[0] === "linguistic-specialist")[1][1];
  assert.equal(priorRequest.contextBefore, firstText,
    "text-only engines retain the exact verbatim source context");
  assert.match(priorRequest.narrativeContext, /^@R30NCTX1\|lang=/u);
  assert.match(priorRequest.narrativeContext, /\nE\|candidate\|/u);
  assert.match(priorRequest.narrativeContext, /Mara/);
  assert.equal(second.narrativeStatus, "candidate-only");
  assert.equal(second.memory.state.characters.length, 1,
    "the first segment's proper-name mention is retained as a mention node");
  assert.equal(second.references.candidates[0].status, "candidate",
    "a source-compatible pronoun remains provisional rather than a confirmed identity");
  assert.deepEqual(second.references.candidates[0].candidateCharacterIds, ["segment-0-mention-0-4"]);
  assert.equal(second.references.candidates[0].candidateCharacterIdentityStatus, "unique-candidate");
  assert.equal(second.references.candidates[0].candidateCharacterEvidenceStatus, "mention-only");
  assert.equal(second.sameCharacterRelationsApplied,0,
    "a unique antecedent without reviewed shared morphology must not become a same-character graph edge");
  assert.ok(!second.memory.state.relations.some(item=>item.kind==="same-character"));
  assert.deepEqual(second.memory.state.events.map(item => item.participants), [[], []],
    "mention nodes and candidate references must not be promoted to established participants");

  const who = answerRuntime30NarrativeMemoryQuestion(second.memory, {
    kind: "who-participated",
    eventId: second.segmentEventIds[0],
  });
  assert.equal(who.status, "ambiguous");
  assert.equal(who.answer, null);
  assert.match(who.explanation, /provisional hypothesis/i);
  assert.ok(who.evidence.some(item => item.quote === "She"),
    "the queried pronoun span must be returned as evidence");
  assert.ok(who.evidence.some(item => item.quote === "Mara"),
    "the candidate antecedent span must be returned as evidence");

  const happened = answerRuntime30NarrativeMemoryQuestion(second.memory, {
    kind: "what-happened",
    eventId: second.segmentEventIds[0],
  });
  assert.equal(happened.status, "ambiguous");
  assert.equal(happened.answer, null);
  assert.ok(happened.evidence.some(item => item.quote === "escaped"));
});

for (const role of ["co-agent","co-patient","causer"]) {
  test("retains candidate " + role + " evidence in who-participated runtime answers",async()=>{
    const source="Mara helped Tom."; 
    const evidence=evidenceFor(source,"cooperative-role-"+role,"helped","Mara");
    evidence.payload.candidates[0].relations[0].semanticRole=role;
    const fixture=makeBundle(()=>({
      engine:"linguistic-specialist",engineVersion:version,diagnostics:[],evidence:[evidence]
    }));
    const result=await analyzeRuntime30NarrativeSegment(fixture.bundle,{
      storyId:"story-cooperative-role-"+role,languageTag:"en",text:source
    });
    const answer=answerRuntime30NarrativeMemoryQuestion(result.memory,{
      kind:"who-participated",eventId:result.segmentEventIds[0]
    });
    assert.equal(result.memory.state.events[0].arguments[0].role,role);
    assert.equal(answer.status,"ambiguous");
    assert.equal(answer.answer,null);
    assert.ok(answer.evidence.some(item=>item.quote==="Mara"));
  });
}
test("exposes candidate causal links as unresolved hypotheses for candidate story events", () => {
  const source = "Because rain fell, the match stopped.";
  const evidence = (quote, evidenceId) => {
    const startUtf16 = source.indexOf(quote);
    assert.notEqual(startUtf16, -1);
    return {
      startUtf16,
      endUtf16: startUtf16 + quote.length,
      quote,
      evidenceId,
      engine: "linguistic-specialist",
      provenance: ["test-fixture:narrative-memory-query"],
    };
  };
  const state = buildRuntime30NarrativeState({
    storyId: "story-candidate-causal-question",
    languageTag: "en",
    text: source,
    characters: [],
    events: [
      { id: "rain", predicate: "fell", participants: [], status: "candidate", evidence: [evidence("rain fell", "rain-event")] },
      { id: "stopped", predicate: "stopped", participants: [], status: "candidate", evidence: [evidence("match stopped", "match-event")] },
    ],
    relations: [{
      id: "candidate-rain-causes-stop",
      from: "rain",
      to: "stopped",
      kind: "causes",
      status: "candidate",
      evidence: [evidence("Because rain fell", "candidate-causal-link")],
    }],
  });
  const memory = {
    state,
    sourceText: source,
    references: resolveRuntime30NarrativeReferences(state),
  };
  const answer = answerRuntime30NarrativeMemoryQuestion(memory, {
    kind: "why",
    eventId: "stopped",
  });
  assert.equal(answer.status, "ambiguous");
  assert.equal(answer.answer, null);
  assert.match(answer.explanation, /not been confirmed/i);
  assert.ok(answer.evidence.some(item => item.evidenceId === "candidate-causal-link"));
  assert.ok(answer.evidence.some(item => item.evidenceId === "rain-event"));
  assert.ok(answer.evidence.some(item => item.evidenceId === "match-event"));

  const cascade = answerRuntime30NarrativeMemoryQuestion(memory, {
    kind: "what-if-consequences",
    eventId: "rain",
  });
  assert.equal(cascade.status, "ambiguous");
  assert.equal(cascade.answer, null);
  assert.match(cascade.explanation, /candidate, disputed or unknown/i);
  assert.ok(cascade.evidence.some(item => item.evidenceId === "candidate-causal-link"));
});

test("memory queries do not promote candidate character goals when the target event is provisional", () => {
  const source = "Mara hid the key.";
  const start = source.indexOf("Mara hid the key");
  const evidence = {
    startUtf16:start,endUtf16:start+"Mara hid the key".length,quote:"Mara hid the key",
    evidenceId:"candidate-goal-memory",engine:"linguistic-specialist",
    provenance:["test-fixture:candidate-character-trajectory"]
  };
  const state = buildRuntime30NarrativeState({
    storyId:"candidate-character-trajectory",
    languageTag:"en",
    text:source,
    characters:[{id:"mara",aliases:["Mara"],mentions:[{
      ...evidence,startUtf16:0,endUtf16:4,quote:"Mara",evidenceId:"mara-mention"
    }]}],
    events:[{id:"hide",predicate:"hid the key",participants:["mara"],status:"candidate",evidence:[evidence]}],
    relations:[],
    states:[{characterId:"mara",attribute:"goal",value:"keep the key",atEventId:"hide",status:"candidate",evidence:[evidence]}]
  });
  const memory = {state,sourceText:source,references:resolveRuntime30NarrativeReferences(state)};
  const answer = answerRuntime30NarrativeMemoryQuestion(memory,{
    kind:"character-trajectory",eventId:"hide",characterId:"mara",attribute:"goal"
  });
  assert.equal(answer.status,"ambiguous");
  assert.equal(answer.answer,null);
  assert.ok(answer.evidence.some(item=>item.evidenceId==="candidate-goal-memory"));
});

test("keeps the story graph empty when no supported semantic-role frame is returned", async () => {
  const fixture = makeBundle(() => ({
    engine: "linguistic-specialist",
    engineVersion: version,
    diagnostics: [],
    evidence: [],
  }));
  const result = await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-integration-3",
    languageTag: "en",
    text: "A storm arrived.",
  });
  assert.equal(result.extraction.candidates.length, 0);
  assert.equal(result.memory.state.events.length, 0);
  assert.equal(result.narrativeStatus, "insufficient-evidence");
});

test("rejects a corrupted continuation snapshot before sending new text to engines", async () => {
  const source = "Mara opened the gate.";
  const fixture = makeBundle(request => ({
    engine: "linguistic-specialist",
    engineVersion: version,
    diagnostics: [],
    evidence: [evidenceFor(request.text, "event", "opened", "Mara")],
  }));
  const first = await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-integration-4",
    languageTag: "en",
    text: source,
  });
  const callCount = fixture.calls.length;
  const corrupted = {
    ...first.memory,
    sourceText: "x".repeat(first.memory.sourceText.length),
  };
  await assert.rejects(() => analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-integration-4",
    languageTag: "en",
    text: "Then she left.",
    previous: corrupted,
  }), TypeError);
  assert.equal(fixture.calls.length, callCount);
});


test("encrypts and restores narrative story memory with authenticated source-evidence validation", async () => {
  const { encryptRuntime30NarrativeMemory, restoreRuntime30NarrativeMemory } =
    await import("../dist/index.js");
  const source = "Mara opened the gate.";
  const fixture = makeBundle(request => ({
    engine: "linguistic-specialist",
    engineVersion: version,
    diagnostics: [],
    evidence: [evidenceFor(request.text, "persist-event", "opened", "Mara")],
  }));
  const result = await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-private-snapshot",
    languageTag: "en",
    text: source,
  });
  const key = Uint8Array.from({ length: 32 }, (_, index) => index + 1);
  const artifactId = "runtime30-narrative:story-private-snapshot";
  const envelope = encryptRuntime30NarrativeMemory(result.memory, key, artifactId);
  const recovered = restoreRuntime30NarrativeMemory(envelope, key, artifactId);
  assert.equal(recovered.sourceText, source);
  assert.deepEqual(recovered.state.events, result.memory.state.events);
  assert.deepEqual(recovered.state.coverage, result.memory.state.coverage);
  assert.equal(recovered.state.events[0].status, "candidate");
  assert.throws(() => restoreRuntime30NarrativeMemory(envelope, new Uint8Array(32).fill(9), artifactId));
  assert.throws(() => restoreRuntime30NarrativeMemory(envelope, key, artifactId + ":wrong"));
});

test("rejects encrypted narrative memory when ciphertext authentication fails", async () => {
  const { encryptRuntime30NarrativeMemory, restoreRuntime30NarrativeMemory } =
    await import("../dist/index.js");
  const source = "Mara opened the gate.";
  const fixture = makeBundle(request => ({
    engine: "linguistic-specialist",
    engineVersion: version,
    diagnostics: [],
    evidence: [evidenceFor(request.text, "tamper-event", "opened", "Mara")],
  }));
  const result = await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-tamper-snapshot",
    languageTag: "en",
    text: source,
  });
  const key = new Uint8Array(32).fill(17);
  const envelope = encryptRuntime30NarrativeMemory(result.memory, key, "runtime30-narrative:tamper");
  const corruptCiphertext = (envelope.ciphertextBase64[0] === "A" ? "B" : "A") +
    envelope.ciphertextBase64.slice(1);
  assert.throws(() => restoreRuntime30NarrativeMemory(
    { ...envelope, ciphertextBase64: corruptCiphertext }, key, "runtime30-narrative:tamper",
  ));
});


test("keeps same-event pronoun references provisional across encrypted memory restoration", async () => {
  const {
    encryptRuntime30NarrativeMemory,
    restoreRuntime30NarrativeMemory,
  } = await import("../dist/index.js");
  const source = "Mara saw her.";
  const predicateStart = source.indexOf("saw");
  const argument = (text, role, upos, start, end, lemma, evidenceId) => ({
    semanticRole: role,
    supported: true,
    status: "morphology-confirmed",
    predicate: {
      text: "saw",
      lemma: "see",
      upos: "VERB",
      startUtf16: predicateStart,
      endUtf16: predicateStart + 3,
    },
    argument: {
      text,
      lemma,
      upos,
      startUtf16: start,
      endUtf16: end,
      morphologyStatus: "confirmed",
      morphologyAnalyses: [{
        lemma,
        upos,
        featureBundle: "Gender=Fem|Number=Sing|Person=3",
        features: { Gender: ["Fem"], Number: ["Sing"], Person: ["3"] },
        entryIds: ["test-reviewed-morphology"],
        resourceIds: ["test-morphology-resource"],
      }],
      evidenceId,
    },
  });
  const fixture = makeBundle(() => ({
    engine: "linguistic-specialist",
    engineVersion: version,
    diagnostics: [],
    evidence: [{
      evidenceId: "same-event-reference-frame",
      engine: "linguistic-specialist",
      engineVersion: version,
      languageTag: "en",
      layer: "semantic-relations",
      status: "candidate",
      span: { start: 0, end: source.length },
      payload: {
        status: "complete",
        candidates: [{
          frameId: "SEE_TRANSITIVE",
          frameLabel: "an experiencer perceives a participant",
          relations: [
            argument("Mara", "agent", "PROPN", 0, 4, "Mara", "mara-agent"),
            argument("her", "patient", "PRON", 9, 12, "she", "her-patient"),
          ],
        }],
      },
      scoreMeaning: "test-only reviewed semantic mapping",
      sourceKind: "project-owned",
      provenance: ["test-fixture:intra-event-reference"],
    }],
  }));

  const result = await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-intra-event-reference",
    languageTag: "en",
    text: source,
  });
  assert.equal(result.memory.state.events.length, 1);
  assert.equal(result.memory.state.events[0].status, "candidate");
  assert.deepEqual(result.memory.state.events[0].participants, []);
  assert.equal(result.references.referenceCount, 1);
  assert.equal(result.references.candidates[0].status, "candidate");
  assert.equal(result.references.candidates[0].direction, "anaphoric");
  assert.equal(result.references.candidates[0].expression.text, "her");
  assert.equal(result.references.candidates[0].antecedents[0].mention.text, "Mara");
  assert.equal(result.references.candidates[0].antecedents[0].scope, "same-event");

  const key = new Uint8Array(32).fill(31);
  const artifactId = "runtime30-narrative:story-intra-event-reference";
  const envelope = encryptRuntime30NarrativeMemory(result.memory, key, artifactId);
  const restored = restoreRuntime30NarrativeMemory(envelope, key, artifactId);
  assert.deepEqual(restored.references, result.references);
  assert.equal(restored.references.candidates[0].status, "candidate");
  assert.equal(restored.references.candidates[0].antecedents[0].scope, "same-event");
  assert.deepEqual(restored.state.events, result.memory.state.events);
});


test("keeps a registered character as a provisional cross-segment pronoun candidate after encrypted restore", async () => {
  const {
    buildRuntime30NarrativeState,
    resolveRuntime30NarrativeReferences,
    encryptRuntime30NarrativeMemory,
    restoreRuntime30NarrativeMemory,
  } = await import("../dist/index.js");

  const firstText = "Mara entered.";
  const firstNameStart = firstText.indexOf("Mara");
  const firstPredicateStart = firstText.indexOf("entered");
  const nameEvidence = {
    startUtf16: firstNameStart,
    endUtf16: firstNameStart + 4,
    quote: "Mara",
    evidenceId: "mara-first-segment-name",
    engine: "reviewed-test-fixture",
    provenance: ["fixture:registered-character"],
  };
  const firstState = buildRuntime30NarrativeState({
    storyId: "story-registered-character-continuation",
    languageTag: "en",
    text: firstText,
    characters: [{
      id: "mara",
      aliases: ["Mara"],
      mentions: [nameEvidence],
    }],
    events: [{
      id: "first-segment-event",
      predicate: "entered",
      participants: [],
      arguments: [{
        role: "agent",
        text: "Mara",
        lemma: "Mara",
        upos: "PROPN",
        morphologyStatus: "confirmed",
        morphologyAnalyses: [{
          lemma: "Mara",
          upos: "PROPN",
          featureBundle: "Gender=Fem|Number=Sing|Person=3",
          features: { Gender: ["Fem"], Number: ["Sing"], Person: ["3"] },
        }],
        evidence: [nameEvidence],
      }],
      status: "candidate",
      evidence: [{
        startUtf16: firstPredicateStart,
        endUtf16: firstPredicateStart + "entered".length,
        quote: "entered",
        evidenceId: "first-segment-predicate",
        engine: "reviewed-test-fixture",
        provenance: ["fixture:registered-character"],
      }],
    }],
    relations: [],
  });
  const previousMemory = Object.freeze({
    state: firstState,
    sourceText: firstText,
    references: resolveRuntime30NarrativeReferences(firstState),
  });

  const secondText = "She spoke.";
  const fixture = makeBundle(request => {
    const predicateStart = request.text.indexOf("spoke");
    const pronounStart = request.text.indexOf("She");
    return {
      engine: "linguistic-specialist",
      engineVersion: version,
      diagnostics: [],
      evidence: [{
        evidenceId: "second-segment-pronoun-frame",
        engine: "linguistic-specialist",
        engineVersion: version,
        languageTag: "en",
        layer: "semantic-relations",
        status: "candidate",
        span: { start: 0, end: request.text.length },
        payload: {
          status: "complete",
          candidates: [{
            frameId: "SPEAK_AGENT",
            frameLabel: "a participant performs a speech event",
            relations: [{
              semanticRole: "agent",
              supported: true,
              status: "morphology-confirmed",
              predicate: {
                text: "spoke",
                lemma: "speak",
                upos: "VERB",
                startUtf16: predicateStart,
                endUtf16: predicateStart + "spoke".length,
              },
              argument: {
                text: "She",
                lemma: "she",
                upos: "PRON",
                startUtf16: pronounStart,
                endUtf16: pronounStart + 3,
                morphologyStatus: "confirmed",
                morphologyAnalyses: [{
                  lemma: "she",
                  upos: "PRON",
                  featureBundle: "Gender=Fem|Number=Sing|Person=3",
                  features: { Gender: ["Fem"], Number: ["Sing"], Person: ["3"] },
                }],
              },
            }],
          }],
        },
        scoreMeaning: "test-only source-grounded pronoun frame",
        sourceKind: "project-owned",
        provenance: ["test-fixture:cross-segment-character-link"],
      }],
    };
  });

  const result = await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-registered-character-continuation",
    languageTag: "en",
    text: secondText,
    previous: previousMemory,
  });
  assert.equal(result.references.schema, "runtime30-narrative-reference-candidates-v5");
  assert.equal(result.memory.state.characters.length, 1);
  assert.equal(result.references.referenceCount, 1);
  assert.equal(result.references.candidates[0].status, "candidate");
  assert.equal(result.references.candidates[0].direction, "anaphoric");
  assert.equal(result.references.candidates[0].antecedents[0].scope, "cross-event");
  assert.equal(result.references.candidates[0].antecedents[0].characterIdentityStatus, "unique");
  assert.deepEqual(result.references.candidates[0].antecedents[0].characterIds, ["mara"]);
  assert.deepEqual(result.references.candidates[0].candidateCharacterIds, ["mara"]);
  assert.equal(result.references.candidates[0].candidateCharacterIdentityStatus, "unique-candidate");

  const key = new Uint8Array(32).fill(41);
  const artifactId = "runtime30-narrative:registered-character-continuation";
  const envelope = encryptRuntime30NarrativeMemory(result.memory, key, artifactId);
  const restored = restoreRuntime30NarrativeMemory(envelope, key, artifactId);
  assert.deepEqual(restored.references, result.references);
  assert.deepEqual(restored.references.candidates[0].candidateCharacterIds, ["mara"]);
  assert.equal(restored.references.candidates[0].candidateCharacterIdentityStatus, "unique-candidate");
  assert.deepEqual(restored.state.characters, result.memory.state.characters);
});

test("derives a cross-segment anaphoric candidate from preserved specialist morphology", async () => {
  const sourceOne = "Mara entered.";
  const sourceTwo = "She left.";
  const fixture = makeBundle(request => {
    const source = request.text;
    const isFirst = source === sourceOne;
    const predicateText = isFirst ? "entered" : "left";
    const argumentText = isFirst ? "Mara" : "She";
    const predicateStart = source.indexOf(predicateText);
    const argumentStart = source.indexOf(argumentText);
    return {
      engine: "linguistic-specialist",
      engineVersion: version,
      diagnostics: [],
      evidence: [{
        evidenceId: "reference-segment-evidence",
        engine: "linguistic-specialist",
        engineVersion: version,
        languageTag: "en",
        layer: "semantic-relations",
        status: "candidate",
        span: { start: 0, end: source.length },
        payload: {
          status: "complete",
          candidates: [{
            frameId: "REFERENCE_EVENT",
            frameLabel: "participant performs an event",
            relations: [{
              semanticRole: "agent",
              supported: true,
              status: "syntax-supported",
              predicate: {
                text: predicateText, lemma: predicateText, upos: "VERB",
                startUtf16: predicateStart, endUtf16: predicateStart + predicateText.length,
              },
              argument: {
                text: argumentText,
                lemma: isFirst ? "Mara" : "she",
                upos: isFirst ? "PROPN" : "PRON",
                startUtf16: argumentStart,
                endUtf16: argumentStart + argumentText.length,
                morphologyStatus: "confirmed",
                morphologyAnalyses: [{
                  lemma: isFirst ? "Mara" : "she",
                  upos: isFirst ? "PROPN" : "PRON",
                  featureBundle: "Gender=Fem|Number=Sing|Person=3",
                  features: { Gender: ["Fem"], Number: ["Sing"], Person: ["3"] },
                  entryIds: ["test-morphology"],
                  resourceIds: ["test-resource"],
                }],
              },
            }],
          }],
        },
        scoreMeaning: "test-only semantic frame",
        sourceKind: "project-owned",
        provenance: ["test-fixture:narrative-reference"],
      }],
    };
  });
  const first = await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-reference-integration",
    languageTag: "en",
    text: sourceOne,
  });
  const second = await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-reference-integration",
    languageTag: "en",
    text: sourceTwo,
    previous: first.memory,
  });
  assert.equal(second.memory.state.events.length, 2);
  assert.equal(second.references.referenceCount, 1);
  assert.equal(second.references.uniquelyCandidateCount, 1);
  assert.equal(second.references.candidates[0].status, "candidate");
  assert.equal(second.references.candidates[0].antecedents[0].mention.text, "Mara");
  assert.equal(second.references.candidates[0].expression.text, "She");
  assert.equal(second.references.candidates[0].antecedents[0].scope, "cross-event");
  assert.equal(second.memory.references.candidates[0].antecedents[0].mention.text, "Mara");
  assert.equal(second.sameCharacterRelationsApplied,1);
  const link=second.memory.state.relations.find(item=>item.kind==="same-character");
  assert.ok(link);
  assert.equal(link.status,"candidate");
  assert.equal(link.from,first.segmentEventIds[0]);
  assert.equal(link.to,second.segmentEventIds[0]);
  assert.ok(link.evidence.some(item=>item.quote==="Mara"));
  assert.ok(link.evidence.some(item=>item.quote==="She"));
  assert.ok(link.evidence.every(item=>
    (first.memory.sourceText+sourceTwo).slice(item.startUtf16,item.endUtf16)===item.quote
  ));
  assert.equal(second.memory.state.characters.every(item=>item.identityStatus!=="confirmed"),true,
    "a candidate same-character edge must not confirm a character identity");
});


test("does not create a same-character edge when a cross-event pronoun has multiple compatible antecedents", async () => {
  const previousText="Mara entered. Maria arrived.";
  const span=(quote,evidenceId)=>{
    const startUtf16=previousText.indexOf(quote);
    assert.notEqual(startUtf16,-1);
    return {
      startUtf16,endUtf16:startUtf16+quote.length,quote,evidenceId,
      engine:"reviewed-test-fixture",provenance:["fixture:ambiguous-cross-event-reference"]
    };
  };
  const maraMention=span("Mara","mara-mention");
  const mariaMention=span("Maria","maria-mention");
  const state=buildRuntime30NarrativeState({
    storyId:"story-ambiguous-cross-event-reference",
    languageTag:"en",
    text:previousText,
    characters:[
      {id:"mara-mention-node",aliases:["Mara"],identityStatus:"mention-only",mentions:[maraMention]},
      {id:"maria-mention-node",aliases:["Maria"],identityStatus:"mention-only",mentions:[mariaMention]}
    ],
    events:[
      {
        id:"mara-entered",predicate:"entered",participants:[],
        arguments:[{role:"agent",text:"Mara",lemma:"Mara",upos:"PROPN",
          morphologyStatus:"not-supplied",evidence:[maraMention]}],
        status:"candidate",evidence:[span("entered","mara-entered-event")]
      },
      {
        id:"maria-arrived",predicate:"arrived",participants:[],
        arguments:[{role:"agent",text:"Maria",lemma:"Maria",upos:"PROPN",
          morphologyStatus:"not-supplied",evidence:[mariaMention]}],
        status:"candidate",evidence:[span("arrived","maria-arrived-event")]
      }
    ],
    relations:[]
  });
  const previous=Object.freeze({
    state,sourceText:previousText,references:resolveRuntime30NarrativeReferences(state)
  });
  const currentText="She laughed.";
  const fixture=makeBundle(()=>({
    engine:"linguistic-specialist",engineVersion:version,diagnostics:[],
    evidence:[evidenceFor(currentText,"current-laugh-event","laughed","She")]
  }));
  const result=await analyzeRuntime30NarrativeSegment(fixture.bundle,{
    storyId:"story-ambiguous-cross-event-reference",
    languageTag:"en",text:currentText,previous
  });
  assert.equal(result.references.candidates.length,1);
  assert.equal(result.references.candidates[0].status,"ambiguous");
  assert.equal(result.references.candidates[0].antecedents.length,2);
  assert.equal(result.sameCharacterRelationsApplied,0);
  assert.equal(result.memory.state.relations.length,0);
});

test("future candidate character-state hypotheses do not contaminate earlier trajectory queries", () => {
  const source = "Mara hid the key. Mara found the map. Mara opened the gate.";
  const span = (quote, evidenceId) => {
    const startUtf16 = source.indexOf(quote);
    assert.notEqual(startUtf16, -1);
    return {
      startUtf16,
      endUtf16: startUtf16 + quote.length,
      quote,
      evidenceId,
      engine: "test-extractor",
      provenance: ["fixture:future-state-isolation"],
    };
  };
  const state = buildRuntime30NarrativeState({
    storyId: "future-state-must-not-change-past",
    languageTag: "en",
    text: source,
    characters: [{
      id: "mara",
      aliases: ["Mara"],
      mentions: [span("Mara", "mara-character-mention")],
    }],
    events: [
      {
        id: "hide",
        predicate: "hid the key",
        participants: ["mara"],
        timeIndex: 0,
        status: "supported",
        evidence: [span("Mara hid the key.", "hide-event-evidence")],
      },
      {
        id: "find",
        predicate: "found the map",
        participants: ["mara"],
        timeIndex: 1,
        status: "supported",
        evidence: [span("Mara found the map.", "find-event-evidence")],
      },
      {
        id: "open",
        predicate: "opened the gate",
        participants: ["mara"],
        timeIndex: 2,
        status: "supported",
        evidence: [span("Mara opened the gate.", "open-event-evidence")],
      },
    ],
    relations: [],
    states: [{
      characterId: "mara",
      attribute: "goal",
      value: "protect the map",
      atEventId: "open",
      status: "candidate",
      evidence: [span("Mara opened the gate.", "future-goal-candidate")],
    }],
  });
  const memory = {
    state,
    sourceText: source,
    references: resolveRuntime30NarrativeReferences(state),
  };
  const answer = answerRuntime30NarrativeMemoryQuestion(memory, {
    kind: "character-trajectory",
    eventId: "hide",
    characterId: "mara",
    attribute: "goal",
  });
  assert.equal(answer.status, "unknown");
  assert.equal(answer.answer, null);
  assert.ok(!answer.evidence.some(item => item.evidenceId === "future-goal-candidate"));
  assert.match(answer.explanation, /No supported character-state assertions are established/i);
});


test("does not present a supported character state as complete when a same-event candidate may change it", () => {
  const source = "Mara hid the key. Mara found the map.";
  const span = (quote, evidenceId) => {
    const startUtf16 = source.indexOf(quote);
    assert.notEqual(startUtf16, -1);
    return {
      startUtf16,
      endUtf16: startUtf16 + quote.length,
      quote,
      evidenceId,
      engine: "test-extractor",
      provenance: ["fixture:pending-character-state"],
    };
  };
  const state = buildRuntime30NarrativeState({
    storyId: "pending-character-state-must-remain-visible",
    languageTag: "en",
    text: source,
    characters: [{
      id: "mara",
      aliases: ["Mara"],
      identityStatus: "confirmed",
      mentions: [span("Mara", "mara-pending-state-mention")],
    }],
    events: [
      {
        id: "hide",
        predicate: "hid the key",
        participants: ["mara"],
        timeIndex: 0,
        status: "supported",
        evidence: [span("Mara hid the key.", "hide-supported-event")],
      },
      {
        id: "find",
        predicate: "found the map",
        participants: ["mara"],
        timeIndex: 1,
        status: "supported",
        evidence: [span("Mara found the map.", "find-supported-event")],
      },
    ],
    relations: [],
    states: [
      {
        characterId: "mara",
        attribute: "goal",
        value: "hide the key",
        atEventId: "hide",
        status: "supported",
        evidence: [span("hid the key", "hide-supported-goal")],
      },
      {
        characterId: "mara",
        attribute: "goal",
        value: "find the map",
        atEventId: "find",
        status: "candidate",
        evidence: [span("found the map", "find-candidate-goal")],
      },
    ],
  });
  const memory = {
    state,
    sourceText: source,
    references: resolveRuntime30NarrativeReferences(state),
  };
  const answer = answerRuntime30NarrativeMemoryQuestion(memory, {
    kind: "character-state",
    eventId: "find",
    characterId: "mara",
  });
  assert.equal(answer.status, "ambiguous");
  assert.equal(answer.answer, null);
  assert.ok(answer.evidence.some(item => item.evidenceId === "hide-supported-goal"));
  assert.ok(answer.evidence.some(item => item.evidenceId === "find-candidate-goal"));
  assert.match(answer.explanation, /not demonstrably later/i);
});

test("does not let a demonstrably future candidate state contaminate an earlier character-state query", () => {
  const source = "Mara hid the key. Mara found the map. Mara opened the gate.";
  const span = (quote, evidenceId) => {
    const startUtf16 = source.indexOf(quote);
    assert.notEqual(startUtf16, -1);
    return {
      startUtf16,
      endUtf16: startUtf16 + quote.length,
      quote,
      evidenceId,
      engine: "test-extractor",
      provenance: ["fixture:future-character-state"],
    };
  };
  const state = buildRuntime30NarrativeState({
    storyId: "future-character-state-isolated",
    languageTag: "en",
    text: source,
    characters: [{
      id: "mara",
      aliases: ["Mara"],
      identityStatus: "confirmed",
      mentions: [span("Mara", "mara-future-state-mention")],
    }],
    events: [
      { id: "hide", predicate: "hid the key", participants: ["mara"], timeIndex: 0, status: "supported", evidence: [span("Mara hid the key.", "future-hide-event")] },
      { id: "find", predicate: "found the map", participants: ["mara"], timeIndex: 1, status: "supported", evidence: [span("Mara found the map.", "future-find-event")] },
      { id: "open", predicate: "opened the gate", participants: ["mara"], timeIndex: 2, status: "candidate", evidence: [span("Mara opened the gate.", "future-open-event")] },
    ],
    relations: [],
    states: [
      { characterId: "mara", attribute: "mood", value: "calm", atEventId: "hide", status: "supported", evidence: [span("hid the key", "future-supported-mood")] },
      { characterId: "mara", attribute: "mood", value: "determined", atEventId: "open", status: "candidate", evidence: [span("opened the gate", "future-candidate-mood")] },
    ],
  });
  const memory = {
    state,
    sourceText: source,
    references: resolveRuntime30NarrativeReferences(state),
  };
  const answer = answerRuntime30NarrativeMemoryQuestion(memory, {
    kind: "character-state",
    eventId: "find",
    characterId: "mara",
  });
  assert.equal(answer.status, "answered");
  assert.match(answer.answer, /mood=calm/);
  assert.ok(!answer.evidence.some(item => item.evidenceId === "future-candidate-mood"));
});


test("uses transitive temporal paths once to isolate later candidate states from earlier queries", () => {
  const source = "Mara hid the key. Mara found the map. Mara opened the gate.";
  const span = (quote, evidenceId) => {
    const startUtf16 = source.indexOf(quote);
    assert.notEqual(startUtf16, -1);
    return {
      startUtf16,
      endUtf16: startUtf16 + quote.length,
      quote,
      evidenceId,
      engine: "test-extractor",
      provenance: ["fixture:transitive-temporal-state"],
    };
  };
  const state = buildRuntime30NarrativeState({
    storyId: "transitive-temporal-state",
    languageTag: "en",
    text: source,
    characters: [{
      id: "mara",
      aliases: ["Mara"],
      identityStatus: "confirmed",
      mentions: [span("Mara", "mara-transitive-mention")],
    }],
    events: [
      {id:"hide",predicate:"hid the key",participants:["mara"],status:"supported",evidence:[span("Mara hid the key.","hide-transitive-event")]},
      {id:"find",predicate:"found the map",participants:["mara"],status:"supported",evidence:[span("Mara found the map.","find-transitive-event")]},
      {id:"open",predicate:"opened the gate",participants:["mara"],status:"supported",evidence:[span("Mara opened the gate.","open-transitive-event")]},
    ],
    relations: [
      {id:"hide-before-find",from:"hide",to:"find",kind:"before",status:"supported",evidence:[span("hid the key","hide-before-find-evidence")]},
      {id:"find-before-open",from:"find",to:"open",kind:"before",status:"supported",evidence:[span("opened the gate","find-before-open-evidence")]},
    ],
    states: [
      {characterId:"mara",attribute:"mood",value:"calm",atEventId:"hide",status:"supported",evidence:[span("hid the key","hide-supported-mood")]},
      {characterId:"mara",attribute:"mood",value:"determined",atEventId:"open",status:"candidate",evidence:[span("opened the gate","open-candidate-mood")]},
    ],
  });
  const memory = {
    state,
    sourceText: source,
    references: resolveRuntime30NarrativeReferences(state),
  };
  const answer = answerRuntime30NarrativeMemoryQuestion(memory, {
    kind:"character-state",
    eventId:"hide",
    characterId:"mara",
  });
  assert.equal(answer.status,"answered");
  assert.match(answer.answer,/mood=calm/);
  assert.ok(!answer.evidence.some(item=>item.evidenceId==="open-candidate-mood"));
});

test("routes story-wide overview questions through validated narrative memory", () => {
  const source = "Mara hid the key. Mara found the map.";
  const span = (quote, evidenceId) => {
    const startUtf16 = source.indexOf(quote);
    assert.notEqual(startUtf16, -1);
    return {
      startUtf16,
      endUtf16: startUtf16 + quote.length,
      quote,
      evidenceId,
      engine: "test-extractor",
      provenance: ["fixture:memory-story-overview"],
    };
  };
  const state = buildRuntime30NarrativeState({
    storyId: "memory-story-overview",
    languageTag: "en",
    text: source,
    characters: [{
      id: "mara",
      aliases: ["Mara"],
      identityStatus: "confirmed",
      mentions: [span("Mara", "mara-overview-mention")],
    }],
    events: [
      {
        id: "hide",
        predicate: "hid the key",
        participants: ["mara"],
        timeIndex: 0,
        status: "supported",
        evidence: [span("Mara hid the key.", "memory-hide-event")],
      },
      {
        id: "find",
        predicate: "found the map",
        participants: ["mara"],
        timeIndex: 1,
        status: "supported",
        evidence: [span("Mara found the map.", "memory-find-event")],
      },
    ],
    relations: [{
      id: "hide-before-find",
      from: "hide",
      to: "find",
      kind: "before",
      status: "supported",
      evidence: [span("Mara hid the key.", "memory-hide-before-find")],
    }],
  });
  const memory = {
    state,
    sourceText: source,
    references: resolveRuntime30NarrativeReferences(state),
  };
  const answer = answerRuntime30NarrativeMemoryQuestion(memory, {
    kind: "story-overview",
  });
  assert.equal(answer.status, "answered");
  assert.ok(answer.answer.indexOf("hid the key [Mara]") < answer.answer.indexOf("found the map [Mara]"));
  assert.ok(answer.evidence.some(item => item.evidenceId === "memory-hide-event"));
  assert.ok(answer.evidence.some(item => item.evidenceId === "memory-find-event"));
  assert.match(answer.explanation, /supported event and character-state assertions/i);
});


test("retains source-grounded candidate character states across segments and encrypted recovery", async () => {
  const firstText = "Mara wants to hide the key.";
  const predicateStart = firstText.indexOf("wants");
  const valueStart = firstText.indexOf("to hide the key");
  const stateEvidence = evidenceFor(firstText, "narrative-state-runtime", "wants", "Mara");
  stateEvidence.payload.candidates[0].narrativeStates = [{
    predicate: {
      text: "wants", lemma: "want", upos: "VERB",
      startUtf16: predicateStart, endUtf16: predicateStart + "wants".length,
    },
    subject: { text: "Mara", startUtf16: 0, endUtf16: 4 },
    attribute: "goal",
    value: {
      text: "to hide the key",
      startUtf16: valueStart,
      endUtf16: valueStart + "to hide the key".length,
    },
    evidence: { startUtf16: 0, endUtf16: firstText.length },
  }];
  const firstFixture = makeBundle(() => ({
    engine: "linguistic-specialist",
    engineVersion: version,
    diagnostics: [],
    evidence: [stateEvidence],
  }));
  const first = await analyzeRuntime30NarrativeSegment(firstFixture.bundle, {
    storyId: "runtime-narrative-state-persistence",
    languageTag: "en",
    text: firstText,
  });
  assert.equal(first.memory.state.states.length, 1);
  assert.equal(first.memory.state.states[0].status, "candidate");
  assert.equal(first.memory.state.states[0].characterId, "segment-0-mention-0-4");
  assert.equal(first.memory.state.states[0].atEventId, first.segmentEventIds[0]);
  assert.equal(first.memory.state.characters[0].identityStatus, "mention-only");
  assert.equal(first.memory.state.states[0].evidence[0].quote, firstText);

  const secondFixture = makeBundle(() => ({
    engine: "linguistic-specialist",
    engineVersion: version,
    diagnostics: [],
    evidence: [],
  }));
  const second = await analyzeRuntime30NarrativeSegment(secondFixture.bundle, {
    storyId: "runtime-narrative-state-persistence",
    languageTag: "en",
    text: " She remembers the promise.",
    previous: first.memory,
  });
  assert.equal(second.memory.state.states.length, 1);
  assert.equal(second.memory.state.states[0].evidence[0].startUtf16, 0);
  assert.equal(second.memory.state.states[0].evidence[0].quote, firstText);
  assert.equal(second.memory.state.states[0].status, "candidate");

  const { encryptRuntime30NarrativeMemory, restoreRuntime30NarrativeMemory } =
    await import("../dist/index.js");
  const key = new Uint8Array(32).fill(7);
  const artifactId = "runtime30-narrative-state-candidate-persistence";
  const envelope = encryptRuntime30NarrativeMemory(second.memory, key, artifactId);
  const restored = restoreRuntime30NarrativeMemory(envelope, key, artifactId);
  assert.deepEqual(restored.state.states, second.memory.state.states);
  assert.equal(restored.state.characters[0].identityStatus, "mention-only");
});


test("links repeated proper-name mentions across segments without merging character identities", async () => {
  const firstText = "Mara entered.";
  const secondText = "Mara returned.";
  const fixture = makeBundle(request => ({
    engine: "linguistic-specialist",
    engineVersion: version,
    diagnostics: [],
    evidence: [evidenceFor(
      request.text,
      "repeated-name-segment-evidence",
      request.text === firstText ? "entered" : "returned",
      "Mara",
    )],
  }));
  const first = await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-repeated-name-continuity",
    languageTag: "en",
    text: firstText,
  });
  const second = await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-repeated-name-continuity",
    languageTag: "en",
    text: secondText,
    previous: first.memory,
  });

  assert.equal(second.memory.state.events.length, 2);
  assert.equal(second.memory.state.characters.length, 2);
  assert.equal(second.sameCharacterRelationsApplied, 1);
  assert.equal(second.memory.state.relations.length, 1);
  const candidateEdge = second.memory.state.relations[0];
  assert.equal(candidateEdge.kind, "same-character");
  assert.equal(candidateEdge.status, "candidate");
  assert.equal(candidateEdge.from, first.segmentEventIds[0]);
  assert.equal(candidateEdge.to, second.segmentEventIds[0]);
  assert.ok(candidateEdge.evidence.some(item =>
    item.provenance.includes("cross-segment-reference-kind:repeated-name")
  ));
  assert.ok(candidateEdge.evidence.some(item =>
    item.provenance.includes("same-name-coincidence-not-identity")
  ));
  assert.ok(candidateEdge.evidence.every(item =>
    second.memory.sourceText.slice(item.startUtf16, item.endUtf16) === item.quote
  ));
  assert.deepEqual(
    second.memory.state.characters.map(item => item.identityStatus),
    ["mention-only", "mention-only"],
  );
  assert.deepEqual(second.memory.state.events.map(item => item.participants), [[], []]);
  assert.equal(second.references.pronounReferenceCount, 0);
  assert.equal(second.references.repeatedNameCandidateCount, 1);
  const candidate = second.references.candidates[0];
  assert.equal(candidate.kind, "repeated-name");
  assert.equal(candidate.status, "candidate");
  assert.equal(candidate.expression.text, "Mara");
  assert.equal(candidate.antecedents[0].mention.text, "Mara");
  assert.equal(candidate.antecedents[0].scope, "cross-event");
  assert.equal(candidate.candidateCharacterIdentityStatus, "unique-candidate");
  assert.equal(candidate.candidateCharacterEvidenceStatus, "mention-only");
  assert.match(candidate.explanation, /different people can share a name/i);

  const who = answerRuntime30NarrativeMemoryQuestion(second.memory, {
    kind: "who-participated",
    eventId: second.segmentEventIds[0],
  });
  assert.equal(who.status, "ambiguous");
  assert.equal(who.answer, null);
  assert.match(who.explanation, /provisional hypothesis/i);
  assert.ok(who.evidence.some(item => item.quote === "Mara" &&
    item.startUtf16 === firstText.indexOf("Mara")));
  assert.ok(who.evidence.some(item => item.quote === "Mara" &&
    item.startUtf16 === firstText.length + secondText.indexOf("Mara")));
});


test("surfaces a repeated-name character goal as ambiguous without transferring the state to the prior mention", async () => {
  const firstText = "Mara waits outside.";
  const secondText = "Mara wants to hide the key.";
  const predicateStart = secondText.indexOf("wants");
  const subjectStart = secondText.indexOf("Mara");
  const valueStart = secondText.indexOf("to hide the key");
  const fixture = makeBundle(request => {
    if (request.text === firstText) {
      return {
        engine: "linguistic-specialist",
        engineVersion: version,
        diagnostics: [],
        evidence: [evidenceFor(firstText, "mara-prior-wait", "waits", "Mara")],
      };
    }
    const evidence = evidenceFor(secondText, "mara-current-goal", "wants", "Mara");
    evidence.payload.candidates[0].narrativeStates = [{
      predicate: {
        text: "wants", lemma: "want", upos: "VERB",
        startUtf16: predicateStart, endUtf16: predicateStart + "wants".length,
      },
      subject: {
        text: "Mara", startUtf16: subjectStart, endUtf16: subjectStart + "Mara".length,
      },
      attribute: "goal",
      value: {
        text: "to hide the key",
        startUtf16: valueStart,
        endUtf16: valueStart + "to hide the key".length,
      },
      evidence: { startUtf16: 0, endUtf16: secondText.length },
    }];
    return {
      engine: "linguistic-specialist",
      engineVersion: version,
      diagnostics: [],
      evidence: [evidence],
    };
  });

  const first = await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-repeated-name-state",
    languageTag: "en",
    text: firstText,
  });
  const priorCharacterId = first.memory.state.characters[0].id;
  const second = await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-repeated-name-state",
    languageTag: "en",
    text: secondText,
    previous: first.memory,
  });
  const stateHypothesis = second.memory.state.states.find(item => item.attribute === "goal");
  assert.ok(stateHypothesis);
  assert.equal(stateHypothesis.status, "candidate");
  assert.notEqual(stateHypothesis.characterId, priorCharacterId);
  const currentMention = second.memory.state.characters.find(item =>
    item.id === stateHypothesis.characterId
  );
  assert.ok(currentMention);
  assert.equal(currentMention.identityStatus, "mention-only");
  assert.equal(second.sameCharacterRelationsApplied, 1);

  const answer = answerRuntime30NarrativeMemoryQuestion(second.memory, {
    kind: "character-state",
    eventId: second.segmentEventIds[0],
    characterId: priorCharacterId,
  });
  assert.equal(answer.status, "ambiguous");
  assert.equal(answer.answer, null);
  assert.ok(answer.evidence.some(item => item.quote === "Mara"));
  assert.ok(answer.evidence.some(item => item.quote === "Mara wants to hide the key."));
});

test("does not project a repeated-name event edge when multiple prior name mentions are possible", async () => {
  const firstText = "Mara entered. Mara waited.";
  const secondText = "Mara returned.";
  const fixture = makeBundle(request => {
    if (request.text === firstText) {
      const firstEvidence = evidenceFor(
        firstText, "mara-entered-prior", "entered", "Mara"
      );
      const secondEvidence = evidenceFor(
        firstText, "mara-waited-prior", "waited", "Mara"
      );
      const secondNameStart = firstText.indexOf("Mara", firstText.indexOf("Mara") + 1);
      secondEvidence.payload.candidates[0].relations[0].argument.startUtf16 = secondNameStart;
      secondEvidence.payload.candidates[0].relations[0].argument.endUtf16 =
        secondNameStart + "Mara".length;
      return {
        engine: "linguistic-specialist",
        engineVersion: version,
        diagnostics: [],
        evidence: [firstEvidence, secondEvidence],
      };
    }
    return {
      engine: "linguistic-specialist",
      engineVersion: version,
      diagnostics: [],
      evidence: [evidenceFor(secondText, "mara-returned-current", "returned", "Mara")],
    };
  });
  const first = await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-ambiguous-repeated-name",
    languageTag: "en",
    text: firstText,
  });
  const second = await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-ambiguous-repeated-name",
    languageTag: "en",
    text: secondText,
    previous: first.memory,
  });
  assert.equal(second.references.repeatedNameCandidateCount, 2);
  const currentMentionStart = firstText.length + secondText.indexOf("Mara");
  const currentCandidate = second.references.candidates.find(candidate =>
    candidate.kind === "repeated-name" &&
    candidate.expression.startUtf16 === currentMentionStart
  );
  assert.ok(currentCandidate);
  assert.equal(currentCandidate.status, "ambiguous");
  assert.equal(currentCandidate.direction, "anaphoric");
  assert.equal(currentCandidate.antecedents.length, 2);
  assert.equal(second.sameCharacterRelationsApplied, 0);
  assert.equal(second.memory.state.relations.length, 0);
  assert.equal(second.memory.state.characters.every(item =>
    item.identityStatus === "mention-only"
  ), true);
});


test("passes repeated-name identity candidates and mention IDs into bounded specialist context", async () => {
  const firstText = "Mara entered.";
  const secondText = "Mara returned.";
  const fixture = makeBundle(request => {
    if (request.text === firstText) {
      return {
        engine:"linguistic-specialist",engineVersion:version,diagnostics:[],
        evidence:[evidenceFor(firstText,"context-mara-entered","entered","Mara")]
      };
    }
    if (request.text === secondText) {
      return {
        engine:"linguistic-specialist",engineVersion:version,diagnostics:[],
        evidence:[evidenceFor(secondText,"context-mara-returned","returned","Mara")]
      };
    }
    return {engine:"linguistic-specialist",engineVersion:version,diagnostics:[],evidence:[]};
  });
  const first = await analyzeRuntime30NarrativeSegment(fixture.bundle,{
    storyId:"story-repeated-name-context",languageTag:"en",text:firstText
  });
  const second = await analyzeRuntime30NarrativeSegment(fixture.bundle,{
    storyId:"story-repeated-name-context",languageTag:"en",text:secondText,previous:first.memory
  });
  const currentStart = firstText.length + secondText.indexOf("Mara");
  const currentCandidate = second.references.candidates.find(candidate =>
    candidate.kind==="repeated-name" && candidate.expression.startUtf16===currentStart
  );
  assert.ok(currentCandidate);
  assert.equal(currentCandidate.candidateCharacterIdentityStatus,"unique-candidate");
  assert.equal(currentCandidate.candidateCharacterIds.length,1);
  const third = await analyzeRuntime30NarrativeSegment(fixture.bundle,{
    storyId:"story-repeated-name-context",languageTag:"en",text:"She smiled.",previous:second.memory
  });
  const specialistCalls = fixture.calls.filter(item=>item[0]==="linguistic-specialist");
  const context = specialistCalls.at(-1)[1].narrativeContext;
  assert.ok(context.includes('H|candidate|repeated-name|anaphoric|"Mara"'));
  assert.ok(context.includes("candidateIdentity=unique-candidate"));
  const stableMentionId = "segment-0-mention-0-4";
  assert.ok(context.includes('candidateIds=["' + stableMentionId + '"]'));
  assert.ok(context.includes('"mention-only",["' + stableMentionId + '"]'));
  assert.ok(third.memory.state.characters.some(character => character.id === stableMentionId));
  assert.ok(third.memory.state.events.length >= second.memory.state.events.length);
});

test("provides bounded graph context and reserves specialist context capacity for long incoming segments", async () => {
  const firstText = "Mara opened the gate." + " ".repeat(70_000) + "End.";
  const secondText = "The next chapter begins " + "x".repeat(4_096);
  const fixture = makeBundle(request => request.text === firstText
    ? {
        engine: "linguistic-specialist",
        engineVersion: version,
        diagnostics: [],
        evidence: [evidenceFor(firstText, "long-story-first-event", "opened", "Mara")],
      }
    : {
        engine: "linguistic-specialist",
        engineVersion: version,
        diagnostics: [],
        evidence: [],
      });

  const first = await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "long-story-context-window",
    languageTag: "en",
    text: firstText,
  });
  const second = await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "long-story-context-window",
    languageTag: "en",
    text: secondText,
    previous: first.memory,
  });
  const request = fixture.calls.filter(item => item[0] === "linguistic-specialist")[1][1];
  assert.ok(request.contextBefore.length + request.narrativeContext.length + 4 + secondText.length <= 65_536,
    "source context, structured graph context and target segment must fit the specialist context window");
  assert.match(request.narrativeContext, /^@R30NCTX1\|/u);
  // The specialist supplied the grounded predicate "opened"; do not
  // synthesize the unannotated object phrase "the gate" into the graph.
  assert.match(request.narrativeContext, /\nE\|candidate\|.*"opened"/u);
  assert.ok(request.contextBefore.endsWith("End."),
    "the most recent verbatim source tail remains intact");
});


test("passes an accredited chronology to the specialist in verified temporal order, not event-ingestion order", async () => {
  const source = "Mara entered. Later the door closed. Finally the room emptied.";
  const span = (quote, evidenceId) => {
    const startUtf16 = source.indexOf(quote);
    assert.notEqual(startUtf16, -1);
    return {
      startUtf16,
      endUtf16: startUtf16 + quote.length,
      quote,
      evidenceId,
      engine: "reviewed-test-fixture",
      provenance: ["fixture:chronology-summary"],
    };
  };
  const state = buildRuntime30NarrativeState({
    storyId: "story-accredited-chronology-context",
    languageTag: "en",
    text: source,
    characters: [],
    events: [
      {
        id: "room-empty",
        predicate: "the room emptied",
        participants: [],
        timeIndex: 3,
        status: "supported",
        evidence: [span("the room emptied", "room-empty-evidence")],
      },
      {
        id: "door-close",
        predicate: "the door closed",
        participants: [],
        timeIndex: 2,
        status: "supported",
        evidence: [span("the door closed", "door-close-evidence")],
      },
      {
        id: "mara-enter",
        predicate: "Mara entered",
        participants: [],
        timeIndex: 1,
        status: "supported",
        evidence: [span("Mara entered", "mara-enter-evidence")],
      },
    ],
    relations: [],
  });
  assert.deepEqual(state.chronologicalEventIds, ["mara-enter", "door-close", "room-empty"]);
  const previous = Object.freeze({
    state,
    sourceText: source,
    references: resolveRuntime30NarrativeReferences(state),
  });
  const fixture = makeBundle(() => ({
    engine: "linguistic-specialist",
    engineVersion: version,
    diagnostics: [],
    evidence: [],
  }));
  await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-accredited-chronology-context",
    languageTag: "en",
    text: "The lights went out.",
    previous,
  });
  const context = fixture.calls.find(item => item[0] === "linguistic-specialist")[1].narrativeContext;
  const timeline = context.slice(context.indexOf("\nTL|complete|"));
  assert.ok(timeline.indexOf("Mara entered") < timeline.indexOf("the door closed"));
  assert.ok(timeline.indexOf("the door closed") < timeline.indexOf("the room emptied"));
  assert.match(timeline, /"Mara entered","mara-enter-evidence"/u);
  assert.match(timeline, /"the door closed","door-close-evidence"/u);
  assert.doesNotMatch(timeline, /ingestion order is not chronology/u);
});

test("preserves partial temporal constraints and explicitly withholds a complete chronology", async () => {
  const source = "Mara entered. The door closed. The room emptied.";
  const span = (quote, evidenceId) => {
    const startUtf16 = source.indexOf(quote);
    assert.notEqual(startUtf16, -1);
    return {
      startUtf16,
      endUtf16: startUtf16 + quote.length,
      quote,
      evidenceId,
      engine: "reviewed-test-fixture",
      provenance: ["fixture:partial-chronology-summary"],
    };
  };
  const state = buildRuntime30NarrativeState({
    storyId: "story-partial-chronology-context",
    languageTag: "en",
    text: source,
    characters: [],
    events: [
      {
        id: "room-empty",
        predicate: "the room emptied",
        participants: [],
        status: "supported",
        evidence: [span("The room emptied", "room-empty-evidence")],
      },
      {
        id: "door-close",
        predicate: "the door closed",
        participants: [],
        status: "supported",
        evidence: [span("The door closed", "door-close-evidence")],
      },
      {
        id: "mara-enter",
        predicate: "Mara entered",
        participants: [],
        status: "supported",
        evidence: [span("Mara entered", "mara-enter-evidence")],
      },
    ],
    relations: [
      {
        id: "enter-before-door",
        from: "mara-enter",
        to: "door-close",
        kind: "before",
        status: "supported",
        evidence: [span("Mara entered", "enter-before-door-evidence")],
      },
      {
        id: "door-after-room-candidate",
        from: "room-empty",
        to: "door-close",
        kind: "after",
        status: "candidate",
        evidence: [span("The door closed", "door-after-room-candidate-evidence")],
      },
    ],
  });
  assert.deepEqual(state.chronologicalEventIds, []);
  const previous = Object.freeze({
    state,
    sourceText: source,
    references: resolveRuntime30NarrativeReferences(state),
  });
  const fixture = makeBundle(() => ({
    engine: "linguistic-specialist",
    engineVersion: version,
    diagnostics: [],
    evidence: [],
  }));
  await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-partial-chronology-context",
    languageTag: "en",
    text: "The windows opened.",
    previous,
  });
  const context = fixture.calls.find(item => item[0] === "linguistic-specialist")[1].narrativeContext;
  assert.match(context, /TL\|unaccredited\|no-complete-supported-total-order/u);
  assert.match(context, /^@R30NCTX1\|lang="en"/u);
  assert.match(context, /TC\|supported\|before\|"Mara entered"\|"the door closed"\|id="enter-before-door"\|src=\[\["Mara entered","enter-before-door-evidence"\]\]/u);
  assert.match(context, /TC\|candidate\|after\|"the room emptied"\|"the door closed"\|id="door-after-room-candidate"\|src=\[\["The door closed","door-after-room-candidate-evidence"\]\]/u);
  assert.doesNotMatch(context, /TL\|complete\|/u);
});


test("includes affected event identities and evidence anchors for temporal cycles in specialist context", async () => {
  const source = "Mara entered. The door closed.";
  const span = (quote, evidenceId) => {
    const startUtf16 = source.indexOf(quote);
    assert.notEqual(startUtf16, -1);
    return {
      startUtf16,
      endUtf16: startUtf16 + quote.length,
      quote,
      evidenceId,
      engine: "reviewed-test-fixture",
      provenance: ["fixture:temporal-cycle-context"],
    };
  };
  const state = buildRuntime30NarrativeState({
    storyId: "story-temporal-cycle-context",
    languageTag: "en",
    text: source,
    characters: [],
    events: [
      {
        id: "enter",
        predicate: "Mara entered",
        participants: [],
        status: "supported",
        evidence: [span("Mara entered", "enter-event-evidence")],
      },
      {
        id: "close",
        predicate: "the door closed",
        participants: [],
        status: "supported",
        evidence: [span("The door closed", "close-event-evidence")],
      },
    ],
    relations: [
      {
        id: "enter-before-close",
        from: "enter",
        to: "close",
        kind: "before",
        status: "supported",
        evidence: [span("Mara entered", "enter-before-close-evidence")],
      },
      {
        id: "close-before-enter",
        from: "close",
        to: "enter",
        kind: "before",
        status: "supported",
        evidence: [span("The door closed", "close-before-enter-evidence")],
      },
    ],
  });
  assert.ok(state.issues.some(issue => issue.code === "TEMPORAL_CYCLE"));
  const previous = Object.freeze({
    state,
    sourceText: source,
    references: resolveRuntime30NarrativeReferences(state),
  });
  const fixture = makeBundle(() => ({
    engine: "linguistic-specialist",
    engineVersion: version,
    diagnostics: [],
    evidence: [],
  }));
  await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-temporal-cycle-context",
    languageTag: "en",
    text: "The room emptied.",
    previous,
  });
  const context = fixture.calls.find(item => item[0] === "linguistic-specialist")[1].narrativeContext;
  assert.match(context, /TL\|unaccredited\|no-complete-supported-total-order/u);
  assert.match(context, /W\|error\|TEMPORAL_CYCLE/u);
  assert.match(context, /subjects=\[\["Mara entered","enter"\],\["the door closed","close"\]\]/u);
  assert.match(context, /TC\|supported\|before\|"Mara entered"\|"the door closed"/u);
  assert.match(context, /TC\|supported\|before\|"the door closed"\|"Mara entered"/u);
  assert.match(context, /enter-before-close-evidence/u);
  assert.match(context, /close-before-enter-evidence/u);
});


test("keeps non-English source predicates and evidence in locale-neutral graph context", async () => {
  const source = "玛拉进入房间。随后门关上。";
  const span = (quote, evidenceId) => {
    const startUtf16 = source.indexOf(quote);
    assert.notEqual(startUtf16, -1);
    return {
      startUtf16,
      endUtf16: startUtf16 + quote.length,
      quote,
      evidenceId,
      engine: "reviewed-test-fixture",
      provenance: ["fixture:zh-narrative-context"],
    };
  };
  const state = buildRuntime30NarrativeState({
    storyId: "story-zh-context",
    languageTag: "zh",
    text: source,
    characters: [{
      id: "mala",
      aliases: ["玛拉"],
      identityStatus: "confirmed",
      mentions: [span("玛拉", "zh-mara-mention")],
    }],
    events: [
      {
        id: "door-close",
        predicate: "门关上",
        participants: [],
        timeIndex: 2,
        status: "supported",
        evidence: [span("门关上", "zh-door-close-evidence")],
      },
      {
        id: "mara-enter",
        predicate: "玛拉进入房间",
        participants: ["mala"],
        timeIndex: 1,
        status: "supported",
        evidence: [span("玛拉进入房间", "zh-mara-enter-evidence")],
      },
    ],
    relations: [{
      id: "mara-before-door",
      from: "mara-enter",
      to: "door-close",
      kind: "before",
      status: "supported",
      evidence: [span("随后", "zh-temporal-link-evidence")],
    }],
  });
  const previous = Object.freeze({
    state,
    sourceText: source,
    references: resolveRuntime30NarrativeReferences(state),
  });
  const fixture = makeBundle(() => ({
    engine: "linguistic-specialist",
    engineVersion: version,
    diagnostics: [],
    evidence: [],
  }));
  await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-zh-context",
    languageTag: "zh",
    text: "灯熄灭了。",
    previous,
  });
  const context = fixture.calls.find(item => item[0] === "linguistic-specialist")[1].narrativeContext;
  assert.match(context, /^@R30NCTX1\|lang="zh"/u);
  assert.match(context, /"玛拉进入房间"/u);
  assert.match(context, /"门关上"/u);
  assert.match(context, /zh-mara-enter-evidence/u);
  assert.match(context, /TL\|complete\|/u);
  assert.doesNotMatch(context, /CHARACTER MENTIONS|EVENT ASSERTIONS|supported event sequence|event ingestion order is not chronology/u);
});


test("retains an older recurrent character when recent story events still reference that identity", async () => {
  const names = ["Mara", ...Array.from({ length: 39 }, (_, index) => "Person" + String(index + 1).padStart(2, "0"))];
  const source = names.join(" ") + " gathered.";
  const characters = names.map((name, index) => {
    const startUtf16 = source.indexOf(name);
    return {
      id: index === 0 ? "lead-mara" : "character-" + String(index).padStart(2, "0"),
      aliases: [name],
      identityStatus: index === 0 ? "confirmed" : "mention-only",
      mentions: [{
        startUtf16,
        endUtf16: startUtf16 + name.length,
        quote: name,
        evidenceId: "mention-" + String(index),
        engine: "reviewed-test-fixture",
        provenance: ["fixture:long-cast-continuity"],
      }],
    };
  });
  const predicate = "gathered";
  const predicateStart = source.indexOf(predicate);
  const state = buildRuntime30NarrativeState({
    storyId: "story-long-cast-continuity",
    languageTag: "en",
    text: source,
    characters,
    events: [{
      id: "gathering",
      predicate,
      participants: ["lead-mara"],
      timeIndex: 1,
      status: "supported",
      evidence: [{
        startUtf16: predicateStart,
        endUtf16: predicateStart + predicate.length,
        quote: predicate,
        evidenceId: "gathering-event",
        engine: "reviewed-test-fixture",
        provenance: ["fixture:long-cast-continuity"],
      }],
    }],
    relations: [],
  });
  const previous = Object.freeze({
    state,
    sourceText: source,
    references: resolveRuntime30NarrativeReferences(state),
  });
  const fixture = makeBundle(() => ({
    engine: "linguistic-specialist",
    engineVersion: version,
    diagnostics: [],
    evidence: [],
  }));
  await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-long-cast-continuity",
    languageTag: "en",
    text: "Mara remembered the first meeting.",
    previous,
  });
  const context = fixture.calls.find(item => item[0] === "linguistic-specialist")[1].narrativeContext;
  assert.match(context, /C\|confirmed\|"lead-mara"\|/u);
  assert.match(context, /E\|supported\|"gathering"\|"gathered"\|who=\[\["lead-mara","confirmed","Mara"\]\]/u);
  assert.ok(!characters.slice(-32).some(item => item.id === "lead-mara"),
    "the fixture must place the recurring character outside the naive newest-character tail");
});

test("retains recurrent earlier-chapter characters when recent events no longer mention them", async () => {
  const names = ["Mara", "Mara", "Mara", ...Array.from(
    { length: 39 },
    (_, index) => "Person" + String(index + 1).padStart(2, "0"),
  )];
  const source = names.join(" ") + " gathered.";
  const leadMentions = [];
  let cursor = 0;
  while (true) {
    const startUtf16 = source.indexOf("Mara", cursor);
    if (startUtf16 < 0) break;
    leadMentions.push({
      startUtf16,
      endUtf16: startUtf16 + "Mara".length,
      quote: "Mara",
      evidenceId: "lead-mention-" + String(leadMentions.length),
      engine: "reviewed-test-fixture",
      provenance: ["fixture:recurrent-earlier-character"],
    });
    cursor = startUtf16 + "Mara".length;
  }
  const characters = [{
    id: "lead-mara",
    aliases: ["Mara"],
    identityStatus: "mention-only",
    mentions: leadMentions,
  }, ...names.slice(3).map((name, index) => {
    const startUtf16 = source.indexOf(name);
    return {
      id: "character-" + String(index + 1).padStart(2, "0"),
      aliases: [name],
      identityStatus: "mention-only",
      mentions: [{
        startUtf16,
        endUtf16: startUtf16 + name.length,
        quote: name,
        evidenceId: "recent-mention-" + String(index),
        engine: "reviewed-test-fixture",
        provenance: ["fixture:recurrent-earlier-character"],
      }],
    };
  })];
  const predicate = "gathered";
  const predicateStart = source.indexOf(predicate);
  const state = buildRuntime30NarrativeState({
    storyId: "story-recurrent-earlier-character",
    languageTag: "en",
    text: source,
    characters,
    events: [{
      id: "gathering",
      predicate,
      participants: ["character-37", "character-38", "character-39"],
      timeIndex: 1,
      status: "supported",
      evidence: [{
        startUtf16: predicateStart,
        endUtf16: predicateStart + predicate.length,
        quote: predicate,
        evidenceId: "gathering-event",
        engine: "reviewed-test-fixture",
        provenance: ["fixture:recurrent-earlier-character"],
      }],
    }],
    relations: [],
  });
  const previous = Object.freeze({
    state,
    sourceText: source,
    references: resolveRuntime30NarrativeReferences(state),
  });
  const fixture = makeBundle(() => ({
    engine: "linguistic-specialist",
    engineVersion: version,
    diagnostics: [],
    evidence: [],
  }));
  await analyzeRuntime30NarrativeSegment(fixture.bundle, {
    storyId: "story-recurrent-earlier-character",
    languageTag: "en",
    text: "Mara returned to the hall.",
    previous,
  });
  const context = fixture.calls.find(item => item[0] === "linguistic-specialist")[1].narrativeContext;
  assert.match(context, /C\|mention-only\|"lead-mara"\|aliases=\["Mara"\]\|mentions=3/u);
  assert.ok(!characters.slice(-32).some(item => item.id === "lead-mara"),
    "the recurrent character must be outside the naive newest-character tail");
  assert.equal(
    state.characters[0].identityStatus,
    "mention-only",
    "frequency-based context retention must not upgrade an unresolved identity",
  );
});


test("retains a distant supported motivation that directly explains a recent event beyond the recent-relation tail", async () => {
  const eventCount = 70;
  const clauses = Array.from({length:eventCount},(_,index)=>
    "Event" + String(index).padStart(2,"0") + " happened."
  );
  const source = clauses.join(" ");
  const events = clauses.map((clause,index)=>{
    const startUtf16=source.indexOf(clause);
    return {
      id:"event-"+String(index).padStart(2,"0"),
      predicate:clause.slice(0,-1),
      participants:[],
      timeIndex:index+1,
      status:"supported",
      evidence:[{
        startUtf16,endUtf16:startUtf16+clause.length,quote:clause,
        evidenceId:"event-evidence-"+index,engine:"reviewed-test-fixture",
        provenance:["fixture:long-causal-memory"]
      }]
    };
  });
  const eventSpan=(index,evidenceId)=>{
    const quote=clauses[index];
    const startUtf16=source.indexOf(quote);
    return {
      startUtf16,endUtf16:startUtf16+quote.length,quote,evidenceId,
      engine:"reviewed-test-fixture",provenance:["fixture:long-causal-memory"]
    };
  };
  const relations=[{
    id:"long-range-motivation",
    from:"event-00",
    to:"event-69",
    kind:"motivates",
    status:"supported",
    evidence:[eventSpan(0,"long-range-motivation-evidence")]
  }];
  for(let index=0;index<eventCount-1;index++){
    relations.push({
      id:"cause-"+index,
      from:"event-"+String(index).padStart(2,"0"),
      to:"event-"+String(index+1).padStart(2,"0"),
      kind:"causes",
      status:"supported",
      evidence:[eventSpan(index,"cause-evidence-"+index)]
    });
  }
  const state=buildRuntime30NarrativeState({
    storyId:"story-long-causal-memory",
    languageTag:"en",
    text:source,
    characters:[],
    events,
    relations
  });
  const previous=Object.freeze({
    state,sourceText:source,
    references:resolveRuntime30NarrativeReferences(state)
  });
  const fixture=makeBundle(()=>({
    engine:"linguistic-specialist",engineVersion:version,diagnostics:[],evidence:[]
  }));
  await analyzeRuntime30NarrativeSegment(fixture.bundle,{
    storyId:"story-long-causal-memory",
    languageTag:"en",
    text:"The final choice was made.",
    previous
  });
  const context=fixture.calls.find(item=>item[0]==="linguistic-specialist")[1].narrativeContext;
  assert.match(context,/R\|supported\|motivates\|"Event00 happened"\|"Event69 happened"\|id="long-range-motivation"\|src=\[\["Event00 happened\.","long-range-motivation-evidence"\]\]/u);
  assert.match(context,/R\|supported\|causes\|"Event68 happened"\|"Event69 happened"/u);
  assert.doesNotMatch(context,/R\|supported\|causes\|"Event00 happened"\|"Event01 happened"/u);
});

test("includes source anchors and event status for provisional character-state hypotheses in context", async () => {
  const source="Mara wanted the key. Mara reached for it.";
  const span=(quote,evidenceId)=>{
    const startUtf16=source.indexOf(quote);
    assert.notEqual(startUtf16,-1);
    return {
      startUtf16,endUtf16:startUtf16+quote.length,quote,evidenceId,
      engine:"reviewed-test-fixture",provenance:["fixture:state-evidence-context"]
    };
  };
  const state=buildRuntime30NarrativeState({
    storyId:"story-state-evidence-context",
    languageTag:"en",
    text:source,
    characters:[{
      id:"mara",aliases:["Mara"],identityStatus:"confirmed",
      mentions:[span("Mara","mara-state-character")]
    }],
    events:[{
      id:"want-key",predicate:"wanted the key",participants:["mara"],timeIndex:1,
      status:"candidate",evidence:[span("Mara wanted the key","want-key-event-evidence")]
    }],
    relations:[],
    states:[{
      characterId:"mara",attribute:"goal",value:"obtain the key",atEventId:"want-key",
      status:"candidate",evidence:[span("wanted the key","goal-hypothesis-evidence")]
    }]
  });
  const previous=Object.freeze({
    state,sourceText:source,
    references:resolveRuntime30NarrativeReferences(state)
  });
  const fixture=makeBundle(()=>({
    engine:"linguistic-specialist",engineVersion:version,diagnostics:[],evidence:[]
  }));
  await analyzeRuntime30NarrativeSegment(fixture.bundle,{
    storyId:"story-state-evidence-context",
    languageTag:"en",
    text:"She looked at the door.",
    previous
  });
  const context=fixture.calls.find(item=>item[0]==="linguistic-specialist")[1].narrativeContext;
  assert.match(context,/S\|candidate\|confirmed\|"mara"\|"goal"\|"obtain the key"\|"wanted the key"\|eventStatus=candidate/u);
  assert.match(context,/goal-hypothesis-evidence/u);
  assert.match(context,/want-key-event-evidence/u);
});
