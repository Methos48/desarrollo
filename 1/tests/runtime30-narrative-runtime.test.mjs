import test from "node:test";
import assert from "node:assert/strict";
import {
  analyzeRuntime30NarrativeSegment,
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
            upos: "PROPN",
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
  assert.equal(result.memory.state.characters.length, 0);
  assert.equal(result.memory.state.relations.length, 0);
  assert.equal(result.narrativeStatus, "candidate-only");
  assert.equal(result.memory.state.events[0].evidence[0].quote, "opened");
  assert.equal(result.memory.state.events[0].arguments[0].text, "Mara");
  assert.match(result.capabilityBoundary, /Cross-sentence identity/);
  assert.equal(result.capabilityBoundary, RUNTIME30_NARRATIVE_CAPABILITY_BOUNDARY);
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
  assert.equal(fixture.calls.filter(item => item[0] === "linguistic-specialist")[1][1].contextBefore, firstText);
  assert.equal(second.narrativeStatus, "candidate-only");
  assert.equal(second.memory.state.characters.length, 0,
    "a pronoun in the next segment must not be silently resolved to Mara");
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
