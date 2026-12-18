import test from "node:test";
import assert from "node:assert/strict";
import {
  buildRuntime30NarrativeState,
  resolveRuntime30NarrativeReferences,
} from "../dist/index.js";

function sourceEvidence(text, quote, id) {
  const startUtf16 = text.indexOf(quote);
  assert.notEqual(startUtf16, -1, quote);
  return {
    startUtf16,
    endUtf16: startUtf16 + quote.length,
    quote,
    evidenceId: id,
    engine: "reviewed-test-fixture",
    provenance: ["fixture:narrative-reference"],
  };
}

function argument(text, quote, id, role, upos, gender) {
  const morphologyAnalyses = gender === undefined ? [] : [{
    lemma: quote.toLowerCase(),
    upos,
    featureBundle: "Gender=" + gender + "|Number=Sing|Person=3",
    features: {
      Gender: [gender],
      Number: ["Sing"],
      Person: ["3"],
    },
  }];
  return {
    role,
    text: quote,
    lemma: quote.toLowerCase(),
    upos,
    morphologyStatus: morphologyAnalyses.length ? "confirmed" : "not-supplied",
    morphologyAnalyses,
    evidence: [sourceEvidence(text, quote, id)],
  };
}

function event(text, id, predicate, args) {
  return {
    id,
    predicate,
    participants: [],
    arguments: args,
    status: "candidate",
    evidence: [sourceEvidence(text, predicate, id + ":predicate")],
  };
}

function analyze(text, events, characters = []) {
  return buildRuntime30NarrativeState({
    storyId: "reference-story",
    languageTag: "en",
    text,
    characters,
    events,
    relations: [],
  });
}


function personArgument(text, quote, id, role, person, number = "Sing") {
  const persons = Array.isArray(person) ? person : [person];
  const numbers = Array.isArray(number) ? number : [number];
  return {
    ...argument(text, quote, id, role, "PRON", undefined),
    morphologyStatus: "confirmed",
    morphologyAnalyses: [{
      lemma: quote.toLowerCase(),
      upos: "PRON",
      featureBundle: "Person=" + persons.join(",") + "|Number=" + numbers.join(","),
      features: { Person: persons, Number: numbers },
    }],
  };
}

function reflexiveArgument(text, quote, id, role, gender = "Fem", morphologyStatus = "confirmed", number = "Sing") {
  return {
    ...argument(text, quote, id, role, "PRON", undefined),
    morphologyStatus,
    morphologyAnalyses: [{
      lemma: quote.toLowerCase(),
      upos: "PRON",
      featureBundle: "Reflex=Yes|Gender=" + gender + "|Number=" + number + "|Person=3",
      features: { Reflex:["Yes"], Gender:[gender], Number:[number], Person:["3"] },
    }],
  };
}

test("a confirmed Reflex=Yes pronoun is restricted to a same-event subject-like antecedent", () => {
  const text = "Mara saw herself.";
  const state = analyze(text, [
    event(text, "mara-see-self", "saw", [
      argument(text, "Mara", "mara-reflexive-agent", "agent", "PROPN", "Fem"),
      reflexiveArgument(text, "herself", "herself-reflexive-patient", "patient", "Fem"),
    ]),
  ]);
  const candidate = resolveRuntime30NarrativeReferences(state).candidates.find(item=>item.expression.text==="herself");
  assert.ok(candidate);
  assert.equal(candidate.status,"candidate");
  assert.equal(candidate.direction,"anaphoric");
  assert.deepEqual(candidate.antecedents.map(item=>item.mention.text),["Mara"]);
  assert.equal(candidate.antecedents[0].scope,"same-event");
  assert.match(candidate.explanation,/confirmed Reflex=Yes/i);
});

test("a reflexive pronoun cannot resolve to a nominal participant from another event", () => {
  const text = "Tom entered. He saw himself.";
  const state = analyze(text, [
    event(text,"tom-enter","entered",[
      argument(text,"Tom","tom-prior-agent","agent","PROPN","Masc"),
    ]),
    event(text,"he-see-self","saw",[
      personArgument(text,"He","he-agent","agent","3"),
      reflexiveArgument(text,"himself","himself-patient","patient","Masc"),
    ]),
  ]);
  const candidate = resolveRuntime30NarrativeReferences(state).candidates.find(item=>item.expression.text==="himself");
  assert.ok(candidate);
  assert.equal(candidate.status,"unresolved");
  assert.equal(candidate.antecedents.length,0);
  assert.match(candidate.explanation,/same-event.*subject-like nominal/i);
});

