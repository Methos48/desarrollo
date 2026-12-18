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
  encryptRuntime30PrivateCheckpoint,
  decryptRuntime30PrivateCheckpoint,
  type Runtime30PrivateCheckpointEnvelope,
} from "./runtime30-private-checkpoint-crypto.js";
import {
  buildRuntime30NarrativeCandidateState,
  extractRuntime30NarrativeCandidatesFromResult,
  type Runtime30NarrativeExtractionResult,
} from "./runtime30-narrative-extraction.js";
import {
  answerRuntime30NarrativeQuestion,
  buildRuntime30NarrativeState,
  extendRuntime30NarrativeState,
  resolveRuntime30NarrativeCharacterIdentityStatus,
  RUNTIME30_NARRATIVE_SCHEMA,
  type NarrativeEvidenceSpan,
  type NarrativeQuestion,
  type NarrativeQuestionResult,
  type NarrativeStoryState,
  type NarrativeStoryInput,
} from "./runtime30-narrative-state.js";
import {
  resolveRuntime30NarrativeReferences,
  type Runtime30NarrativeReferenceResolution,
} from "./runtime30-narrative-reference-resolution.js";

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
  /** Derived provisional pronoun and repeated-name links; rebuilt from the graph on restore. */
  readonly references: Runtime30NarrativeReferenceResolution;
}

