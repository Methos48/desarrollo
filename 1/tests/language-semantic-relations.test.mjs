import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  LANGUAGE_CATALOG,
  combineApprovedLanguageSemanticRelationEntries,
  loadApprovedLanguageSemanticRelationsFromPackage,
  loadApprovedLanguageSyntaxFromPackage,
  processLanguageDocument,
  extractRuntime30NarrativeCandidates,
  buildRuntime30NarrativeCandidateState
} from "../dist/index.js";

const SENTENCE = "Mara opened the gate";
const TOKENS = [
  { id: 1, startUtf16: 0, endUtf16: 4, text: "Mara", lemma: "Mara", upos: "PROPN" },
  { id: 2, startUtf16: 5, endUtf16: 11, text: "opened", lemma: "open", upos: "VERB" },
  { id: 3, startUtf16: 12, endUtf16: 15, text: "the", lemma: "the", upos: "DET" },
  { id: 4, startUtf16: 16, endUtf16: 20, text: "gate", lemma: "gate", upos: "NOUN" }
];
const DEPENDENCIES = [
  { dependentId: 1, headId: 2, relation: "nsubj" },
  { dependentId: 2, headId: 0, relation: "root" },
  { dependentId: 3, headId: 4, relation: "det" },
  { dependentId: 4, headId: 2, relation: "obj" }
];

const GOAL_SENTENCE = "She wants to hide the key.";
const GOAL_TOKENS = [
  { id: 1, startUtf16: 0, endUtf16: 3, text: "She", lemma: "she", upos: "PRON" },
  { id: 2, startUtf16: 4, endUtf16: 9, text: "wants", lemma: "want", upos: "VERB" },
  { id: 3, startUtf16: 10, endUtf16: 12, text: "to", lemma: "to", upos: "PART" },
  { id: 4, startUtf16: 13, endUtf16: 17, text: "hide", lemma: "hide", upos: "VERB" },
  { id: 5, startUtf16: 18, endUtf16: 21, text: "the", lemma: "the", upos: "DET" },
  { id: 6, startUtf16: 22, endUtf16: 25, text: "key", lemma: "key", upos: "NOUN" },
  { id: 7, startUtf16: 25, endUtf16: 26, text: ".", lemma: ".", upos: "PUNCT" }
];
const GOAL_DEPENDENCIES = [
  { dependentId: 1, headId: 2, relation: "nsubj" },
  { dependentId: 2, headId: 0, relation: "root" },
  { dependentId: 3, headId: 4, relation: "mark" },
  { dependentId: 4, headId: 2, relation: "xcomp" },
  { dependentId: 5, headId: 6, relation: "det" },
  { dependentId: 6, headId: 4, relation: "obj" },
  { dependentId: 7, headId: 2, relation: "punct" }
];

function makePackage(baseLanguage, family, rows, reviewStatus = "approved", reviewMode = "human-double") {
  const bytes = new TextEncoder().encode(rows.map(row => JSON.stringify(row)).join("\n") + "\n");
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const language = LANGUAGE_CATALOG.find(item => item.tag === baseLanguage);
  assert.ok(language, "language catalog entry exists: " + baseLanguage);
  const resourceId = "semantic-relations-" + baseLanguage;
  return {
    bytes,
    resourceId,
    manifest: {
      schemaVersion: "1.0.0",
      packageId: "semantic-relations-test-" + baseLanguage,
      packageVersion: "0.1.0",
      baseLanguage,
      displayName: "Project-owned semantic-relations test " + baseLanguage,
      targetVariantTags: [baseLanguage],
      createdAt: "2026-12-04T12:00:00.000Z",
      ownerReference: "project",
      resources: [{
        resourceId,
        family,
        relativePath: "semantic-relations/" + baseLanguage + ".jsonl",
        format: "jsonl",
        byteLength: bytes.byteLength,
        sha256,
        languageTag: baseLanguage,
        variantTags: [baseLanguage],
        observedScripts: language.scripts,
        direction: language.defaultDirection,
        origin: "project-authored",
        rightsHolderReference: "project",
        rightsGrantReference: "grant:" + resourceId,
        creatorReference: "project-test-author",
        sourceReference: "project-authored-test:" + resourceId,
        createdAt: "2026-12-04T12:00:00.000Z",
        privacyStatus: "non-personal",
        review: {
          status: reviewStatus,
          mode: reviewMode,
          reviewerReferences: reviewMode === "ai-internal" ? [] : ["synthetic-reviewer-a", "synthetic-reviewer-b"],
          evidenceReference: "synthetic-review-evidence:" + resourceId,
          reviewedAt: "2026-12-04T12:00:00.000Z",
          ...(reviewMode === "ai-internal" ? {aiReview: {
            schemaVersion: "runtime30-ai-resource-review/1.0.0",
            policyId: "RUNTIME30_AI_EVALUATION_POLICY",
            primaryReviewReference: "ai-primary:" + resourceId,
            adversarialReviewReference: "ai-adversarial:" + resourceId,
            reviewedResourceSha256: sha256,
            blockingFindingCount: 0
          }} : {})
        }
      }]
    }
  };
}

const FRAME_ROWS = [{
  schemaVersion: "1.0.0",
  entryId: "en:open:transitive",
  variantTag: "en",
  predicateLemma: "open",
  frameId: "OPEN_TRANSITIVE",
  frameLabel: "someone causes an object to become accessible",
  mappings: [
    { dependencyRelation: "nsubj", semanticRole: "agent", expectedArgumentUpos: ["PROPN", "NOUN"] },
    { dependencyRelation: "obj", semanticRole: "patient", expectedArgumentUpos: ["NOUN", "PROPN"] }
  ]
}];