test("an unconfirmed Reflex=Yes reading keeps same-event links ambiguous", () => {
  const text = "Mara saw herself.";
  const state = analyze(text, [
    event(text,"mara-see-self","saw",[
      argument(text,"Mara","mara-reflexive-agent","agent","PROPN","Fem"),
      reflexiveArgument(text,"herself","herself-possible-reflexive-patient","patient","Fem","ambiguous"),
    ]),
  ]);
  const candidate = resolveRuntime30NarrativeReferences(state).candidates.find(item=>item.expression.text==="herself");
  assert.ok(candidate);
  assert.equal(candidate.status,"ambiguous");
  assert.equal(candidate.antecedents[0].mention.text,"Mara");
  assert.equal(candidate.antecedents[0].scope,"same-event");
  assert.match(candidate.explanation,/possible Reflex=Yes/i);
});

test("plural reflexive pronouns keep same-event members ambiguous without a group identity node", () => {
  const text = "Mara and Maria saw themselves.";
  const state = analyze(text, [
    event(text,"group-see-self","saw",[
      argument(text,"Mara","group-mara-agent","agent","PROPN","Fem"),
      argument(text,"Maria","group-maria-co-agent","co-agent","PROPN","Fem"),
      reflexiveArgument(text,"themselves","themselves-plural-reflexive","patient","Fem","confirmed","Plur"),
    ]),
  ]);
  const candidate = resolveRuntime30NarrativeReferences(state).candidates.find(item=>item.expression.text==="themselves");
  assert.ok(candidate);
  assert.equal(candidate.status,"ambiguous");
  assert.deepEqual(candidate.antecedents.map(item=>item.mention.text),["Mara","Maria"]);
  assert.ok(candidate.antecedents.every(item=>item.scope==="same-event"));
  assert.match(candidate.explanation,/group membership is not uniquely confirmed/i);
});

test("first-person pronouns require an explicit source-grounded speaker antecedent", () => {
  const text = "Mara spoke. I left.";
  const state = analyze(text, [
    event(text, "mara-speak", "spoke", [
      argument(text, "Mara", "mara-speaker", "speaker", "PROPN", "Fem"),
    ]),
    event(text, "i-leave", "left", [
      personArgument(text, "I", "first-person-i", "agent", "1"),
    ]),
  ]);
  const candidate = resolveRuntime30NarrativeReferences(state).candidates[0];
  assert.equal(candidate.status, "candidate");
  assert.equal(candidate.direction, "anaphoric");
  assert.deepEqual(candidate.antecedents.map(item => item.mention.text), ["Mara"]);
  assert.equal(candidate.antecedents[0].sharedFeatures.some(item => item.feature === "Person"), false);
});

test("first-person pronouns do not attach to an arbitrary prior agent when no speaker is marked", () => {
  const text = "Mara entered. I left.";
  const state = analyze(text, [
    event(text, "mara-enter", "entered", [
      argument(text, "Mara", "mara-agent", "agent", "PROPN", "Fem"),
    ]),
    event(text, "i-leave", "left", [
      personArgument(text, "I", "first-person-i", "agent", "1"),
    ]),
  ]);
  const candidate = resolveRuntime30NarrativeReferences(state).candidates[0];
  assert.equal(candidate.status, "unresolved");
  assert.equal(candidate.antecedents.length, 0);
  assert.match(candidate.explanation, /explicit source-grounded speaker/i);
});

test("second-person pronouns require an explicit source-grounded addressee antecedent", () => {
  const text = "Mara listened. You spoke.";
  const state = analyze(text, [
    event(text, "mara-listen", "listened", [
      argument(text, "Mara", "mara-addressee", "addressee", "PROPN", "Fem"),
    ]),
    event(text, "you-speak", "spoke", [
      personArgument(text, "You", "second-person-you", "agent", "2"),
    ]),
  ]);
  const candidate = resolveRuntime30NarrativeReferences(state).candidates[0];
  assert.equal(candidate.status, "candidate");
  assert.equal(candidate.direction, "anaphoric");
  assert.deepEqual(candidate.antecedents.map(item => item.mention.text), ["Mara"]);
  assert.equal(candidate.antecedents[0].sharedFeatures.some(item => item.feature === "Person"), false);
});

test("second-person pronouns do not attach to arbitrary prior participants without an addressee role", () => {
  const text = "Mara entered. You spoke.";
  const state = analyze(text, [
    event(text, "mara-enter", "entered", [
      argument(text, "Mara", "mara-agent", "agent", "PROPN", "Fem"),
    ]),
    event(text, "you-speak", "spoke", [
      personArgument(text, "You", "second-person-you", "agent", "2"),
    ]),
  ]);
  const candidate = resolveRuntime30NarrativeReferences(state).candidates[0];
  assert.equal(candidate.status, "unresolved");
  assert.equal(candidate.antecedents.length, 0);
  assert.match(candidate.explanation, /explicit source-grounded addressee/i);
});


