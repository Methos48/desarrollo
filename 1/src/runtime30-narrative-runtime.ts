/**
 * RUNTIME-30 — integrated narrative runtime.
 *
 * Connects the real multi-engine boundary to narrative candidate extraction
 * and the story-state graph. It deliberately does not promote clause frames
 * into facts or claim cross-sentence understanding that the engines have not
 * evidenced.
 */
import {
  analyzeWithRuntime30Engines,
  createRuntime30EngineRequest,
  RUNTIME30_MAX_CONTEXT_TEXT_UNITS,
  type Runtime30MultiEngineOptions,
  type Runtime30MultiEngineResult,
} from "./runtime30-multi-engine-orchestrator.js";
import type { Runtime30EngineBundle, Runtime30Layer } from "./language-engine-contracts.js";
import {
  buildRuntime30NarrativeCandidateState,
  extractRuntime30NarrativeCandidatesFromResult,
  type Runtime30NarrativeExtractionResult,
} from "./runtime30-narrative-extraction.js";
import {
  buildRuntime30NarrativeState,
  extendRuntime30NarrativeState,
  RUNTIME30_NARRATIVE_SCHEMA,
  type NarrativeStoryState,
  type NarrativeStoryInput,
} from "./runtime30-narrative-state.js";

export type Runtime30NarrativeInterpretationStatus =
  | "evidence-backed-partial"
  | "candidate-only"
  | "insufficient-evidence"
  | "conflicted";

export interface Runtime30NarrativeMemory {
  /** In-memory continuation snapshot; persistence/encryption is the caller's responsibility. */
  readonly state: NarrativeStoryState;
  /** Exact concatenated source prefix required to validate and rebase later evidence spans. */
  readonly sourceText: string;
}

export interface Runtime30NarrativeRuntimeInput {
  readonly storyId: string;
  readonly languageTag: string;
  /** One non-empty segment. Segment boundaries are supplied by the caller. */
  readonly text: string;
  readonly previous?: Runtime30NarrativeMemory;
  /** Overrides the default previous-segment tail when supplied. */
  readonly contextBefore?: string;
  readonly contextAfter?: string;
  readonly requestedLayers?: readonly Runtime30Layer[];
}

export interface Runtime30NarrativeRuntimeResult {
  readonly execution: Runtime30MultiEngineResult;
  readonly extraction: Runtime30NarrativeExtractionResult;
  readonly memory: Runtime30NarrativeMemory;
  readonly segmentStartUtf16: number;
  readonly segmentEndUtf16: number;
  readonly segmentEventIds: readonly string[];
  /** Story-graph status, separate from engine execution and layer reconciliation. */
  readonly narrativeStatus: Runtime30NarrativeInterpretationStatus;
  readonly capabilityBoundary: string;
}

const DEFAULT_NARRATIVE_LAYERS: readonly Runtime30Layer[] = Object.freeze([
  "orthography",
  "morphology",
  "syntax",
  "semantics",
  "grammatical-relations",
  "semantic-relations",
  "pragmatics",
  "idioms",
  "cultural-pragmatics",
  "ambiguity",
]);

export const RUNTIME30_NARRATIVE_CAPABILITY_BOUNDARY =
  "This path integrates concurrent engine output into a source-grounded candidate graph. Clause candidates are not established story facts. Cross-sentence identity, motives, causal links, implicit meaning, perspective shifts and long-range coherence remain unresolved unless separately represented by supported evidence.";

function validatePreviousMemory(
  storyId: string,
  languageTag: string,
  previous: Runtime30NarrativeMemory | undefined,
): Runtime30NarrativeMemory | undefined {
  if (previous === undefined) return undefined;
  if (!previous || typeof previous.sourceText !== "string" ||
      !previous.state || previous.state.schema !== RUNTIME30_NARRATIVE_SCHEMA ||
      previous.state.storyId !== storyId ||
      previous.state.languageTag !== languageTag ||
      previous.sourceText.length !== previous.state.sourceLengthUtf16) {
    throw new TypeError("Narrative continuation requires a matching story, locale and exact source-prefix length.");
  }
  const state = buildRuntime30NarrativeState({
    storyId,
    languageTag,
    text: previous.sourceText,
    characters: previous.state.characters,
    events: previous.state.events,
    relations: previous.state.relations,
    states: previous.state.states,
  });
  return Object.freeze({ state, sourceText: previous.sourceText });
}