async function loadSyntax() {
  const resource = makePackage("en", "syntax", [{
    schemaVersion: "1.0.0",
    entryId: "en:mara-opened-gate",
    variantTag: "en",
    sentence: SENTENCE,
    tokens: TOKENS,
    dependencies: DEPENDENCIES
  }]);
  const loaded = await loadApprovedLanguageSyntaxFromPackage({
    languageTag: "en",
    manifest: resource.manifest,
    assets: [{ resourceId: resource.resourceId, bytes: resource.bytes }]
  });
  assert.equal(loaded.status, "loaded", loaded.error?.message);
  return loaded;
}

async function loadFrames(rows = FRAME_ROWS, reviewStatus = "approved", reviewMode = "human-double") {
  const resource = makePackage("en", "lexicon", rows, reviewStatus, reviewMode);
  const loaded = await loadApprovedLanguageSemanticRelationsFromPackage({
    languageTag: "en",
    manifest: resource.manifest,
    assets: [{ resourceId: resource.resourceId, bytes: resource.bytes }]
  });
  return { resource, loaded };
}

test("reviewed semantic frame maps explicit nsubj/obj dependencies to agent/patient roles", async () => {
  const syntax = await loadSyntax();
  const { loaded } = await loadFrames();
  assert.equal(loaded.status, "loaded", loaded.error?.message);
  const syntaxSentence = {
    index: 0, startUtf16: 0, endUtf16: SENTENCE.length, text: SENTENCE,
    status: "analyzed", candidates: [{
      entryId: "en:mara-opened-gate", annotationKind: "dependency-tree",
      tokens: TOKENS, dependencies: DEPENDENCIES, constituents: [], clauses: [],
      resourceId: syntax.entries[0].resourceId,
      provenance: {
        sourceReference: "test-syntax",
        reviewEvidenceReference: "test-review",
        reviewerReferences: ["reviewer-a", "reviewer-b"],
        reviewedAt: "2026-12-04T12:00:00.000Z",
        resourceSha256: "a".repeat(64)
      }
    }]
  };
  const { analyzeLanguageSemanticRelations } = await import("../dist/index.js");
  const result = analyzeLanguageSemanticRelations({
    languageTag: "en", sentence: syntaxSentence, entries: loaded.entries
  });
  assert.equal(result.status, "complete");
  assert.equal(result.coverage.relationCount, 2);
  assert.deepEqual(result.candidates[0].relations.map(item => item.semanticRole), ["agent", "patient"]);
  assert.deepEqual(result.candidates[0].relations.map(item => item.argument.text), ["Mara", "gate"]);
  assert.ok(result.candidates[0].relations.every(item => item.status === "syntax-supported"));
  for (const relation of result.candidates[0].relations) {
    assert.equal(SENTENCE.slice(relation.predicate.startUtf16, relation.predicate.endUtf16), "opened");
    assert.equal(SENTENCE.slice(relation.argument.startUtf16, relation.argument.endUtf16), relation.argument.text);
  }
});