test("plural first-person references keep the speaker as a possible group member, not the entire referent", () => {
  const text = "Mara spoke. We left.";
  const state = analyze(text, [
    event(text, "mara-speak", "spoke", [
      argument(text, "Mara", "plural-first-speaker", "speaker", "PROPN", "Fem"),
    ]),
    event(text, "we-leave", "left", [
      personArgument(text, "We", "plural-first-we", "agent", "1", "Plur"),
    ]),
  ]);
  const candidate = resolveRuntime30NarrativeReferences(state).candidates[0];
  assert.equal(candidate.status, "ambiguous");
  assert.deepEqual(candidate.antecedents.map(item => item.mention.text), ["Mara"]);
  assert.match(candidate.explanation, /group identity is not represented/i);
});

test("plural second-person references keep the addressee as a possible group member, not the entire referent", () => {
  const text = "Mara listened. You left.";
  const state = analyze(text, [
    event(text, "mara-listen", "listened", [
      argument(text, "Mara", "plural-second-addressee", "addressee", "PROPN", "Fem"),
    ]),
    event(text, "you-leave", "left", [
      personArgument(text, "You", "plural-second-you", "agent", "2", "Plur"),
    ]),
  ]);
  const candidate = resolveRuntime30NarrativeReferences(state).candidates[0];
  assert.equal(candidate.status, "ambiguous");
  assert.deepEqual(candidate.antecedents.map(item => item.mention.text), ["Mara"]);
  assert.match(candidate.explanation, /group identity is not represented/i);
});

test("mixed first/second-person readings retain only explicit speaker and addressee candidates", () => {
  const text = "Mara spoke. Tom listened. We answered.";
  const state = analyze(text, [
    event(text, "mara-speak", "spoke", [
      argument(text, "Mara", "mixed-person-speaker", "speaker", "PROPN", "Fem"),
    ]),
    event(text, "tom-listen", "listened", [
      argument(text, "Tom", "mixed-person-addressee", "addressee", "PROPN", "Masc"),
    ]),
    event(text, "we-answer", "answered", [
      personArgument(text, "We", "mixed-person-we", "agent", ["1", "2"], "Sing"),
    ]),
  ]);
  const candidate = resolveRuntime30NarrativeReferences(state).candidates[0];
  assert.equal(candidate.status, "ambiguous");
  assert.deepEqual(candidate.antecedents.map(item => item.mention.text), ["Mara", "Tom"]);
  assert.match(candidate.explanation, /both first- and second-person readings/i);
});

test("possible deictic readings do not fall back to arbitrary agents when morphology is ambiguous", () => {
  const text = "Mara entered. I left.";
  const possibleFirstPerson = {
    ...personArgument(text, "I", "possible-first-person", "agent", "1", "Sing"),
    morphologyStatus: "ambiguous",
  };
  const state = analyze(text, [
    event(text, "mara-enter", "entered", [
      argument(text, "Mara", "unmarked-agent", "agent", "PROPN", "Fem"),
    ]),
    event(text, "i-leave", "left", [possibleFirstPerson]),
  ]);
  const candidate = resolveRuntime30NarrativeReferences(state).candidates[0];
  assert.equal(candidate.status, "unresolved");
  assert.equal(candidate.antecedents.length, 0);
  assert.match(candidate.explanation, /possible first-person reading/i);
});

test("preserves morphology and resolves a uniquely compatible pronoun to a provisional antecedent candidate", () => {
  const text = "Mara entered. Tom arrived. She spoke.";
  const state = analyze(text, [
    event(text, "mara-enter", "entered", [argument(text, "Mara", "mara-name", "agent", "PROPN", "Fem")]),
    event(text, "tom-arrive", "arrived", [argument(text, "Tom", "tom-name", "agent", "PROPN", "Masc")]),
    event(text, "she-speak", "spoke", [argument(text, "She", "she-pronoun", "agent", "PRON", "Fem")]),
  ]);
  const resolution = resolveRuntime30NarrativeReferences(state);
  assert.equal(resolution.schema, "runtime30-narrative-reference-candidates-v5");
  assert.equal(resolution.referenceCount, 1);
  assert.equal(resolution.uniquelyCandidateCount, 1);
  assert.equal(resolution.ambiguousCount, 0);
  assert.equal(resolution.unresolvedCount, 0);
  const candidate = resolution.candidates[0];
  assert.equal(candidate.status, "candidate");
  assert.equal(candidate.direction, "anaphoric");
  assert.equal(candidate.antecedents.length, 1);
  assert.equal(candidate.antecedents[0].mention.text, "Mara");
  assert.deepEqual(candidate.antecedents[0].sharedFeatures, [
    { feature: "Person", values: ["3"] },
    { feature: "Number", values: ["Sing"] },
    { feature: "Gender", values: ["Fem"] },
  ]);
  assert.ok(candidate.evidence.some(item => item.evidenceId === "she-pronoun"));
  assert.ok(candidate.evidence.some(item => item.evidenceId === "mara-name"));
});