export interface Runtime30NarrativeRuntimeInput {
  readonly storyId: string;
  readonly languageTag: string;
  /** One non-empty segment. Segment boundaries are supplied by the caller. */
  readonly text: string;
  readonly previous?: Runtime30NarrativeMemory;
  /** Overrides the verbatim previous-source tail; derived graph context remains separate. */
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
  /** Explicit links from a previous story segment admitted after graph-ID and source-span validation. */
  readonly crossSegmentRelationsApplied: number;
  /** Explicit links between events extracted from the current segment. */
  readonly sameSegmentRelationsApplied: number;
  readonly crossSegmentRelationAbstentions: readonly string[];
  /** Candidate same-character edges projected only from unique cross-event anaphoric references. */
  readonly sameCharacterRelationsApplied: number;
  readonly references: Runtime30NarrativeReferenceResolution;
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
  "This path integrates concurrent engine output into a source-grounded candidate graph, registers exact proper-name participants and state-bearing pronouns as separate mention-only nodes. A mention is not a confirmed identity. The runtime retains specialist-supplied character-state assertions only as source-quoted candidates. A state attached to a pronoun mention may be surfaced as ambiguous for a proposed antecedent, but it is never transferred to that character or used to confirm identity. Explicit same-segment and prior-segment specialist relations are preserved as candidate edges only after graph-ID and exact-source-span validation. Candidate relations, mention nodes and provisional references are not confirmed facts; autonomous motives, implicit meanings, perspective shifts and long-range coherence remain unproven unless separately represented by supported evidence.";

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
  return Object.freeze({
    state,
    sourceText: previous.sourceText,
    references: resolveRuntime30NarrativeReferences(state)
  });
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


function uniqueNarrativeEvidence(
  groups: readonly (readonly NarrativeEvidenceSpan[])[],
): readonly NarrativeEvidenceSpan[] {
  const unique = new Map<string, NarrativeEvidenceSpan>();
  for (const group of groups) {
    for (const item of group) {
      const key = item.evidenceId + ":" + item.startUtf16 + ":" + item.endUtf16 + ":" + item.quote;
      if (!unique.has(key)) unique.set(key, item);
    }
  }
  return Object.freeze([...unique.values()].sort((left, right) =>
    left.startUtf16 - right.startUtf16 ||
    left.endUtf16 - right.endUtf16 ||
    left.evidenceId.localeCompare(right.evidenceId)
  ));
}

/**
 * Answer a question against a validated narrative-memory snapshot.
 *
 * Confirmed answers continue to come from the strict graph question-answerer.
 * When the graph contains only candidate assertions, this adapter exposes
 * relevant source-grounded hypotheses as ambiguous instead of silently
 * dropping them or upgrading them to facts. Pronoun links remain provisional.
 */
export function answerRuntime30NarrativeMemoryQuestion(
  memory: Runtime30NarrativeMemory,
  question: NarrativeQuestion,
): NarrativeQuestionResult {
  if (!memory?.state) {
    throw new TypeError("Narrative memory is required for story-level questions.");
  }
  const validated = validatePreviousMemory(
    memory.state.storyId,
    memory.state.languageTag,
    memory,
  );
  if (!validated) {
    throw new TypeError("Narrative memory could not be validated for questioning.");
  }

  const base = answerRuntime30NarrativeQuestion(validated.state, question);
  if (question.kind === "story-overview") return base;

  const state = validated.state;
  const event = state.events.find(item => item.id === question.eventId);
  if (!event) return base;

  const isPending = (status: string) =>
    status === "candidate" || status === "disputed" || status === "unknown";

  if (question.kind === "character-state") {
    const characterIds = question.characterId === undefined
      ? event.participants : [question.characterId];
    const eventById = new Map(state.events.map(item => [item.id, item] as const));
    // A pronoun- or repeated-name-bound state is not automatically a state
    // of its possible antecedent. Surface it as ambiguous when the exact,
    // source-grounded reference candidate links that mention to the queried
    // character; repeated names can still belong to different people.
    const indirectReferenceEvidenceByState = new Map<
      NarrativeStoryState["states"][number],
      readonly NarrativeEvidenceSpan[]
    >();
    for (const assertion of state.states) {
      if (characterIds.includes(assertion.characterId)) continue;
      const mentionCharacter = state.characters.find(item => item.id === assertion.characterId);
      if (!mentionCharacter ||
          resolveRuntime30NarrativeCharacterIdentityStatus(mentionCharacter) !== "mention-only") continue;
      const reference = validated.references.candidates.find(candidate =>
        (candidate.kind === "pronoun" || candidate.kind === "repeated-name") &&
        candidate.status !== "unresolved" &&
        candidate.expression.eventId === assertion.atEventId &&
        mentionCharacter.mentions.some(mention =>
          mention.startUtf16 === candidate.expression.startUtf16 &&
          mention.endUtf16 === candidate.expression.endUtf16 &&
          mention.quote === candidate.expression.text
        ) &&
        (characterIds.length === 0 ||
          candidate.candidateCharacterIds.some(id => characterIds.includes(id)))
      );
      if (reference) indirectReferenceEvidenceByState.set(assertion, reference.evidence);
    }
    const pendingCandidates = state.states.filter(assertion => {
      const indirectReference = indirectReferenceEvidenceByState.has(assertion);
      if (!characterIds.includes(assertion.characterId) && !indirectReference) return false;
      const assertionEvent = eventById.get(assertion.atEventId);
      return indirectReference || isPending(assertion.status) || assertionEvent?.status !== "supported";
    });

    // Build the supported temporal index once per query, not once per pending
    // assertion. Two traversals from the target answer every future/past test.
    let pendingStates: typeof pendingCandidates = [];
    let supportedBaselineEvidence: readonly NarrativeEvidenceSpan[] = [];
    if (pendingCandidates.length > 0) {
      const supportedEventIds = new Set(state.events
        .filter(item => item.status === "supported").map(item => item.id));
      const outgoing = new Map<string, Set<string>>();
      const incoming = new Map<string, Set<string>>();
      for (const relation of state.relations) {
        if (relation.status !== "supported" ||
            !supportedEventIds.has(relation.from) || !supportedEventIds.has(relation.to) ||
            (relation.kind !== "before" && relation.kind !== "after")) continue;
        const from = relation.kind === "before" ? relation.from : relation.to;
        const to = relation.kind === "before" ? relation.to : relation.from;
        const targets = outgoing.get(from) ?? new Set<string>();
        targets.add(to);
        outgoing.set(from, targets);
        const sources = incoming.get(to) ?? new Set<string>();
        sources.add(from);
        incoming.set(to, sources);
      }
      const collectReachable = (
        start: string,
        adjacency: ReadonlyMap<string, ReadonlySet<string>>,
      ): Set<string> => {
        const reached = new Set<string>();
        const visited = new Set<string>([start]);
        const queue = [start];
        for (let index = 0; index < queue.length; index++) {
          for (const next of adjacency.get(queue[index]!) ?? []) {
            if (visited.has(next)) continue;
            visited.add(next);
            reached.add(next);
            queue.push(next);
          }
        }
        return reached;
      };
      const targetBefore = collectReachable(event.id, outgoing);
      const targetAfter = collectReachable(event.id, incoming);
      const temporalConflictSubjects = new Set(state.issues
        .filter(issue => issue.code === "TEMPORAL_CYCLE" || issue.code === "TEMPORAL_INDEX_CONFLICT")
        .flatMap(issue => issue.subjectIds));
      const indexedEvents = state.events.filter(item => item.timeIndex !== undefined);
      const indicesAreUnique = new Set(indexedEvents.map(item => item.timeIndex)).size === indexedEvents.length;
      const isProvablyAfter = (pendingEventId: string): boolean => {
        if (event.id === pendingEventId) return false;
        const pendingEvent = eventById.get(pendingEventId);
        if (!pendingEvent ||
            temporalConflictSubjects.has(event.id) ||
            temporalConflictSubjects.has(pendingEventId)) return false;
        const targetBeforePending = targetBefore.has(pendingEventId);
        const pendingBeforeTarget = targetAfter.has(pendingEventId);
        if (targetBeforePending && pendingBeforeTarget) return false;
        if (targetBeforePending) {
          return event.timeIndex === undefined || pendingEvent.timeIndex === undefined ||
            pendingEvent.timeIndex > event.timeIndex;
        }
        if (pendingBeforeTarget) return false;
        return indicesAreUnique &&
          event.timeIndex !== undefined && pendingEvent.timeIndex !== undefined &&
          pendingEvent.timeIndex > event.timeIndex;
      };
      pendingStates = pendingCandidates.filter(assertion =>
        !isProvablyAfter(assertion.atEventId)
      );
      // An ambiguous answer must retain the supported state it is refusing
      // to call complete. Keep only source-supported assertions that are not
      // demonstrably later than the requested event.
      supportedBaselineEvidence = state.states
        .filter(assertion => characterIds.includes(assertion.characterId) &&
          assertion.status === "supported" &&
          eventById.get(assertion.atEventId)?.status === "supported" &&
          !isProvablyAfter(assertion.atEventId))
        .flatMap(assertion => assertion.evidence);
    }
    if (pendingStates.length > 0) {
      const pendingEventEvidence = pendingStates.flatMap(assertion =>
        eventById.get(assertion.atEventId)?.evidence ?? []
      );
      return Object.freeze({
        status: "ambiguous",
        answer: null,
        evidence: uniqueNarrativeEvidence([
          event.evidence,
          base.evidence,
          supportedBaselineEvidence,
          ...pendingStates.map(assertion => assertion.evidence),
          ...pendingStates.map(assertion =>
            indirectReferenceEvidenceByState.get(assertion) ?? []
          ),
          pendingEventEvidence,
        ]),
        explanation: "The requested character state has source-grounded candidate assertions, event-unconfirmed assertions, or unresolved pronoun/repeated-name-to-character links that are not demonstrably later than the requested event. A supported value is withheld rather than presenting a mention-bound hypothesis as a confirmed character fact."
      });
    }
  }

  if (base.status !== "unknown") return base;

  const relevantParticipantRoles = new Set([
    "agent", "actor", "patient", "undergoer", "experiencer", "stimulus",
    "recipient", "beneficiary", "speaker", "addressee", "theme",
    "protagonist", "antagonist", "co-agent", "co-patient", "causer"
  ]);
  const relevantArguments = (event.arguments ?? []).filter(argument =>
    relevantParticipantRoles.has(argument.role.normalize("NFKC").toLowerCase())
  );
  const withEvidence = (
    explanation: string,
    relations: NarrativeStoryState["relations"] = [],
    additional: readonly NarrativeEvidenceSpan[] = [],
  ): NarrativeQuestionResult => {
    const counterpartEvidence = relations.flatMap(relation => {
      const counterpartId = relation.from === event.id ? relation.to : relation.from;
      return state.events.find(item => item.id === counterpartId)?.evidence ?? [];
    });
    return Object.freeze({
      status: "ambiguous",
      answer: null,
      evidence: uniqueNarrativeEvidence([
        event.evidence,
        ...relevantArguments.map(argument => argument.evidence),
        additional,
        ...relations.map(relation => relation.evidence),
        counterpartEvidence,
      ]),
      explanation,
    });
  };

  if (question.kind === "what-happened" && event.status === "candidate") {
    return withEvidence(
      "A source-grounded event frame was extracted, but the event remains a candidate assertion. The text span is preserved; the runtime does not yet establish that this event is a confirmed story fact."
    );
  }

  if (question.kind === "who-participated") {
    const references = validated.references.candidates.filter(candidate =>
      candidate.expression.eventId === event.id &&
      (question.characterId === undefined ||
        candidate.candidateCharacterIds.includes(question.characterId))
    );
    if (references.length > 0) {
      const uniqueProvisional = references.every(candidate =>
        candidate.status === "candidate" &&
        candidate.candidateCharacterIdentityStatus === "unique-candidate"
      );
      return withEvidence(
        uniqueProvisional
          ? "A unique source-compatible cross-event reference points to a prior participant mention, but that mention is still mention-only and the event is not established as fact. The possible participant is reported as a provisional hypothesis, not a confirmed identity."
          : "One or more source-grounded participant references remain ambiguous. Candidate antecedents and their evidence are retained without selecting a character identity.",
        [],
        references.flatMap(candidate => candidate.evidence),
      );
    }
    if (relevantArguments.length > 0 && event.status === "candidate") {
      return withEvidence(
        "The specialist engine supplied participant-role arguments for this candidate event, but participant identity and the event's factual status are not confirmed."
      );
    }
  }

  if (question.kind === "why") {
    const hypotheses = state.relations.filter(relation =>
      isPending(relation.status) &&
      (
        ((relation.kind === "causes" || relation.kind === "motivates") && relation.to === event.id) ||
        (relation.kind === "causal-context" &&
          (relation.from === event.id || relation.to === event.id))
      )
    );
    if (hypotheses.length > 0) {
      return withEvidence(
        "Candidate or disputed causal evidence involves this event, but it has not been confirmed. A direction-neutral causal-clause link is not interpreted as proving which event caused the other.",
        hypotheses,
      );
    }
  }

  if (question.kind === "when") {
    const hypotheses = state.relations.filter(relation =>
      isPending(relation.status) &&
      ["before", "after", "temporal-context"].includes(relation.kind) &&
      (relation.from === event.id || relation.to === event.id)
    );
    if (hypotheses.length > 0) {
      return withEvidence(
        "Candidate or disputed temporal links involve this event, but they do not establish a factual chronology or exact time. The related events remain hypotheses.",
        hypotheses,
      );
    }
  }

  if (question.kind === "what-if-absent" || question.kind === "what-if-consequences") {
    const hypotheses = state.relations.filter(relation =>
      isPending(relation.status) &&
      relation.from === event.id &&
      ["causes", "enables", "prevents", "motivates", "causal-context"].includes(relation.kind)
    );
    if (hypotheses.length > 0) {
      return withEvidence(
        "Candidate, disputed or unknown causal relations touch this event. The memory graph preserves these hypotheses, but no counterfactual consequence is asserted until the relevant events and relations are independently supported.",
        hypotheses,
      );
    }
  }

  if (question.kind === "character-trajectory" && question.characterId !== undefined) {
    const hypotheses = state.states.filter(item =>
      item.characterId === question.characterId &&
      (question.attribute === undefined ||
        item.attribute.normalize("NFKC").toLocaleLowerCase(state.languageTag) ===
          question.attribute.normalize("NFKC").toLocaleLowerCase(state.languageTag)) &&
      (item.atEventId === event.id ||
        state.events.find(candidate => candidate.id === item.atEventId)?.status !== "supported")
    );
    if (hypotheses.some(item => isPending(item.status) ||
        state.events.find(candidate => candidate.id === item.atEventId)?.status !== "supported")) {
      const related = hypotheses.flatMap(item =>
        state.events.find(candidate => candidate.id === item.atEventId)?.evidence ?? []
      );
      return Object.freeze({
        status: "ambiguous",
        answer: null,
        evidence: uniqueNarrativeEvidence([
          event.evidence,
          ...hypotheses.map(item => item.evidence),
          related,
        ]),
        explanation: "The requested character trajectory contains candidate or event-unconfirmed state assertions. They are retained as hypotheses and are not reported as established changes."
      });
    }
  }

  if (question.kind === "character-state" && question.characterId !== undefined) {
    const hypotheses = state.states.filter(item =>
      item.characterId === question.characterId &&
      item.atEventId === event.id &&
      isPending(item.status)
    );
    if (hypotheses.length > 0) {
      return withEvidence(
        "A character-state change is recorded for this event only as a candidate or disputed assertion; the runtime preserves its evidence without treating the state as established.",
        [],
        hypotheses.flatMap(item => item.evidence),
      );
    }
  }

  return base;
}

const MAX_NARRATIVE_CONTEXT_SUMMARY_UNITS = 8_192;
const MAX_NARRATIVE_CONTEXT_EVENTS = 48;
const MAX_NARRATIVE_CONTEXT_CHARACTERS = 32;
const MAX_NARRATIVE_CONTEXT_RELATIONS = 32;
const MAX_NARRATIVE_CONTEXT_STATES = 32;
const MAX_NARRATIVE_CONTEXT_REFERENCES = 24;

function compactContextField(value: string, maxUnits = 120): string {
  const compact = value.replace(/[\r\n\t]+/gu, " ").replace(/\s+/gu, " ").trim();
  if (compact.length <= maxUnits) return compact;
  let end = maxUnits;
  if (end > 0 && end < compact.length) {
    const last = compact.charCodeAt(end - 1);
    const next = compact.charCodeAt(end);
    if (last >= 0xD800 && last <= 0xDBFF && next >= 0xDC00 && next <= 0xDFFF) end--;
  }
  return compact.slice(0, end) + "…";
}

/** Slice a recent UTF-16 tail without beginning on a low surrogate. */
function recentContextTail(value: string, maxUnits: number): string {
  if (maxUnits <= 0 || value.length === 0) return "";
  let start = Math.max(0, value.length - maxUnits);
  if (start > 0 && start < value.length) {
    const current = value.charCodeAt(start);
    const previous = value.charCodeAt(start - 1);
    if (current >= 0xDC00 && current <= 0xDFFF &&
        previous >= 0xD800 && previous <= 0xDBFF) start++;
  }
  return value.slice(start);
}

/**
 * Compile only existing graph assertions into a compact engine context.
 * The labels preserve candidate/disputed/unknown status; this index is context,
 * never source evidence and never a replacement for the original manuscript.
 */
function buildRuntime30NarrativeContextSummary(
  memory: Runtime30NarrativeMemory,
  maxUnits: number,
): string {
  if (maxUnits < 160) return "";
  const state = memory.state;
  const records: string[] = [];
  let used = 0;
  const atom = (value: string, max = 120): string =>
    JSON.stringify(compactContextField(value, max));
  const append = (fields: readonly string[]): boolean => {
    const record = fields.join("|");
    const added = record.length + 1;
    if (used + added > maxUnits) return false;
    records.push(record);
    used += added;
    return true;
  };
  const eventById = new Map(state.events.map(event => [event.id, event] as const));
  const characterById = new Map(state.characters.map(character => [character.id, character] as const));

  append([
    "@R30NCTX1",
    "lang=" + atom(state.languageTag, 32),
    "derived=1",
    "source=graph",
    "status=preserve",
  ]);

  // Scale event/timeline rows to the actual summary budget. Repeating dozens
  // of event rows before relation rows can evict a distant cause or motive
  // that explains the latest event in a long manuscript.
  const contextEventLimit = Math.min(
    MAX_NARRATIVE_CONTEXT_EVENTS,
    Math.max(1, Math.floor(maxUnits / 1_024)),
  );
  const recentEvents = state.events.slice(-contextEventLimit);
  const recentStates = state.states.slice(-MAX_NARRATIVE_CONTEXT_STATES);
  const recentReferences = memory.references.candidates.slice(-MAX_NARRATIVE_CONTEXT_REFERENCES);
  const priorityCharacterIds: string[] = [];
  const priorityCharacterSet = new Set<string>();
  const prioritizeCharacters = (ids: readonly string[]): void => {
    for (const id of ids) {
      if (characterById.has(id) && !priorityCharacterSet.has(id)) {
        priorityCharacterSet.add(id);
        priorityCharacterIds.push(id);
      }
    }
  };
  // Preserve identities referenced by the latest story graph before adding
  // recently mentioned characters as fallback context.
  for (const event of [...recentEvents].reverse()) prioritizeCharacters(event.participants);
  for (const assertion of [...recentStates].reverse()) prioritizeCharacters([assertion.characterId]);
  for (const candidate of [...recentReferences].reverse()) {
    prioritizeCharacters([
      ...candidate.candidateCharacterIds,
      ...candidate.antecedents.flatMap(item => item.characterIds),
    ]);
  }
  // Keep recurrent characters from earlier chapters in the compact context.
  // This is salience only: the serialized identity status remains authoritative,
  // so repeated mention-only nodes are never promoted to confirmed identities.
  const recurrentCharacterIds = state.characters
    .filter(character => character.mentions.length > 1)
    .map(character => ({
      character,
      confirmed: resolveRuntime30NarrativeCharacterIdentityStatus(character) === "confirmed",
      lastMentionStart: character.mentions.reduce(
        (latest, mention) => Math.max(latest, mention.startUtf16),
        -1,
      ),
    }))
    .sort((left, right) =>
      Number(right.confirmed) - Number(left.confirmed) ||
      right.character.mentions.length - left.character.mentions.length ||
      right.lastMentionStart - left.lastMentionStart ||
      left.character.id.localeCompare(right.character.id)
    )
    .map(item => item.character.id);
  prioritizeCharacters(recurrentCharacterIds);
  prioritizeCharacters(state.characters.slice(-MAX_NARRATIVE_CONTEXT_CHARACTERS).reverse().map(item => item.id));
  const selectedCharacters = priorityCharacterIds
    .slice(0, MAX_NARRATIVE_CONTEXT_CHARACTERS)
    .map(id => characterById.get(id))
    .filter((item): item is NarrativeStoryState["characters"][number] => item !== undefined);
  for (const character of selectedCharacters) {
    if (!append([
      "C",
      resolveRuntime30NarrativeCharacterIdentityStatus(character),
      atom(character.id, 72),
      "aliases=" + JSON.stringify(character.aliases.slice(0, 3).map(alias => compactContextField(alias, 48))),
      "mentions=" + String(character.mentions.length),
    ])) break;
  }

  for (const event of recentEvents) {
    const roles = (event.arguments ?? []).slice(0, 4).map(argument => [
      compactContextField(argument.role, 24),
      compactContextField(argument.text, 64),
    ]);
    const anchors = event.evidence.slice(0, 2).map(item => [
      compactContextField(item.quote, 48),
      compactContextField(item.evidenceId, 64),
    ]);
    const participants = event.participants.slice(0, 8).map(id => {
      const character = characterById.get(id);
      return [
        id,
        character ? resolveRuntime30NarrativeCharacterIdentityStatus(character) : "unlinked",
        character?.aliases[0] ?? "",
      ];
    });
    if (!append([
      "E",
      event.status,
      atom(event.id, 72),
      atom(event.predicate, 112),
      "who=" + JSON.stringify(participants),
      "args=" + JSON.stringify(roles),
      "src=" + JSON.stringify(anchors),
    ])) break;
  }

  // Announce chronology early, but defer its per-event rows until after
  // causal/motivational links, character states and reference candidates.
  // Those links carry more explanatory value than a second copy of recent E rows.
  const deferredTimelineRecords: string[][] = [];
  const chronologyAccredited = state.events.length > 0 &&
    state.chronologicalEventIds.length === state.events.length;
  if (chronologyAccredited) {
    const displayedTimeline = state.chronologicalEventIds.slice(-contextEventLimit);
    const omitted = state.chronologicalEventIds.length - displayedTimeline.length;
    append(["TL", "complete", "omitted=" + String(omitted)]);
    for (const id of displayedTimeline) {
      const event = eventById.get(id);
      if (!event) continue;
      const anchor = event.evidence[0];
      deferredTimelineRecords.push([
        "T",
        atom(id, 72),
        atom(event.predicate, 112),
        "src=" + JSON.stringify(anchor
          ? [compactContextField(anchor.quote, 64), compactContextField(anchor.evidenceId, 72)]
          : []),
      ]);
    }
  } else {
    append(["TL", "unaccredited", "no-complete-supported-total-order"]);
  }

  // Select relations by narrative relevance before recency. A distant goal or
  // cause that points into a recent event is more useful than an unrelated
  // relation merely appended later in a long manuscript.
  const directedContextKinds = new Set([
    "causes", "enables", "prevents", "motivates", "before", "after",
  ]);
  const incomingContextRelations = new Map<string, {index:number; sourceId:string}[]>();
  const recentEventIds = new Set(recentEvents.map(item => item.id));
  const contextRelationSeeds = [
    ...recentEvents.slice().reverse().map(item => item.id),
    ...recentStates.slice().reverse().map(item => item.atEventId),
  ];
  for (let index = 0; index < state.relations.length; index++) {
    const relation = state.relations[index]!;
    if (!directedContextKinds.has(relation.kind)) continue;
    const sourceId = relation.kind === "after" ? relation.to : relation.from;
    const targetId = relation.kind === "after" ? relation.from : relation.to;
    const incoming = incomingContextRelations.get(targetId) ?? [];
    incoming.push({index, sourceId});
    incomingContextRelations.set(targetId, incoming);
  }
  const selectedRelationIndexes = new Set<number>();
  const visitedContextEvents = new Set<string>();
  const pendingContextEvents = [...new Set(contextRelationSeeds)];
  for (let cursor = 0;
       cursor < pendingContextEvents.length &&
       selectedRelationIndexes.size < MAX_NARRATIVE_CONTEXT_RELATIONS;
       cursor++) {
    const eventId = pendingContextEvents[cursor]!;
    if (visitedContextEvents.has(eventId)) continue;
    visitedContextEvents.add(eventId);
    const incoming = incomingContextRelations.get(eventId) ?? [];
    // For competing links, prefer the most recently asserted relation while
    // preserving every status; candidate/disputed edges remain hypotheses.
    for (const edge of incoming.slice().reverse()) {
      if (selectedRelationIndexes.size >= MAX_NARRATIVE_CONTEXT_RELATIONS) break;
      if (selectedRelationIndexes.has(edge.index)) continue;
      selectedRelationIndexes.add(edge.index);
      if (!visitedContextEvents.has(edge.sourceId)) pendingContextEvents.push(edge.sourceId);
    }
  }
  // Keep direction-neutral contextual relations and contradictions touching
  // recent events, then fill remaining capacity with the newest other links.
  for (let index = state.relations.length - 1;
       index >= 0 && selectedRelationIndexes.size < MAX_NARRATIVE_CONTEXT_RELATIONS;
       index--) {
    const relation = state.relations[index]!;
    if (recentEventIds.has(relation.from) || recentEventIds.has(relation.to)) {
      selectedRelationIndexes.add(index);
    }
  }
  for (let index = state.relations.length - 1;
       index >= 0 && selectedRelationIndexes.size < MAX_NARRATIVE_CONTEXT_RELATIONS;
       index--) {
    selectedRelationIndexes.add(index);
  }
  const selectedRelations = [...selectedRelationIndexes]
    .sort((left, right) => left - right)
    .map(index => state.relations[index]!);

  const temporalConstraints = selectedRelations.filter(item =>
    item.kind === "before" || item.kind === "after" || item.kind === "temporal-context"
  );
  for (const relation of temporalConstraints) {
    const from = eventById.get(relation.from);
    const to = eventById.get(relation.to);
    const anchors = relation.evidence.slice(0, 2).map(item => [
      compactContextField(item.quote, 48),
      compactContextField(item.evidenceId, 56),
    ]);
    if (!append([
      "TC",
      relation.status,
      relation.kind,
      atom(from?.predicate ?? relation.from, 72),
      atom(to?.predicate ?? relation.to, 72),
      "id=" + atom(relation.id, 56),
      "src=" + JSON.stringify(anchors),
    ])) break;
  }

  const temporalIssues = state.issues.filter(issue =>
    issue.code === "TEMPORAL_CYCLE" || issue.code === "TEMPORAL_INDEX_CONFLICT" ||
    issue.code === "EXPLICIT_NARRATIVE_CONTRADICTION"
  ).slice(-8);
  for (const issue of temporalIssues) {
    const subjects = issue.subjectIds.map(id => [
      compactContextField(eventById.get(id)?.predicate ?? id, 64),
      compactContextField(id, 48),
    ]);
    if (!append([
      "W",
      issue.severity,
      issue.code,
      "subjects=" + JSON.stringify(subjects),
      "detail=" + atom(issue.explanation, 180),
    ])) break;
  }

  const recentRelations = selectedRelations;
  for (const relation of recentRelations) {
    const from = eventById.get(relation.from);
    const to = eventById.get(relation.to);
    const anchors = relation.evidence.slice(0, 1).map(item => [
      compactContextField(item.quote, 48),
      compactContextField(item.evidenceId, 56),
    ]);
    if (!append([
      "R",
      relation.status,
      relation.kind,
      atom(from?.predicate ?? relation.from, 72),
      atom(to?.predicate ?? relation.to, 72),
      "id=" + atom(relation.id, 56),
      "src=" + JSON.stringify(anchors),
    ])) break;
  }

  for (const assertion of recentStates) {
    const character = characterById.get(assertion.characterId);
    const identity = character
      ? resolveRuntime30NarrativeCharacterIdentityStatus(character)
      : "unlinked";
    const stateEvent = eventById.get(assertion.atEventId);
    const stateAnchors = assertion.evidence.slice(0, 2).map(item => [
      compactContextField(item.quote, 48),
      compactContextField(item.evidenceId, 56),
    ]);
    const eventAnchors = stateEvent?.evidence.slice(0, 1).map(item => [
      compactContextField(item.quote, 48),
      compactContextField(item.evidenceId, 56),
    ]) ?? [];
    if (!append([
      "S",
      assertion.status,
      identity,
      atom(assertion.characterId, 64),
      atom(assertion.attribute, 32),
      atom(assertion.value, 96),
      atom(stateEvent?.predicate ?? assertion.atEventId, 72),
      "eventStatus=" + (stateEvent?.status ?? "missing"),
      "src=" + JSON.stringify({assertion:stateAnchors,event:eventAnchors}),
    ])) break;
  }

  for (const candidate of recentReferences) {
    const antecedents = candidate.antecedents.slice(0, 3).map(item => [
      compactContextField(item.mention.text, 48),
      item.scope,
      item.characterIdentityStatus,
      item.characterEvidenceStatus,
      item.characterIds.slice(0, 3).map(id => compactContextField(id, 48)),
    ]);
    if (!append([
      "H",
      candidate.status,
      candidate.kind,
      candidate.direction,
      atom(candidate.expression.text, 56),
      "ante=" + JSON.stringify(antecedents),
      "identity=" + candidate.candidateCharacterEvidenceStatus,
      "candidateIdentity=" + candidate.candidateCharacterIdentityStatus,
      "candidateIds=" + JSON.stringify(candidate.candidateCharacterIds.slice(0, 3)
        .map(id => compactContextField(id, 48))),
    ])) break;
  }

  // Chronology rows are useful for long-story navigation but redundant with
  // recent event rows when input order is already chronological. Keep them
  // only after higher-value explanation and character-continuity records.
  for (const timelineRecord of deferredTimelineRecords) {
    if (!append(timelineRecord)) break;
  }

  return records.length <= 1 ? "" : records.join("\n");
}

interface Runtime30NarrativeEngineContext {
  readonly contextBefore?: string;
  readonly narrativeContext?: string;
}

/**
 * Keep source context and graph-derived context in separate request fields.
 * Neural and statistical engines therefore see only manuscript text, while the
 * specialist can consume the explicit status-labelled story graph. Reserve
 * room for both contexts and the current segment in its UTF-16 context window.
 */
function buildRuntime30NarrativeEngineContext(
  previous: Runtime30NarrativeMemory | undefined,
  sourceContext: string | undefined,
  currentTextLength: number,
  contextAfterLength: number,
): Runtime30NarrativeEngineContext {
  const availableBeforeUnits = Math.max(
    0,
    RUNTIME30_MAX_CONTEXT_TEXT_UNITS - currentTextLength - contextAfterLength,
  );
  if (availableBeforeUnits === 0) return Object.freeze({});

  const summaryBudget = Math.min(
    MAX_NARRATIVE_CONTEXT_SUMMARY_UNITS,
    Math.floor(availableBeforeUnits / 4),
  );
  const summary = previous === undefined
    ? ""
    : buildRuntime30NarrativeContextSummary(previous, summaryBudget);
  const specialistSeparatorsLength = summary.length > 0 ? 4 : 0;
  const sourceBudget = Math.max(
    0,
    availableBeforeUnits - summary.length - specialistSeparatorsLength,
  );
  const sourceTail = recentContextTail(sourceContext ?? "", sourceBudget);
  return Object.freeze({
    ...(sourceTail.length === 0 ? {} : { contextBefore: sourceTail }),
    ...(summary.length === 0 ? {} : { narrativeContext: summary }),
  });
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
  const inheritedContext = previous?.sourceText;
  const engineContext = buildRuntime30NarrativeEngineContext(
    previous,
    input.contextBefore ?? inheritedContext,
    input.text.length,
    input.contextAfter?.length ?? 0,
  );
  const request = createRuntime30EngineRequest({
    text: input.text,
    languageTag: input.languageTag,
    requestedLayers: input.requestedLayers ?? DEFAULT_NARRATIVE_LAYERS,
    ...(engineContext.contextBefore === undefined ? {} : { contextBefore: engineContext.contextBefore }),
    ...(engineContext.narrativeContext === undefined ? {} : { narrativeContext: engineContext.narrativeContext }),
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
  const globalEventIdByCandidateId = new Map(candidateGraph.events.map((event,index)=>[
    event.id,events[index]!.id
  ] as const));
  // Relationships are extracted against segment-local candidate IDs. Remap
  // both endpoints and evidence IDs with the same story offset as their events.
  const relations = Object.freeze(candidateGraph.relations.map((relation,index)=>{
    const from=globalEventIdByCandidateId.get(relation.from);
    const to=globalEventIdByCandidateId.get(relation.to);
    if (!from || !to) {
      throw new TypeError("Narrative relation references an event outside the extracted segment.");
    }
    return Object.freeze({
      ...relation,
      id:"segment-"+segmentStartUtf16+"-relation-"+index,
      from,
      to,
      evidence:namespaceEvidence(relation.evidence)
    });
  }));
  // Entity-mention IDs and evidence IDs are namespaced by the global story
  // offset so later segments cannot accidentally merge local span 0..N with
  // an unrelated mention at the same local offsets in an earlier segment.
  const characters = Object.freeze(candidateGraph.characters.map(character => Object.freeze({
    ...character,
    id: "segment-" + segmentStartUtf16 + "-" + character.id,
    mentions: namespaceEvidence(character.mentions)
  })));
  // Candidate character states must follow the same event/identity namespace
  // and UTF-16 rebasing rules as their source-grounded event and mention nodes.
  const states = Object.freeze(candidateGraph.states.map(assertion => {
    const characterId = "segment-" + segmentStartUtf16 + "-" + assertion.characterId;
    const atEventId = globalEventIdByCandidateId.get(assertion.atEventId);
    if (!candidateGraph.characters.some(item => item.id === assertion.characterId) || !atEventId) {
      throw new TypeError("Narrative state candidate references a character or event outside its extracted segment.");
    }
    return Object.freeze({
      ...assertion,
      characterId,
      atEventId,
      evidence: namespaceEvidence(assertion.evidence),
    });
  }));
  const segmentInput: NarrativeStoryInput = {
    storyId: input.storyId,
    languageTag: input.languageTag,
    text: input.text,
    characters,
    events: Object.freeze(events),
    relations,
    states,
  };
  const segmentState = buildRuntime30NarrativeState(segmentInput);
  const appendedState = previous === undefined
    ? segmentState
    : extendRuntime30NarrativeState(previous.state, previous.sourceText, segmentInput);
  const sourceText = (previous?.sourceText ?? "") + input.text;

  // Specialist-declared narrative links may connect an earlier story event
  // or another event in the current segment. Resolve local candidate IDs only
  // through this segment's extraction map, and prior IDs only through validated
  // memory. Both endpoints and the relation anchor must retain exact source
  // spans. Every link remains a candidate; relation syntax never proves truth.
  const crossSegmentRelationAbstentions:string[]=[];
  const crossSegmentRelations:NarrativeStoryState["relations"][number][]=[];
  let crossSegmentRelationsApplied=0;
  let sameSegmentRelationsApplied=0;
  const crossSegmentProposals=extraction.crossSegmentRelations??[];
  for (let index=0;index<crossSegmentProposals.length;index++) {
    const proposal=crossSegmentProposals[index]!;
    const localSourceId=globalEventIdByCandidateId.get(proposal.fromEventId);
    const localSourceEvent=localSourceId
      ? appendedState.events.find(event=>event.id===localSourceId)
      : undefined;
    const priorSourceEvent=previous?.state.events.find(event=>event.id===proposal.fromEventId);
    const sourceEvent=priorSourceEvent ?? localSourceEvent;
    if (!sourceEvent && previous===undefined) {
      crossSegmentRelationAbstentions.push("cross-segment-requires-previous-memory:"+proposal.id);
      continue;
    }
    if (!sourceEvent || sourceEvent.status==="disputed" || sourceEvent.status==="unknown") {
      crossSegmentRelationAbstentions.push("cross-segment-source-event-not-found-or-unresolved:"+proposal.id);
      continue;
    }
    const targetId=globalEventIdByCandidateId.get(proposal.toEventCandidateId);
    const targetEvent=targetId ? appendedState.events.find(event=>event.id===targetId) : undefined;
    if (!targetEvent || targetEvent.id===sourceEvent.id) {
      crossSegmentRelationAbstentions.push("cross-segment-target-event-not-found-or-not-distinct:"+proposal.id);
      continue;
    }
    const evidenceStart=segmentStartUtf16+proposal.evidenceStartUtf16;
    const evidenceEnd=segmentStartUtf16+proposal.evidenceEndUtf16;
    if (evidenceStart<segmentStartUtf16 || evidenceEnd>sourceText.length ||
        evidenceEnd<=evidenceStart ||
        sourceText.slice(evidenceStart,evidenceEnd)!==proposal.evidenceQuote) {
      crossSegmentRelationAbstentions.push("cross-segment-relation-evidence-offset-invalid:"+proposal.id);
      continue;
    }
    const relationEvidence=uniqueNarrativeEvidence([
      sourceEvent.evidence,
      targetEvent.evidence,
      [Object.freeze({
        startUtf16:evidenceStart,
        endUtf16:evidenceEnd,
        quote:proposal.evidenceQuote,
        evidenceId:"segment-"+segmentStartUtf16+":"+proposal.evidenceId,
        engine:"linguistic-specialist",
        provenance:Object.freeze([
          ...proposal.provenance,
          "cross-segment-source-event:"+sourceEvent.id,
          "cross-segment-target-event:"+targetEvent.id,
          "narrative-link-source-scope:"+(priorSourceEvent ? "prior-segment" : "current-segment")
        ])
      })]
    ]);
    crossSegmentRelations.push(Object.freeze({
      id:"segment-"+segmentStartUtf16+"-cross-relation-"+index,
      from:sourceEvent.id,
      to:targetEvent.id,
      kind:proposal.kind,
      status:"candidate",
      evidence:relationEvidence
    }));
    if (priorSourceEvent) crossSegmentRelationsApplied++;
    else sameSegmentRelationsApplied++;
  }
  const stateWithExplicitCrossSegmentRelations=crossSegmentRelations.length===0
    ? appendedState
    : buildRuntime30NarrativeState({
        storyId:appendedState.storyId,
        languageTag:appendedState.languageTag,
        text:sourceText,
        characters:appendedState.characters,
        events:appendedState.events,
        relations:[...appendedState.relations,...crossSegmentRelations],
        states:appendedState.states
      });
  const preliminaryReferences=resolveRuntime30NarrativeReferences(stateWithExplicitCrossSegmentRelations);

  // Project only a unique, morphology-compatible, source-grounded cross-event
  // anaphoric reference into a candidate event edge. The edge never merges
  // mention nodes or promotes a possible coreference to a confirmed identity.
  const sameCharacterRelations:NarrativeStoryState["relations"][number][]=[];
  if (previous) {
    const currentEventIds=new Set(events.map(event=>event.id));
    for (const candidate of preliminaryReferences.candidates) {
      if ((candidate.kind!=="pronoun" && candidate.kind!=="repeated-name") ||
          candidate.status!=="candidate" ||
          candidate.direction!=="anaphoric" ||
          candidate.candidateCharacterIdentityStatus!=="unique-candidate" ||
          candidate.candidateCharacterIds.length!==1 || candidate.antecedents.length!==1) continue;
      const antecedent=candidate.antecedents[0]!;
      const isPronounWithMorphologicalSupport = candidate.kind!=="pronoun" ||
        antecedent.sharedFeatures.length>0;
      const isExactRepeatedProperName = candidate.kind!=="repeated-name" ||
        (candidate.expression.upos==="PROPN" && antecedent.mention.upos==="PROPN");
      if (antecedent.scope!=="cross-event" ||
          antecedent.characterIdentityStatus!=="unique" ||
          !isPronounWithMorphologicalSupport ||
          !isExactRepeatedProperName ||
          antecedent.characterEvidenceStatus==="unlinked" ||
          antecedent.characterEvidenceStatus==="mixed") continue;
      const sourceEventId=antecedent.mention.eventId;
      const targetEventId=candidate.expression.eventId;
      const sourceEvent=previous.state.events.find(event=>event.id===sourceEventId);
      const targetEvent=stateWithExplicitCrossSegmentRelations.events.find(event=>event.id===targetEventId);
      if (!sourceEvent || sourceEvent.status==="disputed" || sourceEvent.status==="unknown" ||
          !currentEventIds.has(targetEventId) || !targetEvent || sourceEvent.id===targetEvent.id) continue;
      const alreadyLinked=stateWithExplicitCrossSegmentRelations.relations.some(relation=>
        relation.kind==="same-character" && relation.from===sourceEvent.id && relation.to===targetEvent.id
      );
      if (alreadyLinked) continue;
      const candidateEvidence=candidate.evidence.map(item=>Object.freeze({
        ...item,
        provenance:Object.freeze([
          ...item.provenance,
          "cross-segment-reference-candidate:"+candidate.id,
          "cross-segment-reference-kind:"+candidate.kind,
          ...(candidate.kind==="repeated-name" ? ["same-name-coincidence-not-identity"] : []),
          "cross-segment-character-candidate:"+candidate.candidateCharacterIds[0]
        ])
      }));
      const relationEvidence=uniqueNarrativeEvidence([
        sourceEvent.evidence,
        targetEvent.evidence,
        candidateEvidence
      ]);
      sameCharacterRelations.push(Object.freeze({
        id:"segment-"+segmentStartUtf16+"-reference-link-"+sameCharacterRelations.length,
        from:sourceEvent.id,
        to:targetEvent.id,
        kind:"same-character",
        status:"candidate",
        evidence:relationEvidence
      }));
    }
  }
  const state=sameCharacterRelations.length===0
    ? stateWithExplicitCrossSegmentRelations
    : buildRuntime30NarrativeState({
        storyId:stateWithExplicitCrossSegmentRelations.storyId,
        languageTag:stateWithExplicitCrossSegmentRelations.languageTag,
        text:sourceText,
        characters:stateWithExplicitCrossSegmentRelations.characters,
        events:stateWithExplicitCrossSegmentRelations.events,
        relations:[...stateWithExplicitCrossSegmentRelations.relations,...sameCharacterRelations],
        states:stateWithExplicitCrossSegmentRelations.states
      });
  const references = resolveRuntime30NarrativeReferences(state);
  const memory = Object.freeze({ state, sourceText, references });
  const segmentEventIds = Object.freeze(events.map(item => item.id));

  return Object.freeze({
    execution,
    extraction,
    memory,
    segmentStartUtf16,
    segmentEndUtf16: sourceText.length,
    segmentEventIds,
    crossSegmentRelationsApplied,
    sameSegmentRelationsApplied,
    crossSegmentRelationAbstentions:Object.freeze(crossSegmentRelationAbstentions),
    sameCharacterRelationsApplied:sameCharacterRelations.length,
    references,
    narrativeStatus: interpretationStatus(state),
    capabilityBoundary: RUNTIME30_NARRATIVE_CAPABILITY_BOUNDARY,
  });
}


export const RUNTIME30_NARRATIVE_MEMORY_SNAPSHOT_SCHEMA = "runtime30-narrative-memory-aes-snapshot-v1";

interface Runtime30NarrativeMemorySnapshotPayload {
  readonly schema: typeof RUNTIME30_NARRATIVE_MEMORY_SNAPSHOT_SCHEMA;
  readonly storyId: string;
  readonly languageTag: string;
  readonly sourceText: string;
  readonly graph: {
    readonly characters: NarrativeStoryState["characters"];
    readonly events: NarrativeStoryState["events"];
    readonly relations: NarrativeStoryState["relations"];
    readonly states: NarrativeStoryState["states"];
  };
}

/**
 * Encrypts a complete, revalidated narrative memory snapshot using the
 * project's AES-256-GCM envelope. The caller must persist the returned
 * envelope in its chosen durable store and retain the key separately.
 */
export function encryptRuntime30NarrativeMemory(
  memory: Runtime30NarrativeMemory,
  key: Uint8Array,
  artifactId: string,
): Runtime30PrivateCheckpointEnvelope {
  if (!memory?.state) throw new TypeError("Narrative memory is required for encrypted snapshot creation.");
  const validated = validatePreviousMemory(memory.state.storyId, memory.state.languageTag, memory);
  if (!validated) throw new TypeError("Narrative memory snapshot could not be validated.");
  const payload: Runtime30NarrativeMemorySnapshotPayload = {
    schema: RUNTIME30_NARRATIVE_MEMORY_SNAPSHOT_SCHEMA,
    storyId: validated.state.storyId,
    languageTag: validated.state.languageTag,
    sourceText: validated.sourceText,
    graph: {
      characters: validated.state.characters,
      events: validated.state.events,
      relations: validated.state.relations,
      states: validated.state.states,
    },
  };
  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  return encryptRuntime30PrivateCheckpoint(plaintext, key, artifactId);
}

/**
 * Authenticates, decrypts and rebuilds a narrative memory snapshot. The
 * serialized graph is treated as untrusted input and all source spans,
 * IDs, relations and statuses are revalidated before it is returned.
 */
export function restoreRuntime30NarrativeMemory(
  envelope: Runtime30PrivateCheckpointEnvelope,
  key: Uint8Array,
  expectedArtifactId: string,
): Runtime30NarrativeMemory {
  const plaintext = decryptRuntime30PrivateCheckpoint(envelope, key, expectedArtifactId);
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(plaintext));
  } catch {
    throw new TypeError("Narrative memory snapshot is not valid UTF-8 JSON.");
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new TypeError("Narrative memory snapshot payload must be an object.");
  }
  const payload = parsed as Record<string, unknown>;
  const graph = payload.graph;
  if (payload.schema !== RUNTIME30_NARRATIVE_MEMORY_SNAPSHOT_SCHEMA ||
      typeof payload.storyId !== "string" || typeof payload.languageTag !== "string" ||
      typeof payload.sourceText !== "string" ||
      graph === null || typeof graph !== "object" || Array.isArray(graph)) {
    throw new TypeError("Narrative memory snapshot metadata or schema is invalid.");
  }
  const collections = graph as Record<string, unknown>;
  if (!Array.isArray(collections.characters) || !Array.isArray(collections.events) ||
      !Array.isArray(collections.relations) || !Array.isArray(collections.states)) {
    throw new TypeError("Narrative memory snapshot graph collections are incomplete.");
  }
  const state = buildRuntime30NarrativeState({
    storyId: payload.storyId,
    languageTag: payload.languageTag,
    text: payload.sourceText,
    characters: collections.characters as NarrativeStoryInput["characters"],
    events: collections.events as NarrativeStoryInput["events"],
    relations: collections.relations as NarrativeStoryInput["relations"],
    states: collections.states as NonNullable<NarrativeStoryInput["states"]>,
  });
  return Object.freeze({
    state,
    sourceText: payload.sourceText,
    references: resolveRuntime30NarrativeReferences(state)
  });
}