test("reviewed participant/value role mapping emits an exact narrative goal candidate without promoting it to fact", async () => {
  const rows = [{
    schemaVersion: "1.0.0",
    entryId: "en:want:goal",
    variantTag: "en",
    predicateLemma: "want",
    frameId: "WANT_GOAL",
    frameLabel: "a participant wants a proposition or action",
    mappings: [
      { dependencyRelation: "nsubj", semanticRole: "experiencer", expectedArgumentUpos: ["PRON", "PROPN"] },
      { dependencyRelation: "xcomp", semanticRole: "goal-content", expectedArgumentUpos: ["VERB"] }
    ],
    narrativeStateMapping: {
      attribute: "goal",
      subjectRole: "experiencer",
      valueRole: "goal-content"
    }
  }];
  const { loaded } = await loadFrames(rows);
  assert.equal(loaded.status, "loaded", loaded.error?.message);
  const { analyzeLanguageSemanticRelations } = await import("../dist/index.js");
  const sentence = {
    index: 0,
    startUtf16: 0,
    endUtf16: GOAL_SENTENCE.length,
    text: GOAL_SENTENCE,
    status: "analyzed",
    candidates: [{
      entryId: "en:goal-sentence",
      annotationKind: "dependency-tree",
      tokens: GOAL_TOKENS,
      dependencies: GOAL_DEPENDENCIES
    }]
  };
  const result = analyzeLanguageSemanticRelations({
    languageTag: "en",
    sentence,
    entries: loaded.entries
  });
  assert.equal(result.status, "complete");
  assert.equal(result.candidates.length, 1);
  assert.deepEqual(result.candidates[0].narrativeStates, [{
    predicate: {
      text: "wants", lemma: "want", upos: "VERB",
      startUtf16: 4, endUtf16: 9
    },
    attribute: "goal",
    subject: {
      text: "She", lemma: "she", upos: "PRON",
      startUtf16: 0, endUtf16: 3
    },
    value: {
      text: "to hide the key",
      startUtf16: 10, endUtf16: 25
    },
    evidence: {
      text: "She wants to hide the key",
      startUtf16: 0, endUtf16: 25
    }
  }]);

  const noComplement = analyzeLanguageSemanticRelations({
    languageTag: "en",
    sentence: {
      ...sentence,
      candidates: [{
        ...sentence.candidates[0],
        dependencies: GOAL_DEPENDENCIES.filter(item => item.relation !== "xcomp")
      }]
    },
    entries: loaded.entries
  });
  assert.equal(noComplement.candidates.length, 1);
  assert.equal(noComplement.candidates[0].narrativeStates, undefined,
    "a subject alone must not generate a goal value");

  const twoGoalSentence = "She wants to hide; he wants to flee";
  const firstWant = twoGoalSentence.indexOf("wants");
  const secondWant = twoGoalSentence.indexOf("wants", firstWant + 1);
  const firstTo = twoGoalSentence.indexOf("to");
  const secondTo = twoGoalSentence.indexOf("to", firstTo + 2);
  const hideStart = twoGoalSentence.indexOf("hide");
  const fleeStart = twoGoalSentence.indexOf("flee");
  const semicolon = twoGoalSentence.indexOf(";");
  const heStart = twoGoalSentence.indexOf("he");
  const twoGoalTokens = [
    { id: 1, startUtf16: 0, endUtf16: 3, text: "She", lemma: "she", upos: "PRON" },
    { id: 2, startUtf16: firstWant, endUtf16: firstWant + 5, text: "wants", lemma: "want", upos: "VERB" },
    { id: 3, startUtf16: firstTo, endUtf16: firstTo + 2, text: "to", lemma: "to", upos: "PART" },
    { id: 4, startUtf16: hideStart, endUtf16: hideStart + 4, text: "hide", lemma: "hide", upos: "VERB" },
    { id: 5, startUtf16: semicolon, endUtf16: semicolon + 1, text: ";", lemma: ";", upos: "PUNCT" },
    { id: 6, startUtf16: heStart, endUtf16: heStart + 2, text: "he", lemma: "he", upos: "PRON" },
    { id: 7, startUtf16: secondWant, endUtf16: secondWant + 5, text: "wants", lemma: "want", upos: "VERB" },
    { id: 8, startUtf16: secondTo, endUtf16: secondTo + 2, text: "to", lemma: "to", upos: "PART" },
    { id: 9, startUtf16: fleeStart, endUtf16: fleeStart + 4, text: "flee", lemma: "flee", upos: "VERB" }
  ];
  const twoGoals = analyzeLanguageSemanticRelations({
    languageTag: "en",
    sentence: {
      index: 0,
      startUtf16: 0,
      endUtf16: twoGoalSentence.length,
      text: twoGoalSentence,
      status: "analyzed",
      candidates: [{
        entryId: "en:two-independent-want-predicates",
        annotationKind: "dependency-tree",
        tokens: twoGoalTokens,
        dependencies: [
          { dependentId: 1, headId: 2, relation: "nsubj" },
          { dependentId: 2, headId: 0, relation: "root" },
          { dependentId: 3, headId: 4, relation: "mark" },
          { dependentId: 4, headId: 2, relation: "xcomp" },
          { dependentId: 5, headId: 2, relation: "punct" },
          { dependentId: 6, headId: 7, relation: "nsubj" },
          { dependentId: 7, headId: 2, relation: "conj" },
          { dependentId: 8, headId: 9, relation: "mark" },
          { dependentId: 9, headId: 7, relation: "xcomp" }
        ]
      }]
    },
    entries: loaded.entries
  });
  assert.equal(twoGoals.candidates.length, 1);
  assert.equal(twoGoals.candidates[0].narrativeStates.length, 2);
  assert.deepEqual(twoGoals.candidates[0].narrativeStates.map(item => [
    item.predicate.startUtf16, item.subject.text, item.value.text
  ]), [
    [firstWant, "She", "to hide"],
    [secondWant, "he", "to flee"]
  ]);

  const repeatedPredicateSentence = "She wants; wants to hide the key";
  const repeatedPredicate = analyzeLanguageSemanticRelations({
    languageTag: "en",
    sentence: {
      index: 0,
      startUtf16: 0,
      endUtf16: repeatedPredicateSentence.length,
      text: repeatedPredicateSentence,
      status: "analyzed",
      candidates: [{
        entryId: "en:repeated-want-predicates",
        annotationKind: "dependency-tree",
        tokens: [
          { id: 1, startUtf16: 0, endUtf16: 3, text: "She", lemma: "she", upos: "PRON" },
          { id: 2, startUtf16: 4, endUtf16: 9, text: "wants", lemma: "want", upos: "VERB" },
          { id: 3, startUtf16: 9, endUtf16: 10, text: ";", lemma: ";", upos: "PUNCT" },
          { id: 4, startUtf16: 11, endUtf16: 16, text: "wants", lemma: "want", upos: "VERB" },
          { id: 5, startUtf16: 17, endUtf16: 19, text: "to", lemma: "to", upos: "PART" },
          { id: 6, startUtf16: 20, endUtf16: 24, text: "hide", lemma: "hide", upos: "VERB" },
          { id: 7, startUtf16: 25, endUtf16: 28, text: "the", lemma: "the", upos: "DET" },
          { id: 8, startUtf16: 29, endUtf16: 32, text: "key", lemma: "key", upos: "NOUN" }
        ],
        dependencies: [
          { dependentId: 1, headId: 2, relation: "nsubj" },
          { dependentId: 2, headId: 0, relation: "root" },
          { dependentId: 3, headId: 2, relation: "punct" },
          { dependentId: 4, headId: 2, relation: "conj" },
          { dependentId: 5, headId: 6, relation: "mark" },
          { dependentId: 6, headId: 4, relation: "xcomp" },
          { dependentId: 7, headId: 8, relation: "det" },
          { dependentId: 8, headId: 6, relation: "obj" }
        ]
      }]
    },
    entries: loaded.entries
  });
  assert.equal(repeatedPredicate.candidates.length, 1);
  assert.equal(repeatedPredicate.candidates[0].narrativeStates, undefined,
    "a subject of the first predicate must not combine with a goal complement of the second");
});