for (const role of ["co-agent","co-patient","causer"]) {
  test("resolves pronoun candidates carried by the " + role + " role",()=>{
    const text="Mara entered. She spoke."; 
    const state=analyze(text,[
      event(text,"mara-enter","entered",[
        argument(text,"Mara","mara-name","agent","PROPN","Fem")
      ]),
      event(text,"she-speak","spoke",[
        argument(text,"She","pronoun-"+role,role,"PRON","Fem")
      ])
    ]);
    const resolution=resolveRuntime30NarrativeReferences(state);
    assert.equal(resolution.referenceCount,1);
    assert.equal(resolution.candidates[0].status,"candidate");
    assert.equal(resolution.candidates[0].antecedents[0].mention.text,"Mara");
    assert.ok(resolution.candidates[0].evidence.some(item=>item.evidenceId==="pronoun-"+role));
  });
}
test("retains ambiguity when multiple prior mentions share the pronoun's morphology", () => {
  const text = "Mara entered. Maria arrived. She spoke.";
  const state = analyze(text, [
    event(text, "mara-enter", "entered", [argument(text, "Mara", "mara-name", "agent", "PROPN", "Fem")]),
    event(text, "maria-arrive", "arrived", [argument(text, "Maria", "maria-name", "agent", "PROPN", "Fem")]),
    event(text, "she-speak", "spoke", [argument(text, "She", "she-pronoun", "agent", "PRON", "Fem")]),
  ]);
  const candidate = resolveRuntime30NarrativeReferences(state).candidates[0];
  assert.equal(candidate.status, "ambiguous");
  assert.deepEqual(candidate.antecedents.map(item => item.mention.text), ["Mara", "Maria"]);
});

test("does not select an antecedent when morphology conflicts with every prior mention", () => {
  const text = "Tom entered. She spoke.";
  const state = analyze(text, [
    event(text, "tom-enter", "entered", [argument(text, "Tom", "tom-name", "agent", "PROPN", "Masc")]),
    event(text, "she-speak", "spoke", [argument(text, "She", "she-pronoun", "agent", "PRON", "Fem")]),
  ]);
  const candidate = resolveRuntime30NarrativeReferences(state).candidates[0];
  assert.equal(candidate.status, "unresolved");
  assert.equal(candidate.antecedents.length, 0);
  assert.equal(candidate.direction, "none");
});

test("reports a unique later nominal mention as a cataphoric candidate, never as a fact", () => {
  const text = "Before she spoke, Mara entered.";
  const state = analyze(text, [
    event(text, "she-speak", "spoke", [argument(text, "she", "she-pronoun", "agent", "PRON", "Fem")]),
    event(text, "mara-enter", "entered", [argument(text, "Mara", "mara-name", "agent", "PROPN", "Fem")]),
  ]);
  const candidate = resolveRuntime30NarrativeReferences(state).candidates[0];
  assert.equal(candidate.status, "candidate");
  assert.equal(candidate.direction, "cataphoric");
  assert.equal(candidate.antecedents[0].mention.text, "Mara");
});

test("does not report a unique antecedent when the pronoun morphology conflicts", () => {
  const text = "Tom entered. He spoke.";
  const pronoun = {
    ...argument(text, "He", "he-pronoun", "agent", "PRON", "Masc"),
    morphologyStatus: "conflict",
  };
  const state = analyze(text, [
    event(text, "tom-enter", "entered", [argument(text, "Tom", "tom-name", "agent", "PROPN", "Masc")]),
    event(text, "he-speak", "spoke", [pronoun]),
  ]);
  const candidate = resolveRuntime30NarrativeReferences(state).candidates[0];
  assert.equal(candidate.status, "ambiguous");
  assert.equal(candidate.antecedents.length, 1);
  assert.equal(candidate.antecedents[0].mention.text, "Tom");
  assert.match(candidate.explanation, /conflicting morphology/i);
});

