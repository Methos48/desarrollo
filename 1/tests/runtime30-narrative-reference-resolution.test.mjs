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

function analyze(text, events) {
  return buildRuntime30NarrativeState({
    storyId: "reference-story",
    languageTag: "en",
    text,
    characters: [],
    events,
    relations: [],
  });
}

test("preserves morphology and resolves a uniquely compatible pronoun to a provisional antecedent candidate", () => {
  const text = "Mara entered. Tom arrived. She spoke.";
  const state = analyze(text, [
    event(text, "mara-enter", "entered", [argument(text, "Mara", "mara-name", "agent", "PROPN", "Fem")]),
    event(text, "tom-arrive", "arrived", [argument(text, "Tom", "tom-name", "agent", "PROPN", "Masc")]),
    event(text, "she-speak", "spoke", [argument(text, "She", "she-pronoun", "agent", "PRON", "Fem")]),
  ]);
  const resolution = resolveRuntime30NarrativeReferences(state);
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