test("end-to-end semantic frame analysis becomes a source-quoted narrative event and character-goal candidate", async () => {
  const rows = [{
    schemaVersion: "1.0.0",
    entryId: "en:want:goal-e2e",
    variantTag: "en",
    predicateLemma: "want",
    frameId: "WANT_GOAL_E2E",
    frameLabel: "a participant wants an action",
    mappings: [
      { dependencyRelation: "nsubj", semanticRole: "experiencer", expectedArgumentUpos: ["PRON", "PROPN"] },
      { dependencyRelation: "xcomp", semanticRole: "goal-content", expectedArgumentUpos: ["VERB"] }
    ],
    narrativeStateMapping: {
      attribute: "goal",
      subjectRole: "experiencer",
      valueRole: "goal-content"
    }
  }];
  const { loaded } = await loadFrames(rows);
  assert.equal(loaded.status, "loaded", loaded.error?.message);

  const sentence = {
    index: 0,
    startUtf16: 0,
    endUtf16: GOAL_SENTENCE.length,
    text: GOAL_SENTENCE,
    status: "analyzed",
    candidates: [{
      entryId: "en:goal-e2e-sentence",
      annotationKind: "dependency-tree",
      tokens: GOAL_TOKENS,
      dependencies: GOAL_DEPENDENCIES
    }]
  };
  const { analyzeLanguageSemanticRelations } = await import("../dist/index.js");
  const semanticAnalysis = analyzeLanguageSemanticRelations({
    languageTag: "en",
    sentence,
    entries: loaded.entries
  });
  assert.equal(semanticAnalysis.status, "complete");
  assert.equal(semanticAnalysis.candidates.length, 1);
  assert.equal(semanticAnalysis.candidates[0].narrativeStates.length, 1);

  // Exercise the real analyzer payload through the same specialist-evidence
  // boundary consumed by the narrative runtime, rather than hand-writing a
  // pre-shaped semantic frame for the extraction fixture.
  const specialistEvidence = {
    evidenceId: "specialist:semantic-relations:goal-e2e",
    engine: "linguistic-specialist",
    engineVersion: "language-document-runtime@0.6.41",
    languageTag: "en",
    layer: "semantic-relations",
    status: "candidate",
    span: { start: 0, end: GOAL_SENTENCE.length },
    payload: semanticAnalysis,
    scoreMeaning: "reviewed dependency-to-semantic-role mapping",
    sourceKind: "project-owned",
    provenance: ["runtime:semantic-frame-e2e"]
  };
  const extraction = extractRuntime30NarrativeCandidates(
    GOAL_SENTENCE,
    "en",
    [{
      engine: "linguistic-specialist",
      engineVersion: specialistEvidence.engineVersion,
      diagnostics: [],
      evidence: [specialistEvidence]
    }]
  );
  assert.equal(extraction.candidates.length, 1);
  const event = extraction.candidates[0];
  assert.equal(event.status, "candidate");
  assert.equal(event.predicate, "wants");
  assert.deepEqual(event.arguments.map(item => [item.role, item.text]), [
    ["experiencer", "She"],
    ["goal-content", "hide"]
  ]);
  assert.equal(event.narrativeStates.length, 1);
  assert.equal(event.narrativeStates[0].attribute, "goal");
  assert.equal(event.narrativeStates[0].value, "to hide the key");

  const graph = buildRuntime30NarrativeCandidateState(
    "semantic-goal-end-to-end",
    GOAL_SENTENCE,
    "en",
    extraction
  );
  assert.equal(graph.events.length, 1);
  assert.equal(graph.events[0].status, "candidate");
  assert.equal(graph.characters.length, 1);
  assert.equal(graph.characters[0].identityStatus, "mention-only");
  assert.deepEqual(graph.characters[0].aliases, ["She"]);
  assert.equal(graph.states.length, 1);
  assert.equal(graph.states[0].characterId, graph.characters[0].id);
  assert.equal(graph.states[0].attribute, "goal");
  assert.equal(graph.states[0].value, "to hide the key");
  assert.equal(graph.states[0].status, "candidate");
  assert.equal(graph.states[0].atEventId, graph.events[0].id);
  assert.ok(graph.states[0].evidence.every(item =>
    GOAL_SENTENCE.slice(item.startUtf16, item.endUtf16) === item.quote
  ));
});