test("does not use an ambiguous pronoun reading to eliminate otherwise possible participants", () => {
  const text = "Mara entered. Tom arrived. She spoke.";
  const ambiguousPronoun = {
    ...argument(text, "She", "she-pronoun", "agent", "PRON", "Fem"),
    morphologyStatus: "ambiguous",
  };
  const state = analyze(text, [
    event(text, "mara-enter", "entered", [argument(text, "Mara", "mara-name", "agent", "PROPN", "Fem")]),
    event(text, "tom-arrive", "arrived", [argument(text, "Tom", "tom-name", "agent", "PROPN", "Masc")]),
    event(text, "she-speak", "spoke", [ambiguousPronoun]),
  ]);
  const candidate = resolveRuntime30NarrativeReferences(state).candidates[0];
  assert.equal(candidate.status, "ambiguous");
  assert.deepEqual(candidate.antecedents.map(item => item.mention.text), ["Mara", "Tom"]);
});

test("does not treat an ambiguous antecedent analysis as confirmed agreement evidence", () => {
  const text = "Mara entered. She spoke.";
  const ambiguousAntecedent = {
    ...argument(text, "Mara", "mara-name", "agent", "PROPN", "Fem"),
    morphologyStatus: "ambiguous",
  };
  const state = analyze(text, [
    event(text, "mara-enter", "entered", [ambiguousAntecedent]),
    event(text, "she-speak", "spoke", [argument(text, "She", "she-pronoun", "agent", "PRON", "Fem")]),
  ]);
  const candidate = resolveRuntime30NarrativeReferences(state).candidates[0];
  assert.equal(candidate.status, "ambiguous");
  assert.equal(candidate.antecedents.length, 1);
  assert.equal(candidate.antecedents[0].mention.text, "Mara");
  assert.match(candidate.explanation, /possible antecedent has ambiguous/i);
});

test("retains an intra-event nominal mention as a provisional pronoun antecedent", () => {
  const text = "Mara saw her.";
  const state = analyze(text, [
    event(text, "mara-see-her", "saw", [
      argument(text, "Mara", "mara-name", "agent", "PROPN", "Fem"),
      argument(text, "her", "her-pronoun", "patient", "PRON", "Fem"),
    ]),
  ]);
  const resolution = resolveRuntime30NarrativeReferences(state);
  assert.equal(resolution.referenceCount, 1);
  assert.equal(resolution.uniquelyCandidateCount, 1);
  const candidate = resolution.candidates[0];
  assert.equal(candidate.status, "candidate");
  assert.equal(candidate.direction, "anaphoric");
  assert.equal(candidate.antecedents.length, 1);
  assert.equal(candidate.antecedents[0].mention.text, "Mara");
  assert.equal(candidate.antecedents[0].scope, "same-event");
  assert.ok(candidate.evidence.some(item => item.evidenceId === "mara-name"));
  assert.ok(candidate.evidence.some(item => item.evidenceId === "her-pronoun"));
  assert.match(candidate.explanation, /candidate, not a confirmed identity/i);
});

test("keeps intra-event references ambiguous when several nominal roles are compatible", () => {
  const text = "Mara told Maria about her.";
  const state = analyze(text, [
    event(text, "tell", "told", [
      argument(text, "Mara", "mara-agent", "agent", "PROPN", "Fem"),
      argument(text, "Maria", "maria-recipient", "recipient", "PROPN", "Fem"),
      argument(text, "her", "her-patient", "patient", "PRON", "Fem"),
    ]),
  ]);
  const candidate = resolveRuntime30NarrativeReferences(state).candidates[0];
  assert.equal(candidate.status, "ambiguous");
  assert.equal(candidate.direction, "anaphoric");
  assert.deepEqual(candidate.antecedents.map(item => item.mention.text), ["Mara", "Maria"]);
  assert.ok(candidate.antecedents.every(item => item.scope === "same-event"));
});

test("does not connect overlapping argument evidence spans within one event", () => {
  const text = "her";
  const shared = sourceEvidence(text, "her", "overlap");
  const state = buildRuntime30NarrativeState({
    storyId: "reference-story",
    languageTag: "en",
    text,
    characters: [],
    events: [{
      id: "overlapping-event",
      predicate: "reference",
      participants: [],
      arguments: [
        {role:"agent",text:"her",upos:"NOUN",morphologyStatus:"not-supplied",evidence:[shared]},
        {role:"patient",text:"her",upos:"PRON",morphologyStatus:"not-supplied",evidence:[shared]},
      ],
      status: "candidate",
      evidence: [shared],
    }],
    relations: [],
  });
  const candidate = resolveRuntime30NarrativeReferences(state).candidates[0];
  assert.equal(candidate.status, "unresolved");
  assert.equal(candidate.antecedents.length, 0);
});