function interpretationStatus(state: NarrativeStoryState): Runtime30NarrativeInterpretationStatus {
  if (state.issues.length > 0) return "conflicted";
  if (state.events.some(item => item.status === "supported") ||
      state.relations.some(item => item.status === "supported") ||
      state.states.some(item => item.status === "supported")) {
    return "evidence-backed-partial";
  }
  if (state.events.some(item => item.status === "candidate")) return "candidate-only";
  return "insufficient-evidence";
}

/**
 * Runs the configured engines concurrently for one story segment, extracts
 * only source-quoted semantic-frame candidates, and appends them to a validated
 * story snapshot. Repeated segment calls retain earlier evidence with rebased
 * UTF-16 spans; no character or causal edge is invented between segments.
 */
export async function analyzeRuntime30NarrativeSegment(
  bundle: Runtime30EngineBundle,
  input: Runtime30NarrativeRuntimeInput,
  options: Runtime30MultiEngineOptions = {},
): Promise<Runtime30NarrativeRuntimeResult> {
  if (!input || typeof input.storyId !== "string" || input.storyId.length === 0 ||
      input.storyId.length > 160) {
    throw new TypeError("Narrative runtime requires a valid story ID.");
  }
  const previous = validatePreviousMemory(input.storyId, input.languageTag, input.previous);
  const segmentStartUtf16 = previous?.sourceText.length ?? 0;
  const inheritedContext = previous?.sourceText.slice(-RUNTIME30_MAX_CONTEXT_TEXT_UNITS);
  const contextBefore = input.contextBefore ?? inheritedContext;
  const request = createRuntime30EngineRequest({
    text: input.text,
    languageTag: input.languageTag,
    requestedLayers: input.requestedLayers ?? DEFAULT_NARRATIVE_LAYERS,
    ...(contextBefore === undefined ? {} : { contextBefore }),
    ...(input.contextAfter === undefined ? {} : { contextAfter: input.contextAfter }),
  });

  const execution = await analyzeWithRuntime30Engines(bundle, request, options);
  const extraction = extractRuntime30NarrativeCandidatesFromResult(
    input.text,
    input.languageTag,
    execution,
  );
  const candidateGraph = buildRuntime30NarrativeCandidateState(
    input.storyId,
    input.text,
    input.languageTag,
    extraction,
  );

  // Engine evidence IDs are local to a segment. Story event IDs must be global
  // across all appended segments, so use the exact source-prefix offset.
  const namespaceEvidence = (items: NarrativeStoryState["events"][number]["evidence"]) =>
    Object.freeze(items.map(item => Object.freeze({
      ...item,
      evidenceId: "segment-" + segmentStartUtf16 + ":" + item.evidenceId,
    })));
  const events = candidateGraph.events.map((event, index) => Object.freeze({
    ...event,
    id: "segment-" + segmentStartUtf16 + "-event-" + index,
    evidence: namespaceEvidence(event.evidence),
    ...(event.arguments === undefined ? {} : {
      arguments: Object.freeze(event.arguments.map(argument => Object.freeze({
        ...argument,
        evidence: namespaceEvidence(argument.evidence),
      }))),
    }),
  }));
  const segmentInput: NarrativeStoryInput = {
    storyId: input.storyId,
    languageTag: input.languageTag,
    text: input.text,
    characters: candidateGraph.characters,
    events: Object.freeze(events),
    relations: candidateGraph.relations,
    states: candidateGraph.states,
  };
  const segmentState = buildRuntime30NarrativeState(segmentInput);
  const state = previous === undefined
    ? segmentState
    : extendRuntime30NarrativeState(previous.state, previous.sourceText, segmentInput);
  const sourceText = (previous?.sourceText ?? "") + input.text;
  const memory = Object.freeze({ state, sourceText });
  const segmentEventIds = Object.freeze(events.map(item => item.id));

  return Object.freeze({
    execution,
    extraction,
    memory,
    segmentStartUtf16,
    segmentEndUtf16: sourceText.length,
    segmentEventIds,
    narrativeStatus: interpretationStatus(state),
    capabilityBoundary: RUNTIME30_NARRATIVE_CAPABILITY_BOUNDARY,
  });
}