test("end-to-end semantic extraction preserves two character goals from repeated predicate occurrences", async () => {
  const rows = [{
    schemaVersion: "1.0.0",
    entryId: "en:want:goal-repeated-e2e",
    variantTag: "en",
    predicateLemma: "want",
    frameId: "WANT_GOAL_REPEATED_E2E",
    frameLabel: "a participant wants an action",
    mappings: [
      { dependencyRelation: "nsubj", semanticRole: "experiencer", expectedArgumentUpos: ["PRON", "PROPN"] },
      { dependencyRelation: "xcomp", semanticRole: "goal-content", expectedArgumentUpos: ["VERB"] }
    ],
    narrativeStateMapping: {
      attribute: "goal",
      subjectRole: "experiencer",
      valueRole: "goal-content"
    }
  }];
  const { loaded } = await loadFrames(rows);
  assert.equal(loaded.status, "loaded", loaded.error?.message);

  const text = "She wants to hide; he wants to flee";
  const firstWant = text.indexOf("wants");
  const secondWant = text.indexOf("wants", firstWant + 1);
  const firstTo = text.indexOf("to");
  const secondTo = text.indexOf("to", firstTo + 2);
  const hideStart = text.indexOf("hide");
  const fleeStart = text.indexOf("flee");
  const semicolon = text.indexOf(";");
  const heStart = text.indexOf("he");
  const tokens = [
    { id: 1, startUtf16: 0, endUtf16: 3, text: "She", lemma: "she", upos: "PRON" },
    { id: 2, startUtf16: firstWant, endUtf16: firstWant + 5, text: "wants", lemma: "want", upos: "VERB" },
    { id: 3, startUtf16: firstTo, endUtf16: firstTo + 2, text: "to", lemma: "to", upos: "PART" },
    { id: 4, startUtf16: hideStart, endUtf16: hideStart + 4, text: "hide", lemma: "hide", upos: "VERB" },
    { id: 5, startUtf16: semicolon, endUtf16: semicolon + 1, text: ";", lemma: ";", upos: "PUNCT" },
    { id: 6, startUtf16: heStart, endUtf16: heStart + 2, text: "he", lemma: "he", upos: "PRON" },
    { id: 7, startUtf16: secondWant, endUtf16: secondWant + 5, text: "wants", lemma: "want", upos: "VERB" },
    { id: 8, startUtf16: secondTo, endUtf16: secondTo + 2, text: "to", lemma: "to", upos: "PART" },
    { id: 9, startUtf16: fleeStart, endUtf16: fleeStart + 4, text: "flee", lemma: "flee", upos: "VERB" }
  ];
  const sentence = {
    index: 0,
    startUtf16: 0,
    endUtf16: text.length,
    text,
    status: "analyzed",
    candidates: [{
      entryId: "en:two-goals-e2e-sentence",
      annotationKind: "dependency-tree",
      tokens,
      dependencies: [
        { dependentId: 1, headId: 2, relation: "nsubj" },
        { dependentId: 2, headId: 0, relation: "root" },
        { dependentId: 3, headId: 4, relation: "mark" },
        { dependentId: 4, headId: 2, relation: "xcomp" },
        { dependentId: 5, headId: 2, relation: "punct" },
        { dependentId: 6, headId: 7, relation: "nsubj" },
        { dependentId: 7, headId: 2, relation: "conj" },
        { dependentId: 8, headId: 9, relation: "mark" },
        { dependentId: 9, headId: 7, relation: "xcomp" }
      ]
    }]
  };
  const { analyzeLanguageSemanticRelations } = await import("../dist/index.js");
  const semantic = analyzeLanguageSemanticRelations({
    languageTag: "en",
    sentence,
    entries: loaded.entries
  });
  assert.equal(semantic.status, "complete");
  assert.equal(semantic.candidates.length, 1);
  assert.equal(semantic.candidates[0].narrativeStates.length, 2);

  const extraction = extractRuntime30NarrativeCandidates(text, "en", [{
    engine: "linguistic-specialist",
    engineVersion: "language-document-runtime@0.6.41",
    diagnostics: [],
    evidence: [{
      evidenceId: "specialist:semantic-relations:two-goals-e2e",
      engine: "linguistic-specialist",
      engineVersion: "language-document-runtime@0.6.41",
      languageTag: "en",
      layer: "semantic-relations",
      status: "candidate",
      span: { start: 0, end: text.length },
      payload: semantic,
      scoreMeaning: "reviewed dependency-to-semantic-role mapping",
      sourceKind: "project-owned",
      provenance: ["runtime:semantic-frame-e2e"]
    }]
  }]);
  assert.equal(extraction.candidates.length, 2);
  assert.deepEqual(extraction.candidates.map(event => [
    event.predicateStartUtf16,
    event.arguments.find(argument => argument.role === "experiencer")?.text,
    event.narrativeStates?.map(state => state.value)
  ]), [
    [firstWant, "She", ["to hide"]],
    [secondWant, "he", ["to flee"]]
  ]);

  const graph = buildRuntime30NarrativeCandidateState(
    "two-goals-semantic-e2e",
    text,
    "en",
    extraction
  );
  assert.equal(graph.events.length, 2);
  assert.equal(graph.characters.length, 2);
  assert.equal(graph.states.length, 2);
  assert.deepEqual(graph.states.map(state => [
    state.value,
    graph.events.find(event => event.id === state.atEventId)?.predicate
  ]), [
    ["to hide", "wants"],
    ["to flee", "wants"]
  ]);
  assert.deepEqual(graph.characters.map(character => character.aliases[0]), ["She", "he"]);
  assert.ok(graph.states.every(state => state.status === "candidate"));
  assert.ok(graph.states.every(state => state.evidence.every(item =>
    text.slice(item.startUtf16, item.endUtf16) === item.quote
  )));
});

test("semantic frame loader rejects narrative-state mappings whose roles are not declared by the frame", async () => {
  const invalidRows = [{
    schemaVersion: "1.0.0",
    entryId: "en:want:invalid-goal",
    variantTag: "en",
    predicateLemma: "want",
    frameId: "WANT_GOAL",
    frameLabel: "invalid state mapping",
    mappings: [{
      dependencyRelation: "nsubj",
      semanticRole: "experiencer",
      expectedArgumentUpos: ["PRON"]
    }],
    narrativeStateMapping: {
      attribute: "goal",
      subjectRole: "experiencer",
      valueRole: "goal-content"
    }
  }];
  const { loaded } = await loadFrames(invalidRows);
  assert.notEqual(loaded.status, "loaded");
  assert.equal(loaded.entries.length, 0);
});