test("attaches a character ID only when the antecedent span is already explicitly registered", () => {
  const text = "Mara entered. She spoke.";
  const characterMention = sourceEvidence(text, "Mara", "mara-character-mention");
  const state = analyze(text, [
    event(text, "mara-enter", "entered", [argument(text, "Mara", "mara-name", "agent", "PROPN", "Fem")]),
    event(text, "she-speak", "spoke", [argument(text, "She", "she-pronoun", "agent", "PRON", "Fem")]),
  ], [{
    id: "mara",
    aliases: ["Mara"],
    mentions: [characterMention],
  }]);
  const candidate = resolveRuntime30NarrativeReferences(state).candidates[0];
  assert.equal(candidate.status, "candidate");
  assert.equal(candidate.antecedents[0].characterIdentityStatus, "unique");
  assert.equal(candidate.antecedents[0].characterEvidenceStatus, "confirmed");
  assert.equal(candidate.candidateCharacterEvidenceStatus, "confirmed");
  assert.deepEqual(candidate.antecedents[0].characterIds, ["mara"]);
  assert.deepEqual(candidate.candidateCharacterIds, ["mara"]);
  assert.equal(candidate.candidateCharacterIdentityStatus, "unique-candidate");
  assert.ok(candidate.antecedents[0].evidence.some(item =>
    item.evidenceId === "mara-character-mention"
  ));
});

test("keeps a reference ambiguous when the same antecedent span is assigned to multiple characters", () => {
  const text = "Mara entered. She spoke.";
  const sharedMention = sourceEvidence(text, "Mara", "shared-character-mention");
  const state = analyze(text, [
    event(text, "mara-enter", "entered", [argument(text, "Mara", "mara-name", "agent", "PROPN", "Fem")]),
    event(text, "she-speak", "spoke", [argument(text, "She", "she-pronoun", "agent", "PRON", "Fem")]),
  ], [
    {id:"mara-one",aliases:["Mara"],mentions:[sharedMention]},
    {id:"mara-two",aliases:["Mara"],mentions:[sharedMention]},
  ]);
  const candidate = resolveRuntime30NarrativeReferences(state).candidates[0];
  assert.equal(candidate.status, "ambiguous");
  assert.equal(candidate.antecedents[0].characterIdentityStatus, "ambiguous");
  assert.deepEqual(candidate.antecedents[0].characterIds, ["mara-one", "mara-two"]);
  assert.deepEqual(candidate.candidateCharacterIds, ["mara-one", "mara-two"]);
  assert.equal(candidate.candidateCharacterIdentityStatus, "ambiguous");
});

test("does not attach a character ID from alias text without a matching source-mentioned span", () => {
  const text = "Mara entered. She spoke.";
  const state = analyze(text, [
    event(text, "mara-enter", "entered", [argument(text, "Mara", "mara-name", "agent", "PROPN", "Fem")]),
    event(text, "she-speak", "spoke", [argument(text, "She", "she-pronoun", "agent", "PRON", "Fem")]),
  ], [{
    id:"mara",
    aliases:["Mara"],
    mentions:[sourceEvidence(text,"She","she-mention-only")],
  }]);
  const candidate = resolveRuntime30NarrativeReferences(state).candidates[0];
  assert.equal(candidate.status, "candidate");
  assert.equal(candidate.antecedents[0].characterIdentityStatus, "unlinked");
  assert.deepEqual(candidate.antecedents[0].characterIds, []);
  assert.deepEqual(candidate.candidateCharacterIds, []);
  assert.equal(candidate.candidateCharacterIdentityStatus, "unlinked");
});

test("does not transfer a character ID from a secondary evidence span to the selected mention span", () => {
  const text = "Mara entered. Mara waited. She spoke.";
  const firstMara = sourceEvidence(text, "Mara", "first-mara-span");
  const secondMaraStart = text.indexOf("Mara", firstMara.endUtf16);
  const secondMara = {
    ...sourceEvidence(text, "Mara", "second-mara-span"),
    startUtf16: secondMaraStart,
    endUtf16: secondMaraStart + 4,
  };
  const state = buildRuntime30NarrativeState({
    storyId: "reference-story",
    languageTag: "en",
    text,
    characters: [{
      id: "mara",
      aliases: ["Mara"],
      mentions: [secondMara],
    }],
    events: [
      event(text, "mara-enter", "entered", [{
        ...argument(text, "Mara", "mara-argument", "agent", "PROPN", "Fem"),
        evidence: [firstMara, secondMara],
      }]),
      event(text, "she-speak", "spoke", [
        argument(text, "She", "she-pronoun", "agent", "PRON", "Fem"),
      ]),
    ],
    relations: [],
  });
  const candidate = resolveRuntime30NarrativeReferences(state).candidates[0];
  assert.equal(candidate.antecedents[0].mention.startUtf16, firstMara.startUtf16);
  assert.equal(candidate.antecedents[0].characterIdentityStatus, "unlinked");
  assert.deepEqual(candidate.antecedents[0].characterIds, []);
  assert.deepEqual(candidate.candidateCharacterIds, []);
  assert.equal(candidate.candidateCharacterIdentityStatus, "unlinked");
  assert.deepEqual(candidate.candidateCharacterIds, []);
  assert.equal(candidate.candidateCharacterIdentityStatus, "unlinked");
});

test("retains one provisional character ID when several antecedent mentions belong to the same registered character", () => {
  const text = "Mara entered. Mara waited. She spoke.";
  const firstMention = sourceEvidence(text, "Mara", "mara-first-character");
  const secondStart = text.indexOf("Mara", firstMention.endUtf16);
  const secondMention = {
    ...sourceEvidence(text, "Mara", "mara-second-character"),
    startUtf16: secondStart,
    endUtf16: secondStart + 4,
  };
  const state = analyze(text, [
    event(text, "mara-enter", "entered", [argument(text, "Mara", "mara-first-argument", "agent", "PROPN", "Fem")]),
    event(text, "mara-wait", "waited", [argument(text, "Mara", "mara-second-argument", "agent", "PROPN", "Fem")]),
    event(text, "she-speak", "spoke", [argument(text, "She", "she-pronoun", "agent", "PRON", "Fem")]),
  ], [{
    id: "mara",
    aliases: ["Mara"],
    mentions: [firstMention, secondMention],
  }]);
  const candidate = resolveRuntime30NarrativeReferences(state).candidates[0];
  assert.equal(candidate.status, "ambiguous",
    "two compatible antecedent mentions remain ambiguous at the mention level");
  assert.deepEqual(candidate.candidateCharacterIds, ["mara"]);
  assert.equal(candidate.candidateCharacterIdentityStatus, "unique-candidate");
  assert.ok(candidate.antecedents.every(item => item.characterIdentityStatus === "unique"));
});

test("does not use adjunct roles as identity antecedents", () => {
  const text = "Mara entered. In the hall. She spoke.";
  const state = analyze(text, [
    event(text, "mara-enter", "entered", [argument(text, "Mara", "mara-name", "agent", "PROPN", "Fem")]),
    event(text, "hall", "hall", [argument(text, "hall", "hall-place", "location", "NOUN", undefined)]),
    event(text, "she-speak", "spoke", [argument(text, "She", "she-pronoun", "agent", "PRON", "Fem")]),
  ]);
  const candidate = resolveRuntime30NarrativeReferences(state).candidates[0];
  assert.equal(candidate.status, "candidate");
  assert.deepEqual(candidate.antecedents.map(item => item.mention.text), ["Mara"]);
});

test("labels mention-only character spans as provisional reference evidence",()=>{
  const text="Mara entered. She spoke.";
  const state=analyze(text,[
    event(text,"mara-enter","entered",[argument(text,"Mara","mara-name","agent","PROPN","Fem")]),
    event(text,"she-speak","spoke",[argument(text,"She","she-pronoun","agent","PRON","Fem")])
  ],[{
    id:"mara-mention",aliases:["Mara"],identityStatus:"mention-only",
    mentions:[sourceEvidence(text,"Mara","mara-mention-span")]
  }]);
  const candidate=resolveRuntime30NarrativeReferences(state).candidates[0];
  assert.equal(candidate.status,"candidate");
  assert.equal(candidate.antecedents[0].characterEvidenceStatus,"mention-only");
  assert.equal(candidate.candidateCharacterEvidenceStatus,"mention-only");
});