test("semantic frame is exact-locale scoped and does not leak across languages", async () => {
  const { loaded } = await loadFrames();
  const syntax = {
    index: 0, startUtf16: 0, endUtf16: SENTENCE.length, text: SENTENCE,
    status: "analyzed", candidates: []
  };
  const { analyzeLanguageSemanticRelations } = await import("../dist/index.js");
  const result = analyzeLanguageSemanticRelations({
    languageTag: "es", sentence: syntax, entries: loaded.entries
  });
  assert.equal(result.status, "unavailable");
  assert.equal(result.warning, "no-approved-semantic-frame-for-exact-variant");
});

test("semantic-relations preserves attested AI-internal provenance bound to resource SHA-256", async () => {
  const {resource, loaded} = await loadFrames(FRAME_ROWS, "approved", "ai-internal");
  assert.equal(loaded.status, "loaded");
  assert.equal(loaded.entries[0].reviewMode, "ai-internal");
  assert.deepEqual(loaded.entries[0].aiReviewReferences, [
    "ai-primary:" + resource.resourceId, "ai-adversarial:" + resource.resourceId
  ]);
});

test("semantic-relations rejects an AI review bound to different resource bytes", async () => {
  const {resource} = await loadFrames(FRAME_ROWS, "approved", "ai-internal");
  const manifest = structuredClone(resource.manifest);
  manifest.resources[0].review.aiReview.reviewedResourceSha256 = "0".repeat(64);
  const loaded = await loadApprovedLanguageSemanticRelationsFromPackage({
    languageTag: "en", manifest, assets: [{resourceId:resource.resourceId,bytes:resource.bytes}]
  });
  assert.equal(loaded.status, "rejected");
});

test("loader rejects semantic frame packages that have not passed review", async () => {
  const { loaded } = await loadFrames(FRAME_ROWS, "pending");
  assert.equal(loaded.status, "pending");
  assert.equal(loaded.entries.length, 0);
});

test("loader rejects tampered semantic frame asset bytes", async () => {
  const resource = makePackage("en", "lexicon", FRAME_ROWS);
  const changed = new Uint8Array(resource.bytes);
  changed[changed.length - 3] ^= 1;
  const loaded = await loadApprovedLanguageSemanticRelationsFromPackage({
    languageTag: "en",
    manifest: resource.manifest,
    assets: [{ resourceId: resource.resourceId, bytes: changed }]
  });
  assert.equal(loaded.status, "rejected");
  assert.match(loaded.error.code, /integrity|mismatch/u);
});

test("combiner accepts only verified semantic relation collections", async () => {
  const { loaded } = await loadFrames();
  assert.ok(combineApprovedLanguageSemanticRelationEntries([loaded.entries]));
  assert.equal(combineApprovedLanguageSemanticRelationEntries([FRAME_ROWS]), null);
});

test("semantic roles require dependency evidence and never invent absent arguments", async () => {
  const { loaded } = await loadFrames();
  const { analyzeLanguageSemanticRelations } = await import("../dist/index.js");
  const noObject = {
    index: 0, startUtf16: 0, endUtf16: SENTENCE.length, text: SENTENCE,
    status: "analyzed", candidates: [{
      entryId: "synthetic-no-object", annotationKind: "dependency-tree",
      tokens: TOKENS, dependencies: [
        { dependentId: 1, headId: 2, relation: "nsubj" },
        { dependentId: 2, headId: 0, relation: "root" },
        { dependentId: 3, headId: 4, relation: "det" },
        { dependentId: 4, headId: 0, relation: "root" }
      ]
    }]
  };
  const result = analyzeLanguageSemanticRelations({
    languageTag: "en", sentence: noObject, entries: loaded.entries
  });
  assert.equal(result.coverage.relationCount, 1);
  assert.deepEqual(result.candidates[0].relations.map(item => item.semanticRole), ["agent"]);
});

test("public document pipeline exposes semantic relation profiles", async () => {
  const syntaxPackage = makePackage("en", "syntax", [{
    schemaVersion: "1.0.0",
    entryId: "en:mara-opened-gate",
    variantTag: "en",
    sentence: SENTENCE,
    tokens: TOKENS,
    dependencies: DEPENDENCIES
  }]);
  const framePackage = makePackage("en", "lexicon", FRAME_ROWS);
  const [syntax, frames] = await Promise.all([
    loadApprovedLanguageSyntaxFromPackage({
      languageTag: "en", manifest: syntaxPackage.manifest,
      assets: [{ resourceId: syntaxPackage.resourceId, bytes: syntaxPackage.bytes }]
    }),
    loadApprovedLanguageSemanticRelationsFromPackage({
      languageTag: "en", manifest: framePackage.manifest,
      assets: [{ resourceId: framePackage.resourceId, bytes: framePackage.bytes }]
    })
  ]);
  assert.equal(syntax.status, "loaded");
  assert.equal(frames.status, "loaded");
  const result = processLanguageDocument({
    projectId: "semantic-relations-runtime",
    documentId: "mara-opened-gate",
    revision: 1,
    fileName: "chapter.txt",
    bytes: new TextEncoder().encode(SENTENCE),
    languageTag: "en",
    approvedSyntaxEntries: syntax.entries,
    approvedSemanticRelationEntries: frames.entries
  });
  assert.notEqual(result.status, "rejected", result.error?.message);
  assert.equal(result.semanticRelationProfiles.length, 1);
  const analysis = result.semanticRelationProfiles[0].analysis;
  assert.equal(analysis.coverage.relationCount, 2);
  assert.deepEqual(analysis.candidates[0].relations.map(item => item.semanticRole), ["agent", "patient"]);
});

test("semantic role package and mapping contracts run technically for all 30 base locales", async () => {
  const { analyzeLanguageSemanticRelations } = await import("../dist/index.js");
  assert.equal(LANGUAGE_CATALOG.length, 30);
  for (const language of LANGUAGE_CATALOG) {
    const rows = [{
      schemaVersion: "1.0.0",
      entryId: language.tag + ":act-frame",
      variantTag: language.tag,
      predicateLemma: "act",
      frameId: "SYNTHETIC_ACT",
      frameLabel: "synthetic test frame",
      mappings: [{ dependencyRelation: "nsubj", semanticRole: "agent", expectedArgumentUpos: ["NOUN"] }]
    }];
    const resource = makePackage(language.tag, "lexicon", rows);
    const loaded = await loadApprovedLanguageSemanticRelationsFromPackage({
      languageTag: language.tag,
      manifest: resource.manifest,
      assets: [{ resourceId: resource.resourceId, bytes: resource.bytes }]
    });
    assert.equal(loaded.status, "loaded", language.tag);
    const sentence = {
      index: 0, startUtf16: 0, endUtf16: 11, text: "entity acts",
      status: "analyzed",
      candidates: [{
        entryId: "synthetic-syntax",
        annotationKind: "dependency-tree",
        tokens: [
          { id: 1, startUtf16: 0, endUtf16: 6, text: "entity", lemma: "entity", upos: "NOUN" },
          { id: 2, startUtf16: 7, endUtf16: 11, text: "acts", lemma: "act", upos: "VERB" }
        ],
        dependencies: [{ dependentId: 1, headId: 2, relation: "nsubj" }]
      }]
    };
    const result = analyzeLanguageSemanticRelations({
      languageTag: language.tag, sentence, entries: loaded.entries
    });
    assert.equal(result.status, "complete", language.tag);
    assert.equal(result.coverage.supportedRelationCount, 1, language.tag);
  }
});


test("semantic-role arguments retain all morphological readings and exact FEATS evidence", async () => {
  const { loaded } = await loadFrames();
  const syntaxSentence = {
    index: 0, startUtf16: 0, endUtf16: SENTENCE.length, text: SENTENCE,
    status: "analyzed", candidates: [{
      entryId: "en:mara-opened-gate", annotationKind: "dependency-tree",
      tokens: TOKENS, dependencies: DEPENDENCIES, constituents: [], clauses: [],
      resourceId: "syntax-resource",
      provenance: {
        sourceReference: "test-syntax", reviewEvidenceReference: "test-review",
        reviewerReferences: ["reviewer-a", "reviewer-b"],
        reviewedAt: "2026-12-04T12:00:00.000Z", resourceSha256: "a".repeat(64)
      }
    }]
  };
  const morphology = {
    status: "complete",
    language: { tag: "en", baseLanguage: "en", resolution: "exact-variant" },
    source: { startUtf16: 0, endUtf16: SENTENCE.length, textLengthUtf16: SENTENCE.length },
    tokens: [
      { startUtf16: 0, endUtf16: 4, surfaceForm: "Mara", status: "analyzed", candidates: [
        { lemma: "Mara", upos: "PROPN", featureBundle: "Number=Sing", features: { Number: ["Sing"] },
          entryIds: ["mara-1"], resourceIds: ["morph-en"] }
      ] },
      { startUtf16: 5, endUtf16: 11, surfaceForm: "opened", status: "analyzed", candidates: [
        { lemma: "open", upos: "VERB", featureBundle: "Tense=Past|VerbForm=Fin|Voice=Act",
          features: { Tense: ["Past"], VerbForm: ["Fin"], Voice: ["Act"] },
          entryIds: ["open-past"], resourceIds: ["morph-en"] }
      ] },
      { startUtf16: 12, endUtf16: 15, surfaceForm: "the", status: "analyzed", candidates: [
        { lemma: "the", upos: "DET", featureBundle: "_", features: {},
          entryIds: ["the-det"], resourceIds: ["morph-en"] }
      ] },
      { startUtf16: 16, endUtf16: 20, surfaceForm: "gate", status: "analyzed", candidates: [
        { lemma: "gate", upos: "NOUN", featureBundle: "Number=Sing", features: { Number: ["Sing"] },
          entryIds: ["gate-n"], resourceIds: ["morph-en"] }
      ] }
    ]
  };
  const { analyzeLanguageSemanticRelations } = await import("../dist/index.js");
  const result = analyzeLanguageSemanticRelations({
    languageTag: "en", sentence: syntaxSentence, entries: loaded.entries, morphology
  });
  assert.equal(result.status, "complete");
  const agent = result.candidates[0].relations.find(item => item.semanticRole === "agent");
  const patient = result.candidates[0].relations.find(item => item.semanticRole === "patient");
  assert.equal(agent.argument.morphologyStatus, "confirmed");
  assert.deepEqual(agent.argument.morphologyAnalyses[0].features, { Number: ["Sing"] });
  assert.deepEqual(patient.argument.morphologyAnalyses[0].features, { Number: ["Sing"] });
});