test("keeps pre-v4 generated mention IDs provisional when the status field is absent",()=>{
  const text="Mara entered. She spoke.";
  const mentionSpan=sourceEvidence(text,"Mara","legacy-mara-mention");
  const state=analyze(text,[
    event(text,"mara-enter","entered",[argument(text,"Mara","mara-name","agent","PROPN","Fem")]),
    event(text,"she-speak","spoke",[argument(text,"She","she-pronoun","agent","PRON","Fem")])
  ],[{
    id:"segment-0-mention-"+mentionSpan.startUtf16+"-"+mentionSpan.endUtf16,
    aliases:["Mara"],
    mentions:[mentionSpan]
  }]);
  const candidate=resolveRuntime30NarrativeReferences(state).candidates[0];
  assert.equal(candidate.status,"candidate");
  assert.equal(candidate.antecedents[0].characterEvidenceStatus,"mention-only");
  assert.equal(candidate.candidateCharacterEvidenceStatus,"mention-only");
});


test("creates a provisional repeated-name link across events after NFKC normalization", () => {
  const firstName = "Élodie";
  const secondName = "E\u0301LODIE";
  const text = firstName + " entered. " + secondName + " returned.";
  const state = analyze(text, [
    event(text, "elodie-enter", "entered", [
      argument(text, firstName, "elodie-first-mention", "agent", "PROPN"),
    ]),
    event(text, "elodie-return", "returned", [
      argument(text, secondName, "elodie-second-mention", "agent", "PROPN"),
    ]),
  ]);
  const resolution = resolveRuntime30NarrativeReferences(state);
  assert.equal(resolution.schema, "runtime30-narrative-reference-candidates-v5");
  assert.equal(resolution.pronounReferenceCount, 0);
  assert.equal(resolution.repeatedNameCandidateCount, 1);
  assert.equal(resolution.referenceCount, 1);
  const candidate = resolution.candidates[0];
  assert.equal(candidate.kind, "repeated-name");
  assert.equal(candidate.status, "candidate");
  assert.equal(candidate.direction, "anaphoric");
  assert.equal(candidate.expression.text, secondName);
  assert.equal(candidate.antecedents.length, 1);
  assert.equal(candidate.antecedents[0].mention.text, firstName);
  assert.equal(candidate.antecedents[0].scope, "cross-event");
  assert.match(candidate.explanation, /different people can share a name/i);
  assert.ok(candidate.evidence.some(item => item.evidenceId === "elodie-first-mention"));
  assert.ok(candidate.evidence.some(item => item.evidenceId === "elodie-second-mention"));
});

test("keeps repeated homonyms ambiguous instead of merging characters by name", () => {
  const text = "Alex entered. Alex waited. Alex watched. Alex left.";
  const starts = [];
  let cursor = 0;
  while (true) {
    const start = text.indexOf("Alex", cursor);
    if (start === -1) break;
    starts.push(start);
    cursor = start + 4;
  }
  assert.equal(starts.length, 4);
  const argumentAt = (start, evidenceId) => ({
    ...argument(text, "Alex", evidenceId, "agent", "PROPN"),
    evidence: [{
      ...sourceEvidence(text, "Alex", evidenceId),
      startUtf16: start,
      endUtf16: start + 4,
    }],
  });
  const state = analyze(text, [
    event(text, "alex-enter", "entered", [
      argumentAt(starts[0], "alex-first-mention"),
    ]),
    event(text, "alex-wait", "waited", [
      argumentAt(starts[1], "alex-second-mention"),
    ]),
    event(text, "alex-watch", "watched", [
      argumentAt(starts[2], "alex-third-mention"),
    ]),
    event(text, "alex-leave", "left", [
      argumentAt(starts[3], "alex-fourth-mention"),
    ]),
  ]);
  const repeated = resolveRuntime30NarrativeReferences(state).candidates
    .filter(item => item.kind === "repeated-name");
  assert.equal(repeated.length, 3);
  assert.equal(repeated[0].status, "candidate");
  assert.equal(repeated[1].status, "ambiguous");
  assert.deepEqual(repeated[1].antecedents.map(item => item.mention.startUtf16), starts.slice(0, 2));
  assert.equal(repeated[2].status, "ambiguous");
  assert.equal(repeated[2].antecedents.length, 2,
    "repeated-name resolution retains only the minimum evidence needed to preserve ambiguity");
  assert.deepEqual(repeated[2].antecedents.map(item => item.mention.startUtf16), starts.slice(0, 2));
  assert.match(repeated[2].explanation, /at least two prior participant mentions/i);
  assert.match(repeated[2].explanation, /different people can share a name/i);
  assert.ok(repeated[2].evidence.some(item => item.evidenceId === "alex-first-mention"));
  assert.ok(repeated[2].evidence.some(item => item.evidenceId === "alex-second-mention"));
  assert.ok(repeated[2].evidence.some(item => item.evidenceId === "alex-fourth-mention"));
});