test("competing semantic roles for one dependency are preserved as ambiguous", async () => {
  const rows = [{
    ...FRAME_ROWS[0],
    mappings: [
      { dependencyRelation: "nsubj", semanticRole: "agent", expectedArgumentUpos: ["PROPN", "NOUN"] },
      { dependencyRelation: "nsubj", semanticRole: "experiencer", expectedArgumentUpos: ["PROPN", "NOUN"] },
      { dependencyRelation: "obj", semanticRole: "patient", expectedArgumentUpos: ["NOUN", "PROPN"] }
    ]
  }];
  const syntax = await loadSyntax();
  const { loaded } = await loadFrames(rows);
  assert.equal(loaded.status, "loaded", loaded.error?.message);
  const syntaxSentence = {
    index: 0, startUtf16: 0, endUtf16: SENTENCE.length, text: SENTENCE,
    status: "analyzed", candidates: [{
      entryId: "en:mara-opened-gate", annotationKind: "dependency-tree",
      tokens: TOKENS, dependencies: DEPENDENCIES, constituents: [], clauses: [],
      resourceId: syntax.entries[0].resourceId,
      provenance: {
        sourceReference: "test-syntax",
        reviewEvidenceReference: "test-review",
        reviewerReferences: ["reviewer-a", "reviewer-b"],
        reviewedAt: "2026-12-04T12:00:00.000Z",
        resourceSha256: "a".repeat(64)
      }
    }]
  };
  const { analyzeLanguageSemanticRelations } = await import("../dist/index.js");
  const result = analyzeLanguageSemanticRelations({
    languageTag: "en", sentence: syntaxSentence, entries: loaded.entries
  });
  assert.equal(result.status, "partial");
  assert.equal(result.coverage.relationCount, 3);
  assert.equal(result.coverage.supportedRelationCount, 1);
  assert.equal(result.coverage.ambiguousRelationCount, 2);
  assert.equal(result.coverage.conflictCount, 0);
  assert.deepEqual(
    result.candidates[0].relations.map(item => item.semanticRole),
    ["agent", "experiencer", "patient"]
  );
  assert.deepEqual(
    result.candidates[0].relations.map(item => item.status),
    ["mapping-ambiguous", "mapping-ambiguous", "syntax-supported"]
  );
  assert.deepEqual(
    result.candidates[0].relations.map(item => item.supported),
    [false, false, true]
  );
});


test("semantic frame predicate matching uses locale-aware Unicode case folding", async () => {
  const rows = [{
    ...FRAME_ROWS[0],
    predicateLemma: "OPEN"
  }];
  const syntax = await loadSyntax();
  const { loaded } = await loadFrames(rows);
  assert.equal(loaded.status, "loaded", loaded.error?.message);
  const syntaxSentence = {
    index: 0, startUtf16: 0, endUtf16: SENTENCE.length, text: SENTENCE,
    status: "analyzed", candidates: [{
      entryId: "en:mara-opened-gate", annotationKind: "dependency-tree",
      tokens: TOKENS, dependencies: DEPENDENCIES, constituents: [], clauses: [],
      resourceId: syntax.entries[0].resourceId,
      provenance: {
        sourceReference: "test-syntax",
        reviewEvidenceReference: "test-review",
        reviewerReferences: ["reviewer-a", "reviewer-b"],
        reviewedAt: "2026-12-04T12:00:00.000Z",
        resourceSha256: "a".repeat(64)
      }
    }]
  };
  const { analyzeLanguageSemanticRelations } = await import("../dist/index.js");
  const result = analyzeLanguageSemanticRelations({
    languageTag: "en", sentence: syntaxSentence, entries: loaded.entries
  });
  assert.equal(result.status, "complete", JSON.stringify(result));
  assert.equal(result.coverage.relationCount, 2);
  assert.deepEqual(result.candidates[0].relations.map(item => item.semanticRole), ["agent", "patient"]);
});


test("unmatched supplied morphology cannot certify semantic-role support or complete analysis", async () => {
  const { loaded } = await loadFrames();
  const { analyzeLanguageSemanticRelations } = await import("../dist/index.js");
  const sentence = {
    index: 0, startUtf16: 0, endUtf16: SENTENCE.length, text: SENTENCE,
    status: "analyzed",
    candidates: [{
      entryId: "en:mara-opened-gate", annotationKind: "dependency-tree",
      tokens: TOKENS, dependencies: DEPENDENCIES, constituents: [], clauses: []
    }]
  };
  const morphology = {
    status: "complete",
    language: { tag: "en", baseLanguage: "en", resolution: "exact-variant" },
    source: { startUtf16: 0, endUtf16: SENTENCE.length, textLengthUtf16: SENTENCE.length },
    tokens: [
      { startUtf16: 0, endUtf16: 4, surfaceForm: "Mara", status: "unmatched", candidates: [] },
      { startUtf16: 16, endUtf16: 20, surfaceForm: "gate", status: "unmatched", candidates: [] }
    ]
  };
  const result = analyzeLanguageSemanticRelations({
    languageTag: "en", sentence, entries: loaded.entries, morphology
  });
  assert.equal(result.status, "partial");
  assert.equal(result.coverage.complete, false);
  assert.equal(result.coverage.relationCount, 2);
  assert.equal(result.coverage.supportedRelationCount, 0);
  assert.equal(result.coverage.conflictCount, 0);
  assert.ok(result.candidates[0].relations.every(item =>
    item.status === "morphology-unmatched" && item.supported === false
  ));
});
