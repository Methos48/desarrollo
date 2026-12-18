/**
 * RUNTIME-30 — evidence-grounded narrative state.
 *
 * This module integrates already-extracted narrative assertions into one
 * persistent-in-memory story graph. It does not pretend to extract meaning
 * from raw text: every event, identity, state and relation must carry a
 * source span. Unsupported questions remain unknown.
 */
export const RUNTIME30_NARRATIVE_SCHEMA = "runtime30-evidence-narrative-v1";
export const RUNTIME30_NARRATIVE_MAX_EVENTS = 20_000;
export const RUNTIME30_NARRATIVE_MAX_CHARACTERS = 10_000;
export const RUNTIME30_NARRATIVE_MAX_RELATIONS = 40_000;
export const RUNTIME30_NARRATIVE_MAX_STATES = 40_000;

export type NarrativeRelationKind =
  | "before" | "after" | "temporal-context" | "causal-context"
  | "causes" | "enables" | "prevents"
  | "motivates" | "reveals" | "contradicts" | "same-character";
export type NarrativeAssertionStatus = "supported" | "candidate" | "disputed" | "unknown";

export interface NarrativeEvidenceSpan {
  readonly startUtf16: number;
  readonly endUtf16: number;
  readonly quote: string;
  readonly evidenceId: string;
  readonly engine: string;
  readonly provenance: readonly string[];
}
export type NarrativeCharacterIdentityStatus = "mention-only" | "candidate" | "confirmed";
export interface NarrativeCharacter {
  readonly id: string;
  readonly mentions: readonly NarrativeEvidenceSpan[];
  readonly aliases: readonly string[];
  /** Omitted on legacy caller-supplied identities (treated as confirmed); extraction must use mention-only. */
  readonly identityStatus?: NarrativeCharacterIdentityStatus;
}

/**
 * Resolve the effective identity status, including IDs generated before the
 * identityStatus field existed. Legacy mention-node IDs must remain provisional
 * after checkpoint restore rather than becoming confirmed by omission.
 */
export function resolveRuntime30NarrativeCharacterIdentityStatus(
  character: Pick<NarrativeCharacter, "id" | "identityStatus">
): NarrativeCharacterIdentityStatus {
  if (character.identityStatus !== undefined) return character.identityStatus;
  return /^(?:segment-[0-9]+-)?mention-[0-9]+-[0-9]+$/u.test(character.id)
    ? "mention-only"
    : "confirmed";
}
export type NarrativeMorphologyStatus =
  | "confirmed" | "ambiguous" | "conflict" | "unmatched" | "not-supplied";

export interface NarrativeMorphologyAnalysis {
  readonly lemma: string;
  readonly upos: string;
  readonly featureBundle: string;
  readonly features: Readonly<Record<string, readonly string[]>>;
}

export interface NarrativeEventArgument {
  /** Semantic role supplied by the specialist engine; not automatically a person identity. */
  readonly role: string;
  readonly text: string;
  readonly lemma?: string;
  readonly upos?: string;
  readonly morphologyStatus?: NarrativeMorphologyStatus;
  /** All reviewed morphology readings are retained; ambiguity is not flattened. */
  readonly morphologyAnalyses?: readonly NarrativeMorphologyAnalysis[];
  readonly evidence: readonly NarrativeEvidenceSpan[];
}
export interface NarrativeEvent {
  readonly id: string;
  readonly predicate: string;
  readonly participants: readonly string[];
  /** Source-grounded predicate arguments; roles are retained without inventing character IDs. */
  readonly arguments?: readonly NarrativeEventArgument[];
  readonly timeIndex?: number;
  readonly status: NarrativeAssertionStatus;
  readonly evidence: readonly NarrativeEvidenceSpan[];
}
export interface NarrativeRelation {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly kind: NarrativeRelationKind;
  readonly status: NarrativeAssertionStatus;
  readonly evidence: readonly NarrativeEvidenceSpan[];
}
export interface NarrativeCharacterState {
  readonly characterId: string;
  readonly attribute: string;
  readonly value: string;
  readonly atEventId: string;
  readonly status: NarrativeAssertionStatus;
  readonly evidence: readonly NarrativeEvidenceSpan[];
}
export interface NarrativeStoryInput {
  readonly storyId: string;
  readonly languageTag: string;
  readonly text: string;
  readonly characters: readonly NarrativeCharacter[];
  readonly events: readonly NarrativeEvent[];
  readonly relations: readonly NarrativeRelation[];
  readonly states?: readonly NarrativeCharacterState[];
}
export interface NarrativeIssue {
  readonly code: string;
  readonly severity: "warning" | "error";
  readonly subjectIds: readonly string[];
  readonly explanation: string;
}
export interface NarrativeStoryState {
  readonly schema: typeof RUNTIME30_NARRATIVE_SCHEMA;
  readonly storyId: string;
  readonly languageTag: string;
  readonly sourceLengthUtf16: number;
  readonly characters: readonly NarrativeCharacter[];
  readonly events: readonly NarrativeEvent[];
  readonly relations: readonly NarrativeRelation[];
  readonly states: readonly NarrativeCharacterState[];
  readonly chronologicalEventIds: readonly string[];
  readonly issues: readonly NarrativeIssue[];
  readonly coverage: {
    readonly supportedEvents: number;
    readonly candidateEvents: number;
    readonly disputedEvents: number;
    readonly supportedRelations: number;
    readonly unresolvedRelations: number;
    readonly evidenceCount: number;
  };
}
export type NarrativeQuestion =
  | {
      readonly kind: "what-happened" | "who-participated" | "why" | "when" | "character-state";
      readonly eventId: string;
      readonly characterId?: string;
    }
  | {
      /** Reconstruct source-backed changes to one confirmed character across the story. */
      readonly kind: "character-trajectory";
      readonly eventId: string;
      readonly characterId: string;
      /** Optional exact state attribute, e.g. goal, belief, trust or role. */
      readonly attribute?: string;
    }
  | {
      /** Reconstruct the supported story-wide event sequence and causal links. */
      readonly kind: "story-overview";
    }
  | {
      /** Remove a supported event and trace source-supported downstream cause/enabling paths. */
      readonly kind: "what-if-consequences";
      readonly eventId: string;
    }
  | {
      /** Remove a supported event from the recorded graph and describe only evidenced direct effects. */
      readonly kind: "what-if-absent";
      readonly eventId: string;
    };

export interface NarrativeQuestionResult {
  readonly status: "answered" | "ambiguous" | "unknown";
  readonly answer: string | null;
  readonly evidence: readonly NarrativeEvidenceSpan[];
  readonly explanation: string;
}

function uniqueById<T extends { readonly id: string }>(items: readonly T[]): boolean {
  return new Set(items.map(item => item.id)).size === items.length;
}
function validId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 160;
}
function validEvidence(span: NarrativeEvidenceSpan, text: string): boolean {
  return !!span &&
    typeof span.quote === "string" &&
    typeof span.evidenceId === "string" && span.evidenceId.length > 0 &&
    typeof span.engine === "string" && span.engine.length > 0 &&
    Array.isArray(span.provenance) && span.provenance.length > 0 &&
    Number.isSafeInteger(span.startUtf16) &&
    Number.isSafeInteger(span.endUtf16) && span.startUtf16 >= 0 &&
    span.endUtf16 > span.startUtf16 && span.endUtf16 <= text.length &&
    text.slice(span.startUtf16, span.endUtf16) === span.quote &&
    span.provenance.every(value => typeof value === "string" && value.length > 0);
}
function allEvidenceValid(items: readonly NarrativeEvidenceSpan[], text: string): boolean {
  return Array.isArray(items) && items.length > 0 &&
    items.every(item => validEvidence(item, text));
}
function freezeEvidence(items: readonly NarrativeEvidenceSpan[]): readonly NarrativeEvidenceSpan[] {
  return Object.freeze(items.map(item => Object.freeze({
    ...item, provenance: Object.freeze([...item.provenance])
  })));
}
interface NarrativeTemporalEdge {
  readonly to: string;
  readonly relation: NarrativeRelation;
}
/** Build one reusable adjacency index for source-backed temporal assertions. */
function buildNarrativeTemporalAdjacency(
  relations: readonly NarrativeRelation[],
  supportedEventIds: ReadonlySet<string>
): ReadonlyMap<string, readonly NarrativeTemporalEdge[]> {
  const adjacency = new Map<string, NarrativeTemporalEdge[]>();
  for (const relation of relations) {
    if (relation.status !== "supported" ||
        !supportedEventIds.has(relation.from) || !supportedEventIds.has(relation.to)) continue;
    let source: string | undefined;
    let target: string | undefined;
    if (relation.kind === "before") {
      source = relation.from; target = relation.to;
    } else if (relation.kind === "after") {
      source = relation.to; target = relation.from;
    }
    if (source === undefined || target === undefined) continue;
    const targets = adjacency.get(source) ?? [];
    targets.push({to:target,relation});
    adjacency.set(source, targets);
  }
  return adjacency;
}

function reverseNarrativeTemporalAdjacency(
  adjacency: ReadonlyMap<string, readonly NarrativeTemporalEdge[]>
): ReadonlyMap<string, readonly NarrativeTemporalEdge[]> {
  const reverse = new Map<string, NarrativeTemporalEdge[]>();
  for (const [source, edges] of adjacency) {
    for (const edge of edges) {
      const incoming = reverse.get(edge.to) ?? [];
      incoming.push({to:source,relation:edge.relation});
      reverse.set(edge.to,incoming);
    }
  }
  return reverse;
}

interface NarrativeTemporalReachabilityStep {
  readonly previous: string;
  readonly relation: NarrativeRelation;
}

/** One breadth-first traversal records a shortest evidence path to every reachable event. */
function collectNarrativeTemporalReachability(
  start: string,
  adjacency: ReadonlyMap<string, readonly NarrativeTemporalEdge[]>
): ReadonlyMap<string, NarrativeTemporalReachabilityStep> {
  const paths = new Map<string, NarrativeTemporalReachabilityStep>();
  const seen = new Set<string>([start]);
  const pending = [start];
  for (let cursor = 0; cursor < pending.length; cursor++) {
    const current = pending[cursor]!;
    for (const edge of adjacency.get(current) ?? []) {
      if (seen.has(edge.to)) continue;
      seen.add(edge.to);
      paths.set(edge.to,{previous:current,relation:edge.relation});
      pending.push(edge.to);
    }
  }
  return paths;
}

interface NarrativeTemporalComponentUnits {
  readonly units: readonly (readonly string[])[];
  readonly unitByEvent: ReadonlyMap<string, number>;
}

/** Collapse cyclic strongly-connected groups so they remain visible as one unresolved temporal block. */
function groupNarrativeTemporalComponents(
  eventIds: ReadonlySet<string>,
  edges: readonly NarrativeRelation[]
): NarrativeTemporalComponentUnits {
  const ids = [...eventIds];
  const relevantEdges = edges.filter(edge => eventIds.has(edge.from) && eventIds.has(edge.to));
  const cycles = findNarrativeTemporalCycleComponents(ids,relevantEdges);
  const unitByEvent = new Map<string,number>();
  const units: string[][] = [];
  for (const cycle of cycles) {
    const unitIndex = units.length;
    units.push([...cycle]);
    for (const id of cycle) unitByEvent.set(id,unitIndex);
  }
  for (const id of ids) {
    if (unitByEvent.has(id)) continue;
    unitByEvent.set(id,units.length);
    units.push([id]);
  }
  return Object.freeze({
    units:Object.freeze(units.map(unit=>Object.freeze(unit))),
    unitByEvent
  });
}

function collectTemporalPathRelationsForTargets(
  rootId: string,
  targets: readonly string[],
  paths: ReadonlyMap<string,NarrativeTemporalReachabilityStep>
): readonly NarrativeRelation[] {
  const relations = new Map<string,NarrativeRelation>();
  const visited = new Set<string>();
  for (const target of targets) {
    let cursor = target;
    while (cursor !== rootId && !visited.has(cursor)) {
      visited.add(cursor);
      const step = paths.get(cursor);
      if (!step) break;
      relations.set(step.relation.id,step.relation);
      cursor = step.previous;
    }
  }
  return Object.freeze([...relations.values()]);
}

/**
 * Find strongly connected temporal components in O(V + E). Every member of
 * a component is genuinely part of a cycle; downstream events are excluded.
 * Iterative Kosaraju traversal avoids call-stack overflow on long stories.
 */
function findNarrativeTemporalCycleComponents(
  eventIds: readonly string[],
  edges: readonly NarrativeRelation[]
): readonly (readonly string[])[] {
  const outgoing = new Map<string, string[]>(eventIds.map(id => [id, [] as string[]] as [string, string[]]));
  const incoming = new Map<string, string[]>(eventIds.map(id => [id, [] as string[]] as [string, string[]]));
  for (const edge of edges) {
    outgoing.get(edge.from)?.push(edge.to);
    incoming.get(edge.to)?.push(edge.from);
  }

  const visited = new Set<string>();
  const finishOrder: string[] = [];
  for (const root of eventIds) {
    if (visited.has(root)) continue;
    visited.add(root);
    const stack: {id:string; nextIndex:number}[] = [{id:root,nextIndex:0}];
    while (stack.length > 0) {
      const frame = stack[stack.length - 1]!;
      const neighbors = outgoing.get(frame.id) ?? [];
      if (frame.nextIndex < neighbors.length) {
        const next = neighbors[frame.nextIndex]!;
        frame.nextIndex++;
        if (!visited.has(next)) {
          visited.add(next);
          stack.push({id:next,nextIndex:0});
        }
      } else {
        finishOrder.push(frame.id);
        stack.pop();
      }
    }
  }

  const assigned = new Set<string>();
  const cycles: string[][] = [];
  for (let index = finishOrder.length - 1; index >= 0; index--) {
    const root = finishOrder[index]!;
    if (assigned.has(root)) continue;
    const component: string[] = [];
    const stack = [root];
    assigned.add(root);
    while (stack.length > 0) {
      const current = stack.pop()!;
      component.push(current);
      for (const previous of incoming.get(current) ?? []) {
        if (assigned.has(previous)) continue;
        assigned.add(previous);
        stack.push(previous);
      }
    }
    if (component.length > 1) cycles.push(component);
  }
  return Object.freeze(cycles.map(component => Object.freeze(component)));
}
function findTemporalRelationPath(
  from: string,
  to: string,
  adjacency: ReadonlyMap<string, readonly NarrativeTemporalEdge[]>
): readonly NarrativeRelation[] | null {
  const pending = [from];
  const parent = new Map<string, {previous:string;relation:NarrativeRelation}>();
  const seen = new Set<string>([from]);
  for (let pendingIndex = 0; pendingIndex < pending.length; pendingIndex++) {
    const current = pending[pendingIndex]!;
    if (current === to) {
      const path: NarrativeRelation[] = [];
      let cursor = to;
      while (cursor !== from) {
        const step = parent.get(cursor);
        if (!step) return null;
        path.push(step.relation);
        cursor = step.previous;
      }
      return Object.freeze(path.reverse());
    }
    for (const edge of adjacency.get(current) ?? []) {
      if (seen.has(edge.to)) continue;
      seen.add(edge.to);
      parent.set(edge.to,{previous:current,relation:edge.relation});
      pending.push(edge.to);
    }
  }
  return null;
}
function hasDirectedPath(
  from: string,
  to: string,
  adjacency: ReadonlyMap<string, readonly NarrativeTemporalEdge[]>
): boolean {
  return findTemporalRelationPath(from,to,adjacency)!==null;
}
/** Compare two event positions only when source-backed chronology can order them. */
function compareNarrativeEventOrder(
  leftId: string,
  rightId: string,
  events: readonly NarrativeEvent[],
  temporalAdjacency: ReadonlyMap<string, readonly NarrativeTemporalEdge[]>
): number | null {
  if (leftId === rightId) return 0;
  const left = events.find(item => item.id === leftId);
  const right = events.find(item => item.id === rightId);
  if (!left || !right) return null;
  const leftBeforeRight = hasDirectedPath(leftId, rightId, temporalAdjacency);
  const rightBeforeLeft = hasDirectedPath(rightId, leftId, temporalAdjacency);
  if (leftBeforeRight && rightBeforeLeft) return null;
  if (left.timeIndex !== undefined && right.timeIndex !== undefined) {
    const indexedOrder = Math.sign(left.timeIndex - right.timeIndex);
    if ((leftBeforeRight && indexedOrder > 0) ||
        (rightBeforeLeft && indexedOrder < 0) ||
        (indexedOrder === 0 && (leftBeforeRight || rightBeforeLeft))) return null;
    if (indexedOrder !== 0) return indexedOrder;
  }
  if (leftBeforeRight) return -1;
  if (rightBeforeLeft) return 1;
  return null;
}

/** Validate and assemble a coherent, evidence-linked narrative graph. */
export function buildRuntime30NarrativeState(input: NarrativeStoryInput): NarrativeStoryState {
  if (!input || !validId(input.storyId) || typeof input.languageTag !== "string" ||
      !/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/u.test(input.languageTag) ||
      typeof input.text !== "string" || input.text.length === 0 ||
      !Array.isArray(input.characters) || !Array.isArray(input.events) ||
      !Array.isArray(input.relations) || (input.states !== undefined && !Array.isArray(input.states))) {
    throw new TypeError("Narrative input requires a story identity, locale, source text and graph collections.");
  }
  const states = input.states ?? [];
  if (input.events.length > RUNTIME30_NARRATIVE_MAX_EVENTS ||
      input.characters.length > RUNTIME30_NARRATIVE_MAX_CHARACTERS ||
      input.relations.length > RUNTIME30_NARRATIVE_MAX_RELATIONS ||
      states.length > RUNTIME30_NARRATIVE_MAX_STATES) {
    throw new RangeError("Narrative graph exceeds its configured limits.");
  }
  if (!uniqueById(input.characters) || !uniqueById(input.events) ||
      !uniqueById(input.relations)) throw new TypeError("Narrative graph IDs must be unique within each collection.");
  const characterIds = new Set(input.characters.map(item => item.id));
  const eventIds = new Set(input.events.map(item => item.id));
  const supportedEventIds = new Set(input.events
    .filter(item=>item.status==="supported").map(item=>item.id));
  for (const character of input.characters) {
    if (!validId(character.id) || !Array.isArray(character.aliases) ||
        (character.identityStatus !== undefined &&
          !["mention-only", "candidate", "confirmed"].includes(character.identityStatus)) ||
        !allEvidenceValid(character.mentions, input.text)) {
      throw new TypeError("Every character identity requires valid mention evidence.");
    }
  }
  for (const event of input.events) {
    if (!validId(event.id) || typeof event.predicate !== "string" || !event.predicate.trim() ||
        !Array.isArray(event.participants) || event.participants.some((id: string) => !characterIds.has(id)) ||
        (event.arguments !== undefined && (!Array.isArray(event.arguments) || event.arguments.some((argument: NarrativeEventArgument) =>
          !argument || typeof argument.role !== "string" || !argument.role.trim() ||
          typeof argument.text !== "string" || !argument.text.trim() ||
          (argument.lemma !== undefined && (typeof argument.lemma !== "string" || !argument.lemma.trim())) ||
          (argument.upos !== undefined && (typeof argument.upos !== "string" || !/^[A-Z]+$/u.test(argument.upos))) ||
          (argument.morphologyStatus !== undefined &&
            !["confirmed", "ambiguous", "conflict", "unmatched", "not-supplied"].includes(argument.morphologyStatus)) ||
          (argument.morphologyAnalyses !== undefined &&
            (!Array.isArray(argument.morphologyAnalyses) || argument.morphologyAnalyses.length > 64 ||
             argument.morphologyAnalyses.some(reading =>
               !reading || typeof reading.lemma !== "string" || !reading.lemma.trim() ||
               typeof reading.upos !== "string" || !/^[A-Z]+$/u.test(reading.upos) ||
               typeof reading.featureBundle !== "string" ||
               !reading.features || typeof reading.features !== "object" || Array.isArray(reading.features) ||
               Object.entries(reading.features).length > 64 ||
               Object.entries(reading.features).some(([key, values]) =>
                 !/^[A-Za-z][A-Za-z0-9_-]{0,31}$/u.test(key) ||
                 !Array.isArray(values) || values.length > 16 ||
                 values.some(value => typeof value !== "string" || value.length === 0 || value.length > 64)
               )
             ))) ||
          !allEvidenceValid(argument.evidence, input.text) ||
          argument.evidence.some((item: NarrativeEvidenceSpan) => item.quote !== argument.text)))) ||
        !["supported", "candidate", "disputed", "unknown"].includes(event.status) ||
        (event.timeIndex !== undefined && !Number.isSafeInteger(event.timeIndex)) ||
        !allEvidenceValid(event.evidence, input.text)) {
      throw new TypeError("Every event requires known participants, a status and source-grounded evidence.");
    }
  }
  for (const relation of input.relations) {
    if (!validId(relation.id) || !eventIds.has(relation.from) || !eventIds.has(relation.to) ||
        relation.from === relation.to ||
        !["before", "after", "temporal-context", "causal-context", "causes", "enables", "prevents", "motivates", "reveals", "contradicts", "same-character"].includes(relation.kind) ||
        !["supported", "candidate", "disputed", "unknown"].includes(relation.status) ||
        !allEvidenceValid(relation.evidence, input.text)) {
      throw new TypeError("Narrative relations must connect distinct known events and cite evidence.");
    }
  }
  for (const state of states) {
    if (!state || typeof state.characterId !== "string" ||
        !characterIds.has(state.characterId) ||
        typeof state.atEventId !== "string" || !eventIds.has(state.atEventId) ||
        typeof state.attribute !== "string" || !state.attribute.trim() ||
        typeof state.value !== "string" || !state.value.trim() ||
        !["supported", "candidate", "disputed", "unknown"].includes(state.status) ||
        !allEvidenceValid(state.evidence, input.text)) {
      throw new TypeError("Character states must reference known characters/events and cite evidence.");
    }
  }
  const issues: NarrativeIssue[] = [];
  const eventById = new Map(input.events.map(item => [item.id, item] as const));
  const supportedBefore: NarrativeRelation[] = input.relations
    .filter(item => item.status === "supported" &&
      (item.kind === "before" || item.kind === "after") &&
      supportedEventIds.has(item.from) && supportedEventIds.has(item.to))
    .map(item => item.kind === "before" ? item : {
      ...item, from: item.to, to: item.from, kind: "before" as const
    });
  for (const relation of supportedBefore) {
    const fromEvent = eventById.get(relation.from);
    const toEvent = eventById.get(relation.to);
    if (fromEvent?.timeIndex !== undefined && toEvent?.timeIndex !== undefined &&
        fromEvent.timeIndex >= toEvent.timeIndex) {
      issues.push(Object.freeze({
        code: "TEMPORAL_INDEX_CONFLICT", severity: "error",
        subjectIds: Object.freeze([relation.from, relation.to]),
        explanation: "An explicit before/after relation conflicts with the supplied ordinal time indices; neither ordering is silently preferred."
      }));
    }
  }
  for (const component of findNarrativeTemporalCycleComponents(
    [...supportedEventIds], supportedBefore
  )) {
    issues.push(Object.freeze({
      code: "TEMPORAL_CYCLE", severity: "error",
      subjectIds: component,
      explanation: "These events form a strongly connected temporal component; chronology inside the component is unresolved."
    }));
  }
  for (const relation of input.relations.filter(item =>
    item.status === "supported" && item.kind === "contradicts" &&
    supportedEventIds.has(item.from) && supportedEventIds.has(item.to)
  )) {
    issues.push(Object.freeze({
      code: "EXPLICIT_NARRATIVE_CONTRADICTION", severity: "warning",
      subjectIds: Object.freeze([relation.from, relation.to]),
      explanation: "The source-backed graph contains an explicit contradiction; both readings are retained."
    }));
  }
  // Build a stable topological order. A sort comparator that consults graph
  // reachability is not transitive and can produce engine-dependent timelines.
  // Explicit "after" assertions are normalized to the same before-edge graph.
  const temporalEdges: NarrativeRelation[] = input.relations
    .filter(item => item.status === "supported" &&
      (item.kind === "before" || item.kind === "after") &&
      supportedEventIds.has(item.from) && supportedEventIds.has(item.to))
    .map(item => item.kind === "before" ? item : {
      ...item, from: item.to, to: item.from, kind: "before" as const
    });
  const outgoing = new Map<string, Set<string>>();
  const indegree = new Map<string, number>(input.events.map(item => [item.id, 0]));
  for (const edge of temporalEdges) {
    const targets = outgoing.get(edge.from) ?? new Set<string>();
    if (!targets.has(edge.to)) {
      targets.add(edge.to);
      outgoing.set(edge.from, targets);
      indegree.set(edge.to, (indegree.get(edge.to) ?? 0) + 1);
    }
  }
  const inputOrder = new Map(input.events.map((item, index) => [item.id, index]));
  // Use ordinal indices as a tie-breaker only when every event has one. Mixing
  // indexed and unindexed pairwise fallbacks can create a non-transitive order.
  const hasCompleteTimeIndices = input.events.every(item => item.timeIndex !== undefined);
  const compareReady = (left: string, right: string): number => {
    if (hasCompleteTimeIndices) {
      const leftIndex = eventById.get(left)!.timeIndex!;
      const rightIndex = eventById.get(right)!.timeIndex!;
      if (leftIndex < rightIndex) return -1;
      if (leftIndex > rightIndex) return 1;
    }
    return inputOrder.get(left)! - inputOrder.get(right)!;
  };
  // Binary min-heap keeps Kahn's stable topological ordering O((V + E) log V)
  // instead of repeatedly sorting/shifting a growing ready array.
  const ready: string[] = [];
  const pushReady = (id: string): void => {
    let index = ready.length;
    ready.push(id);
    while (index > 0) {
      const parentIndex = Math.floor((index - 1) / 2);
      const parent = ready[parentIndex]!;
      if (compareReady(parent, id) <= 0) break;
      ready[index] = parent;
      index = parentIndex;
    }
    ready[index] = id;
  };
  const popReady = (): string | undefined => {
    if (ready.length === 0) return undefined;
    const first = ready[0]!;
    const last = ready.pop()!;
    if (ready.length > 0) {
      let index = 0;
      while (true) {
        const leftIndex = index * 2 + 1;
        const rightIndex = leftIndex + 1;
        if (leftIndex >= ready.length) break;
        const childIndex = rightIndex < ready.length &&
          compareReady(ready[rightIndex]!, ready[leftIndex]!) < 0
          ? rightIndex : leftIndex;
        if (compareReady(last, ready[childIndex]!) <= 0) break;
        ready[index] = ready[childIndex]!;
        index = childIndex;
      }
      ready[index] = last;
    }
    return first;
  };
  for (const [id, degree] of indegree) if (degree === 0) pushReady(id);
  const orderedIds: string[] = [];
  let nextReady: string | undefined;
  while ((nextReady = popReady()) !== undefined) {
    const current = nextReady;
    orderedIds.push(current);
    for (const target of outgoing.get(current) ?? []) {
      const nextDegree = (indegree.get(target) ?? 0) - 1;
      indegree.set(target, nextDegree);
      if (nextDegree === 0) pushReady(target);
    }
  }
  // A temporal cycle has no valid linear chronology. Never replace it
  // with an arbitrary input/timeIndex sort that would look authoritative.
  const completeUniqueTimeIndices = input.events.every(item=>item.timeIndex!==undefined) &&
    new Set(input.events.map(item=>item.timeIndex)).size===input.events.length;
  const explicitTemporalAdjacency = buildNarrativeTemporalAdjacency(input.relations,supportedEventIds);
  // A topological linear extension is not a factual chronology when independent
  // events remain incomparable. Publish a sequence only with a complete index
  // or when every adjacent pair is explicitly ordered by a supported path.
  const relationOrderIsComplete = orderedIds.length===input.events.length &&
    orderedIds.slice(1).every((id,index)=>
      hasDirectedPath(orderedIds[index]!,id,explicitTemporalAdjacency)
    );
  const allEventsSupported = input.events.every(item=>item.status==="supported");
  // A unique ordinal index cannot override an explicit contradictory temporal
  // relation. The global overview already abstains on these errors; the shared
  // state chronology index must enforce the same boundary for every consumer.
  const chronologyHasConflict = issues.some(issue =>
    issue.code === "TEMPORAL_INDEX_CONFLICT" || issue.code === "TEMPORAL_CYCLE"
  );
  const chronologyAccredited = allEventsSupported && !chronologyHasConflict &&
    (input.events.length<=1 || completeUniqueTimeIndices || relationOrderIsComplete);
  const chronologicalEventIds = orderedIds.length === input.events.length && chronologyAccredited
    ? orderedIds
    : [];
  const evidenceCount = input.characters.reduce((n, item) => n + item.mentions.length, 0) +
    input.events.reduce((n, item) => n + item.evidence.length +
      (item.arguments ?? []).reduce((argumentCount: number, argument: NarrativeEventArgument) => argumentCount + argument.evidence.length, 0), 0) +
    input.relations.reduce((n, item) => n + item.evidence.length, 0) +
    states.reduce((n, item) => n + item.evidence.length, 0);
  return Object.freeze({
    schema: RUNTIME30_NARRATIVE_SCHEMA,
    storyId: input.storyId,
    languageTag: input.languageTag,
    sourceLengthUtf16: input.text.length,
    characters: Object.freeze(input.characters.map(item => Object.freeze({
      ...item, aliases: Object.freeze([...item.aliases]), mentions: freezeEvidence(item.mentions)
    }))),
    events: Object.freeze(input.events.map(item => Object.freeze({
      ...item,
      participants: Object.freeze([...item.participants]),
      ...(item.arguments === undefined ? {} : {arguments:Object.freeze(item.arguments.map((argument: NarrativeEventArgument) => Object.freeze({
        ...argument,
        ...(argument.morphologyAnalyses === undefined ? {} : {
          morphologyAnalyses: Object.freeze(argument.morphologyAnalyses.map(reading => Object.freeze({
            ...reading,
            features: Object.freeze(Object.fromEntries(Object.entries(reading.features).map(
              ([key, values]) => [key, Object.freeze([...values])]
            )))
          })))
        }),
        evidence:freezeEvidence(argument.evidence)
      })))}),
      evidence: freezeEvidence(item.evidence)
    }))),
    relations: Object.freeze(input.relations.map(item => Object.freeze({...item, evidence: freezeEvidence(item.evidence)}))),
    states: Object.freeze(states.map(item => Object.freeze({...item, evidence: freezeEvidence(item.evidence)}))),
    chronologicalEventIds: Object.freeze(chronologicalEventIds),
    issues: Object.freeze(issues),
    coverage: Object.freeze({
      supportedEvents: input.events.filter(item => item.status === "supported").length,
      candidateEvents: input.events.filter(item => item.status === "candidate").length,
      disputedEvents: input.events.filter(item => item.status === "disputed").length,
      supportedRelations: input.relations.filter(item => item.status === "supported").length,
      unresolvedRelations: input.relations.filter(item => item.status !== "supported").length,
      evidenceCount
    })
  });
}


/**
 * Extend a story with the next source segment without losing prior context.
 * The caller must provide the exact previous source text. Existing evidence spans
 * are revalidated against it; unquoted source gaps are not retained by the graph.
 * Reusing a character ID is an explicit identity link; aliases alone never
 * merge people. Event/relation/state IDs remain globally unique per story.
 */
export function extendRuntime30NarrativeState(
  previous: NarrativeStoryState,
  previousSourceText: string,
  segment: NarrativeStoryInput
): NarrativeStoryState {
  if (!previous || previous.schema !== RUNTIME30_NARRATIVE_SCHEMA ||
      typeof previousSourceText !== "string" ||
      previousSourceText.length !== previous.sourceLengthUtf16 ||
      segment.storyId !== previous.storyId ||
      segment.languageTag !== previous.languageTag ||
      typeof segment.text !== "string" || segment.text.length === 0) {
    throw new TypeError("Narrative extension requires prior source text matching the stored evidence spans and matching story identity/locale.");
  }
  // Revalidate all retained evidence against the supplied prefix before appending.
  // Unquoted source gaps are not retained, so exact-prefix fidelity remains a caller contract.
  buildRuntime30NarrativeState({
    storyId:previous.storyId, languageTag:previous.languageTag, text:previousSourceText,
    characters:previous.characters, events:previous.events, relations:previous.relations, states:previous.states
  });
  const fullText = previousSourceText + segment.text;
  const offset = previousSourceText.length;
  const rebase = (items: readonly NarrativeEvidenceSpan[]): NarrativeEvidenceSpan[] =>
    items.map(item => ({...item, startUtf16:item.startUtf16 + offset, endUtf16:item.endUtf16 + offset}));
  const characters = new Map(previous.characters.map(item => [item.id, item]));
  for (const character of segment.characters) {
    const existing = characters.get(character.id);
    if (!existing) {
      characters.set(character.id, {...character, mentions:rebase(character.mentions)});
      continue;
    }
    const identityRank: Record<NarrativeCharacterIdentityStatus, number> = {
      "mention-only": 0, candidate: 1, confirmed: 2
    };
    const existingStatus = resolveRuntime30NarrativeCharacterIdentityStatus(existing);
    const incomingStatus = resolveRuntime30NarrativeCharacterIdentityStatus(character);
    const identityStatus = identityRank[existingStatus] >= identityRank[incomingStatus]
      ? existingStatus : incomingStatus;
    characters.set(character.id, {
      id: existing.id,
      aliases: [...new Set([...existing.aliases, ...character.aliases])],
      mentions: [...existing.mentions, ...rebase(character.mentions)],
      identityStatus
    });
  }
  const assertFreshIds = (kind: string, oldItems: readonly {readonly id:string}[], newItems: readonly {readonly id:string}[]): void => {
    const known = new Set(oldItems.map(item => item.id));
    if (newItems.some(item => known.has(item.id))) {
      throw new TypeError("Narrative extension contains a duplicate " + kind + " ID.");
    }
  };
  assertFreshIds("event", previous.events, segment.events);
  assertFreshIds("relation", previous.relations, segment.relations);
  const priorStates = previous.states;
  const nextStates = segment.states ?? [];
  const stateKey = (item: NarrativeCharacterState): string => JSON.stringify([item.characterId, item.attribute, item.atEventId]);
  const stateKeys = new Set(priorStates.map(stateKey));
  if (nextStates.some(item => stateKeys.has(stateKey(item)))) {
    throw new TypeError("Narrative extension repeats a character-state assertion.");
  }
  return buildRuntime30NarrativeState({
    storyId: previous.storyId,
    languageTag: previous.languageTag,
    text: fullText,
    characters: [...characters.values()],
    events: [...previous.events, ...segment.events.map(item => ({
      ...item,
      ...(item.arguments === undefined ? {} : {
        arguments:item.arguments.map(argument => ({...argument, evidence:rebase(argument.evidence)}))
      }),
      evidence:rebase(item.evidence)
    }))],
    relations: [...previous.relations, ...segment.relations.map(item => ({...item, evidence:rebase(item.evidence)}))],
    states: [...priorStates, ...nextStates.map(item => ({...item, evidence:rebase(item.evidence)}))]
  });
}

/** Answer only from supported graph facts; do not turn absence into a guess. */
export function answerRuntime30NarrativeQuestion(
  state: NarrativeStoryState,
  question: NarrativeQuestion
): NarrativeQuestionResult {
  if (question.kind === "story-overview") {
    const eventById = new Map(state.events.map(item => [item.id,item] as const));
    const characterById = new Map(state.characters.map(item => [item.id,item] as const));
    const supportedEvents = state.events.filter(item => item.status === "supported");
    const supportedEventIds = new Set(supportedEvents.map(item => item.id));
    const unresolvedEvents = state.events.filter(item => item.status !== "supported");
    const unresolvedRelations = state.relations.filter(item => item.status !== "supported");
    const baseEvidence = [
      ...supportedEvents.flatMap(item => item.evidence),
      ...unresolvedEvents.flatMap(item => item.evidence),
      ...state.relations.flatMap(item => item.evidence),
    ];

    if (supportedEvents.length === 0) {
      return Object.freeze({
        status: unresolvedEvents.length > 0 ? "ambiguous" : "unknown",
        answer: null,
        evidence: freezeEvidence(baseEvidence),
        explanation: unresolvedEvents.length > 0
          ? "The story contains only candidate, disputed or unknown event assertions. They are preserved with evidence, but no story event is reported as established."
          : "No narrative events are available for a story-wide reconstruction."
      });
    }

    const temporalConflicts = state.issues.filter(issue =>
      (issue.code === "TEMPORAL_CYCLE" || issue.code === "TEMPORAL_INDEX_CONFLICT") &&
      issue.subjectIds.some(id => supportedEventIds.has(id))
    );
    const contradictionRelations = state.relations.filter(relation =>
      relation.status === "supported" && relation.kind === "contradicts" &&
      supportedEventIds.has(relation.from) && supportedEventIds.has(relation.to)
    );
    if (temporalConflicts.length > 0 || contradictionRelations.length > 0) {
      return Object.freeze({
        status: "ambiguous",
        answer: null,
        evidence: freezeEvidence([
          ...baseEvidence,
          ...contradictionRelations.flatMap(item => item.evidence),
        ]),
        explanation: temporalConflicts.length > 0
          ? "The supported story graph contains a temporal cycle or an ordinal chronology conflict. A single event sequence would conceal that conflict, so the overview remains unresolved."
          : "The supported story graph contains contradictory event readings. Both are retained and no single global narrative is selected."
      });
    }

    const temporalAdjacency = buildNarrativeTemporalAdjacency(
      state.relations,
      supportedEventIds
    );
    const hasCompleteUniqueTimeIndices = supportedEvents.every(item => item.timeIndex !== undefined) &&
      new Set(supportedEvents.map(item => item.timeIndex)).size === supportedEvents.length;

    let orderedEvents: NarrativeEvent[];
    let hasCompleteUniqueChronology = hasCompleteUniqueTimeIndices;
    if (hasCompleteUniqueTimeIndices) {
      orderedEvents = [...supportedEvents].sort((left, right) =>
        left.timeIndex! - right.timeIndex! || left.id.localeCompare(right.id)
      );
    } else {
      // A topological traversal can preserve every supported temporal
      // constraint even when several valid orders remain. That is a partial
      // chronology, not a reason to discard the otherwise supported story.
      const indegree = new Map<string, number>(supportedEvents.map(item => [item.id, 0]));
      const outgoing = new Map<string, Set<string>>();
      for (const [sourceId, edges] of temporalAdjacency) {
        for (const edge of edges) {
          if (!supportedEventIds.has(edge.to)) continue;
          const targets = outgoing.get(sourceId) ?? new Set<string>();
          if (!targets.has(edge.to)) {
            targets.add(edge.to);
            outgoing.set(sourceId, targets);
            indegree.set(edge.to, (indegree.get(edge.to) ?? 0) + 1);
          }
        }
      }
      const ready = [...indegree.entries()]
        .filter(([, degree]) => degree === 0)
        .map(([id]) => id);
      const orderedIds: string[] = [];
      let uniqueOrder = true;
      while (orderedIds.length < supportedEvents.length) {
        // No ready event before all nodes are consumed means an unreported
        // cycle; never downgrade a cyclic chronology to a harmless partial one.
        if (ready.length === 0) {
          return Object.freeze({
            status: "ambiguous",
            answer: null,
            evidence: freezeEvidence(baseEvidence),
            explanation: "The supported temporal graph cannot be fully traversed without revisiting an event; the overview is withheld rather than hiding a possible cycle."
          });
        }
        if (ready.length !== 1) uniqueOrder = false;
        // The stable choice makes internal processing reproducible. It is not
        // surfaced as event order unless the graph proves the order is unique.
        ready.sort((left, right) => right.localeCompare(left));
        const current = ready.pop()!;
        orderedIds.push(current);
        for (const target of outgoing.get(current) ?? []) {
          const nextDegree = (indegree.get(target) ?? 0) - 1;
          indegree.set(target, nextDegree);
          if (nextDegree === 0) ready.push(target);
        }
      }
      hasCompleteUniqueChronology = uniqueOrder;
      orderedEvents = orderedIds.map(id => eventById.get(id)!).filter(Boolean);
    }

    const confirmedCharacterLabel = (characterId: string): string | undefined => {
      const character = characterById.get(characterId);
      if (!character || resolveRuntime30NarrativeCharacterIdentityStatus(character) !== "confirmed") return undefined;
      return character.aliases[0] ?? character.id;
    };
    const confirmedParticipantNames = (event: NarrativeEvent): string[] =>
      event.participants.flatMap(characterId => {
        const name = confirmedCharacterLabel(characterId);
        return name === undefined ? [] : [name];
      });
    const describeEvent = (event: NarrativeEvent): string => {
      const names = confirmedParticipantNames(event);
      return names.length > 0
        ? event.predicate + " [" + names.join(", ") + "]"
        : event.predicate;
    };

    const causalRelations = state.relations.filter(relation =>
      relation.status === "supported" &&
      ["causes", "enables", "prevents", "motivates"].includes(relation.kind) &&
      supportedEventIds.has(relation.from) && supportedEventIds.has(relation.to)
    );
    const describeRelation = (relation: NarrativeRelation): string => {
      const from = eventById.get(relation.from)!;
      const to = eventById.get(relation.to)!;
      return "\"" + from.predicate + "\" " + relation.kind + " \"" + to.predicate + "\"";
    };

    const supportedTemporalConstraints = state.relations.filter(relation =>
      relation.status === "supported" &&
      (relation.kind === "before" || relation.kind === "after") &&
      supportedEventIds.has(relation.from) && supportedEventIds.has(relation.to)
    );
    const describeTemporalConstraint = (relation: NarrativeRelation): string => {
      const from = eventById.get(relation.from)!;
      const to = eventById.get(relation.to)!;
      return relation.kind === "after"
        ? "\"" + from.predicate + "\" after \"" + to.predicate + "\""
        : "\"" + from.predicate + "\" before \"" + to.predicate + "\"";
    };
    const displayedEvents = hasCompleteUniqueChronology
      ? orderedEvents
      : [...supportedEvents].sort((left, right) => left.id.localeCompare(right.id));
    const lines = hasCompleteUniqueChronology
      ? ["Supported event sequence: " + displayedEvents.map(describeEvent).join(" → ") + "."]
      : [
          "Supported events (not arranged chronologically): " +
            displayedEvents.map(describeEvent).join("; ") + ".",
          "Chronology is partial: a unique total order is not established. Display order is for readability only and does not assert which incomparable event happened first.",
        ];
    if (!hasCompleteUniqueChronology && supportedTemporalConstraints.length > 0) {
      lines.push("Supported temporal constraints (partial order): " +
        supportedTemporalConstraints.map(describeTemporalConstraint).join("; ") + ".");
    }
    if (causalRelations.length > 0) {
      lines.push("Supported causal/motivational links: " + causalRelations.map(describeRelation).join("; ") + ".");
    } else {
      lines.push("No directed causal or motivational link is established in the current graph.");
    }

    const eventPosition = new Map(orderedEvents.map((item, index) => [item.id, index] as const));
    const stateGroupKey = (item: NarrativeCharacterState): string => JSON.stringify([
      item.characterId,
      item.attribute.normalize("NFKC").toLocaleLowerCase(state.languageTag),
      item.atEventId,
    ]);
    const eligibleStateAssertions = state.states.filter(item => {
      const character = characterById.get(item.characterId);
      return item.status === "supported" &&
        supportedEventIds.has(item.atEventId) &&
        character !== undefined &&
        resolveRuntime30NarrativeCharacterIdentityStatus(character) === "confirmed";
    });
    const stateValuesByKey = new Map<string, Set<string>>();
    for (const item of eligibleStateAssertions) {
      const key = stateGroupKey(item);
      const values = stateValuesByKey.get(key) ?? new Set<string>();
      values.add(item.value.normalize("NFKC"));
      stateValuesByKey.set(key, values);
    }
    const conflictingStateKeys = new Set([...stateValuesByKey.entries()]
      .filter(([, values]) => values.size > 1)
      .map(([key]) => key));
    const supportedCharacterStates = eligibleStateAssertions.filter(item =>
      !conflictingStateKeys.has(stateGroupKey(item))
    ).sort((left, right) => {
      if (hasCompleteUniqueChronology) {
        const temporalOrder =
          (eventPosition.get(left.atEventId) ?? Number.MAX_SAFE_INTEGER) -
          (eventPosition.get(right.atEventId) ?? Number.MAX_SAFE_INTEGER);
        if (temporalOrder !== 0) return temporalOrder;
      }
      return left.characterId.localeCompare(right.characterId) ||
        left.attribute.localeCompare(right.attribute) ||
        left.atEventId.localeCompare(right.atEventId);
    });
    const supportedCharacterStateSet = new Set(supportedCharacterStates);
    if (supportedCharacterStates.length > 0) {
      const stateDescriptions = supportedCharacterStates.map(item => {
        const characterName = confirmedCharacterLabel(item.characterId)!;
        const stateEvent = eventById.get(item.atEventId)!;
        return characterName + " " + item.attribute + "=" + item.value +
          " (at \"" + stateEvent.predicate + "\")";
      });
      lines.push("Supported character-state records (not inferred mental states): " +
        stateDescriptions.join("; ") + ".");
    }
    const unresolvedCharacterStates = state.states.filter(item =>
      !supportedCharacterStateSet.has(item)
    );
    if (unresolvedCharacterStates.length > 0) {
      lines.push("Unresolved character-state assertions, excluded from established character development: " +
        unresolvedCharacterStates.map(item => {
          const characterName = confirmedCharacterLabel(item.characterId) ?? "unconfirmed character identity";
          const stateEvent = eventById.get(item.atEventId);
          const reason = item.status !== "supported"
            ? item.status
            : conflictingStateKeys.has(stateGroupKey(item))
              ? "conflicting-values-at-same-event"
              : stateEvent?.status !== "supported" ? "event-unconfirmed" : "identity-unconfirmed";
          return reason + " state for " + characterName + ": " + item.attribute + "=" + item.value;
        }).join("; ") + ".");
    }

    if (unresolvedEvents.length > 0) {
      lines.push("Unresolved event assertions, excluded from the factual sequence: " +
        unresolvedEvents.map(item => item.status + ": \"" + item.predicate + "\"").join("; ") + ".");
    }
    if (unresolvedRelations.length > 0) {
      lines.push("Unresolved narrative links, not treated as established: " +
        unresolvedRelations.map(item => item.status + " " + item.kind).join("; ") + ".");
    }

    const temporalEvidence = state.relations.filter(relation =>
      relation.status === "supported" &&
      (relation.kind === "before" || relation.kind === "after") &&
      supportedEventIds.has(relation.from) && supportedEventIds.has(relation.to)
    ).flatMap(item => item.evidence);
    return Object.freeze({
      status: "answered",
      answer: lines.join(" "),
      evidence: freezeEvidence([
        ...orderedEvents.flatMap(item => item.evidence),
        ...temporalEvidence,
        ...causalRelations.flatMap(item => item.evidence),
        ...supportedCharacterStates.flatMap(item => item.evidence),
        ...unresolvedCharacterStates.flatMap(item => item.evidence),
        ...unresolvedEvents.flatMap(item => item.evidence),
        ...unresolvedRelations.flatMap(item => item.evidence),
      ]),
      explanation: !hasCompleteUniqueChronology
        ? "This is a partial story overview: every listed event is individually supported, but the graph does not establish a unique total chronology. Events are displayed without chronological ordering; only source-supported before/after constraints and directed causal links are stated. Candidate, disputed and unknown assertions remain unresolved, and character goals, beliefs and relationships are not inferred from actions."
        : unresolvedEvents.length > 0 || unresolvedRelations.length > 0 || unresolvedCharacterStates.length > 0
          ? "This is a partial story overview. Only supported events, directed relations and non-conflicting character-state records attached to confirmed identities and supported events are stated as facts. Conflicting state values and other assertions remain explicitly unresolved; goals, beliefs and relationships are not inferred from actions."
          : "The overview uses only supported event and character-state assertions. Character goals, beliefs and relationships are reported as recorded assertions, not inferred from actions. Chronology is accepted only from unique supplied ordinal indices or a uniquely determined supported before/after graph; directed causal links remain distinct from temporal order."
    });
  }

  const event = state.events.find(item => item.id === question.eventId);
  if (!event) return Object.freeze({
    status: "unknown", answer: null, evidence: Object.freeze([]),
    explanation: "The requested event is absent from the narrative graph."
  });
  if (event.status === "disputed") return Object.freeze({
    status: "ambiguous", answer: null, evidence: freezeEvidence(event.evidence),
    explanation: "The requested event is explicitly marked disputed; neither reading is selected as fact."
  });
  if (event.status !== "supported") return Object.freeze({
    status: "unknown", answer: null, evidence: Object.freeze([]),
    explanation: "The requested event exists only as a candidate or unknown assertion, not as a supported fact."
  });
  const supportedEventIds = new Set(state.events
    .filter(item => item.status === "supported")
    .map(item => item.id));
  // A relation may have reviewed evidence while one endpoint event remains
  // candidate-only. Such a link must not influence factual answers.
  const supportedRelations = state.relations.filter(item =>
    item.status === "supported" &&
    supportedEventIds.has(item.from) &&
    supportedEventIds.has(item.to)
  );
  const relations = supportedRelations.filter(item =>
    item.from === event.id || item.to === event.id
  );
  const pendingRelations = state.relations.filter(item =>
    (item.status === "candidate" || item.status === "disputed") &&
    (item.from === event.id || item.to === event.id)
  );
  const contradictionRelations = relations.filter(item => item.kind === "contradicts");
  if (contradictionRelations.length > 0) {
    const counterpartEvidence = contradictionRelations.flatMap(relation => {
      const counterpartId = relation.from === event.id ? relation.to : relation.from;
      return state.events.find(item => item.id === counterpartId)?.evidence ?? [];
    });
    return Object.freeze({
      status: "ambiguous", answer: null,
      evidence: freezeEvidence([
        ...event.evidence,
        ...contradictionRelations.flatMap(item => item.evidence),
        ...counterpartEvidence,
      ]),
      explanation: "A supported contradiction relation connects this event to an alternative reading; the system retains both instead of answering as if either were settled."
    });
  }
  if (question.kind === "what-if-consequences") {
    // Traverse only supported cause/enabling edges whose two endpoint events
    // are independently supported. Each event is visited once, so cycles and
    // repeated edges cannot turn this into an unbounded counterfactual claim.
    const dependencyEdges = supportedRelations.filter(item =>
      item.kind === "causes" || item.kind === "enables"
    );
    const outgoing = new Map<string, NarrativeRelation[]>();
    const incoming = new Map<string, NarrativeRelation[]>();
    for (const relation of dependencyEdges) {
      const next = outgoing.get(relation.from) ?? [];
      next.push(relation);
      outgoing.set(relation.from, next);
      const prior = incoming.get(relation.to) ?? [];
      prior.push(relation);
      incoming.set(relation.to, prior);
    }
    for (const edges of outgoing.values()) {
      edges.sort((left, right) =>
        left.to.localeCompare(right.to) || left.id.localeCompare(right.id)
      );
    }
    for (const edges of incoming.values()) {
      edges.sort((left, right) =>
        left.from.localeCompare(right.from) || left.id.localeCompare(right.id)
      );
    }

    const distance = new Map<string, number>([[event.id, 0]]);
    const routeCount = new Map<string, number>([[event.id, 1]]);
    const predecessorRelations = new Map<string, NarrativeRelation[]>();
    const canonicalParent = new Map<string, NarrativeRelation>();
    const queue = [event.id];
    const MAX_SHORTEST_PATH_COUNT = 1_000_000;
    for (let cursor = 0; cursor < queue.length; cursor++) {
      const sourceId = queue[cursor]!;
      const sourceDistance = distance.get(sourceId)!;
      for (const relation of outgoing.get(sourceId) ?? []) {
        const nextDistance = sourceDistance + 1;
        const priorDistance = distance.get(relation.to);
        if (priorDistance === undefined) {
          distance.set(relation.to, nextDistance);
          routeCount.set(relation.to, routeCount.get(sourceId) ?? 1);
          predecessorRelations.set(relation.to, [relation]);
          canonicalParent.set(relation.to, relation);
          queue.push(relation.to);
        } else if (priorDistance === nextDistance) {
          const predecessors = predecessorRelations.get(relation.to) ?? [];
          if (!predecessors.some(item => item.id === relation.id)) {
            predecessors.push(relation);
            predecessors.sort((left, right) =>
              left.from.localeCompare(right.from) || left.id.localeCompare(right.id)
            );
            predecessorRelations.set(relation.to, predecessors);
            const count = (routeCount.get(relation.to) ?? 0) +
              (routeCount.get(sourceId) ?? 1);
            routeCount.set(relation.to, Math.min(MAX_SHORTEST_PATH_COUNT, count));
            canonicalParent.set(relation.to, predecessors[0]!);
          }
        }
      }
    }

    const reachableIds = new Set(distance.keys());
    const impactedEvents = state.events
      .filter(item => item.id !== event.id && reachableIds.has(item.id))
      .sort((left, right) =>
        distance.get(left.id)! - distance.get(right.id)! ||
        left.id.localeCompare(right.id)
      );
    const preventionRelations = supportedRelations.filter(item =>
      item.kind === "prevents" && item.from === event.id
    );
    if (impactedEvents.length === 0 && preventionRelations.length === 0) {
      const pending = state.relations.filter(item =>
        item.from === event.id &&
        item.status !== "supported" &&
        ["causes", "enables", "prevents", "motivates", "causal-context"].includes(item.kind)
      );
      if (pending.length > 0) {
        const related = pending.map(item => state.events.find(candidate =>
          candidate.id === item.to
        )).filter((item): item is NarrativeEvent => item !== undefined);
        return Object.freeze({
          status: "ambiguous", answer: null,
          evidence: freezeEvidence([
            ...event.evidence,
            ...pending.flatMap(item => item.evidence),
            ...related.flatMap(item => item.evidence)
          ]),
          explanation: "Only candidate, disputed or unknown causal links are recorded from this event; the runtime preserves them as hypotheses and cannot report a supported consequence path."
        });
      }
      return Object.freeze({
        status: "unknown", answer: null, evidence: Object.freeze([]),
        explanation: "No supported downstream cause/enabling path or direct prevention relation is recorded from this event."
      });
    }

    const routeFor = (targetId: string): readonly string[] => {
      const reversePath = [targetId];
      let cursorId = targetId;
      while (cursorId !== event.id && reversePath.length <= state.events.length) {
        const parent = canonicalParent.get(cursorId);
        if (!parent) break;
        cursorId = parent.from;
        reversePath.push(cursorId);
      }
      return Object.freeze(reversePath.reverse());
    };
    const predicateFor = (id: string): string =>
      state.events.find(item => item.id === id)?.predicate ?? id;
    const lines = impactedEvents.map(target => {
      const path = routeFor(target.id);
      const pathText = path.map(predicateFor).join(" → ");
      const paths = routeCount.get(target.id) ?? 1;
      const externalAntecedents = (incoming.get(target.id) ?? []).filter(item =>
        !reachableIds.has(item.from)
      ).length;
      const pathCountText = paths >= MAX_SHORTEST_PATH_COUNT
        ? "at least " + String(MAX_SHORTEST_PATH_COUNT) + " shortest supported paths"
        : String(paths) + " shortest supported path" + (paths === 1 ? "" : "s");
      const alternativeText = externalAntecedents > 0
        ? "; " + String(externalAntecedents) + " other supported antecedent(s) lie outside this cascade"
        : "";
      return "Potentially affected event: \"" + target.predicate +
        "\" (recorded route: " + pathText + "; " + pathCountText +
        alternativeText + ").";
    });
    const preventionLines = preventionRelations.map(relation => {
      const target = state.events.find(item => item.id === relation.to)!;
      return "Potentially unblocked event: \"" + target.predicate +
        "\" could become possible because the recorded prevention would be removed; the graph does not establish that it would occur.";
    });

    const pathRelations = [...predecessorRelations.values()].flat();
    const externalAntecedentRelations = impactedEvents.flatMap(target =>
      (incoming.get(target.id) ?? []).filter(item => !reachableIds.has(item.from))
    );
    const impactedEvidence = [
      ...event.evidence,
      ...impactedEvents.flatMap(item => item.evidence),
      ...pathRelations.flatMap(item => item.evidence),
      ...externalAntecedentRelations.flatMap(item => item.evidence),
      ...preventionRelations.flatMap(item => item.evidence),
      ...preventionRelations.flatMap(relation =>
        state.events.find(item => item.id === relation.to)?.evidence ?? []
      ),
    ];

    // Any unresolved causal alternative touching the explored component may
    // materially change the impact graph. Surface it instead of hiding it.
    const pendingCascadeRelations = state.relations.filter(item =>
      item.status !== "supported" &&
      ["causes", "enables", "prevents", "motivates", "causal-context"].includes(item.kind) &&
      (reachableIds.has(item.from) || reachableIds.has(item.to))
    );
    if (pendingCascadeRelations.length > 0) {
      const pendingEventEvidence = pendingCascadeRelations.flatMap(relation =>
        state.events.find(item =>
          item.id === (reachableIds.has(relation.from) ? relation.to : relation.from)
        )?.evidence ?? []
      );
      return Object.freeze({
        status: "ambiguous", answer: null,
        evidence: freezeEvidence([
          ...impactedEvidence,
          ...pendingCascadeRelations.flatMap(item => item.evidence),
          ...pendingEventEvidence,
        ]),
        explanation: "Supported downstream dependency paths were found, but candidate, disputed or unknown causal alternatives touch the explored story component. Those alternatives are preserved with their source evidence; the cascade is not presented as a settled outcome."
      });
    }

    return Object.freeze({
      status: "answered",
      answer: [
        ...lines,
        ...preventionLines,
      ].join(" "),
      evidence: freezeEvidence(impactedEvidence),
      explanation: "This is a bounded graph intervention over supported cause/enabling paths. It lists recorded downstream dependencies and direct prevention effects, not inevitable outcomes. Other causes outside the graph may preserve an event; prevention removal means only that an event could become possible. Each supported event is traversed once."
    });
  }
  if (question.kind === "what-if-absent") {
    const effects = supportedRelations.filter(item =>
      item.from === event.id &&
      (item.kind === "causes" || item.kind === "enables" || item.kind === "prevents")
    );
    if (effects.length === 0) return Object.freeze({
      status: "unknown", answer: null, evidence: Object.freeze([]),
      explanation: "No supported causal, enabling or preventive effect is recorded from the event being removed."
    });
    const resolved = effects.map(relation => ({
      relation,
      target: state.events.find(item => item.id === relation.to),
    }));
    if (resolved.some(item => !item.target || item.target.status !== "supported")) {
      return Object.freeze({
        status: "unknown", answer: null,
        evidence: freezeEvidence([
          ...event.evidence,
          ...effects.flatMap(item => item.evidence),
          ...resolved.flatMap(item => item.target?.evidence ?? []),
        ]),
        explanation: "At least one direct counterfactual target is not independently supported; no hypothetical consequence is asserted."
      });
    }
    const effectByTarget = new Map<string, Set<"dependent" | "unblocked">>();
    for (const item of resolved) {
      const targetId = item.target!.id;
      const effect = item.relation.kind === "prevents" ? "unblocked" : "dependent";
      const previous = effectByTarget.get(targetId) ?? new Set<"dependent" | "unblocked">();
      previous.add(effect);
      effectByTarget.set(targetId, previous);
    }
    if ([...effectByTarget.values()].some(items => items.size > 1)) {
      return Object.freeze({
        status: "ambiguous", answer: null,
        evidence: freezeEvidence([
          ...event.evidence,
          ...effects.flatMap(item => item.evidence),
          ...resolved.flatMap(item => item.target!.evidence),
        ]),
        explanation: "The same intervention has supported enabling/causal and preventive effects on one event; the graph preserves the conflict."
      });
    }
    const statements = resolved.map(({relation,target}) => {
      const predicate = target!.predicate;
      if (relation.kind === "prevents") {
        return "Without \"" + event.predicate + "\", \"" + predicate +
          "\" would no longer have this recorded prevention; it could become possible, but the graph does not establish that it would happen.";
      }
      if (relation.kind === "enables") {
        return "Without \"" + event.predicate + "\", \"" + predicate +
          "\" would lose a recorded enabling condition; other unrecorded conditions may still exist.";
      }
      return "Without \"" + event.predicate + "\", \"" + predicate +
        "\" would lose its recorded cause; the graph does not establish whether an alternative cause exists.";
    });
    return Object.freeze({
      status: "answered",
      answer: statements.join(" "),
      evidence: freezeEvidence([
        ...event.evidence,
        ...effects.flatMap(item => item.evidence),
        ...resolved.flatMap(item => item.target!.evidence),
      ]),
      explanation: "This is a graph-bounded counterfactual over supported direct relations, not a claim that the hypothetical outcome occurred or is inevitable."
    });
  }
  if (question.kind === "why") {
    // Traverse only a uniquely supported causal chain. Do not collapse branches,
    // cycles, or unsupported events into a single invented explanation.
    const chain: NarrativeEvent[] = [event];
    const chainEdges: NarrativeRelation[] = [];
    const visited = new Set<string>([event.id]);
    let cursor = event;
    while (true) {
      const causes = supportedRelations.filter(item =>
        (item.kind === "causes" || item.kind === "motivates") && item.to === cursor.id
      );
      if (causes.length === 0) break;
      if (causes.length > 1) {
        const antecedentEvents = causes.map(relation => state.events.find(item => item.id === relation.from))
          .filter((item): item is NarrativeEvent => item !== undefined);
        return Object.freeze({
          status: "ambiguous", answer: null,
          evidence: freezeEvidence([
            ...chain.flatMap(item => item.evidence),
            ...chainEdges.flatMap(item => item.evidence),
            ...causes.flatMap(item => item.evidence),
            ...antecedentEvents.flatMap(item => item.evidence)
          ]),
          explanation: "A causal or motivational step has multiple supported antecedents; all competing event and relation evidence is preserved instead of selecting one."
        });
      }
      const edge = causes[0]!;
      const antecedent = state.events.find(item => item.id === edge.from);
      if (!antecedent || antecedent.status !== "supported") return Object.freeze({
        status: "unknown", answer: null,
        evidence: freezeEvidence([
          ...chain.flatMap(item => item.evidence),
          ...chainEdges.flatMap(item => item.evidence),
          ...edge.evidence,
          ...(antecedent?.evidence ?? [])
        ]),
        explanation: "A causal chain points to an antecedent that is not independently supported; the relevant event and relation evidence is returned without asserting the cause as fact."
      });
      if (visited.has(antecedent.id)) return Object.freeze({
        status: "unknown", answer: null,
        evidence: freezeEvidence([
          ...chain.flatMap(item => item.evidence),
          ...chainEdges.flatMap(item => item.evidence),
          ...edge.evidence,
          ...antecedent.evidence
        ]),
        explanation: "A causal cycle prevents a defensible explanation chain; the cycle's event and relation evidence is retained for inspection."
      });
      visited.add(antecedent.id);
      chainEdges.push(edge);
      chain.push(antecedent);
      cursor = antecedent;
    }
    // An explanation is only as complete as every causal step in its chain.
    // A pending alternative on an upstream/intermediate event can change the
    // explanation just as much as one attached directly to the requested event.
    const chainEventIds = new Set(chain.map(item => item.id));
    const unresolvedCausalAlternatives = state.relations.filter(item => {
      if (item.kind === "causal-context") {
        return chainEventIds.has(item.from) || chainEventIds.has(item.to);
      }
      // A directed alternative matters only when it points into a step of
      // the explanation. Candidate downstream effects do not explain why the
      // current event happened and must not poison the requested answer.
      return (item.kind === "causes" || item.kind === "motivates" || item.kind === "enables") &&
        item.status !== "supported" && chainEventIds.has(item.to);
    });
    if (unresolvedCausalAlternatives.length > 0) {
      const counterpartIds = new Set(unresolvedCausalAlternatives.flatMap(item =>
        [item.from, item.to]
      ));
      const counterpartEvidence = state.events
        .filter(item => counterpartIds.has(item.id))
        .flatMap(item => item.evidence);
      const neutralDirection = unresolvedCausalAlternatives.some(item =>
        item.kind === "causal-context" && item.status === "supported"
      );
      return Object.freeze({
        status: "ambiguous", answer: null,
        evidence: freezeEvidence([
          ...chain.flatMap(item => item.evidence),
          ...chainEdges.flatMap(item => item.evidence),
          ...unresolvedCausalAlternatives.flatMap(item => item.evidence),
          ...counterpartEvidence,
        ]),
        explanation: neutralDirection
          ? "A direction-neutral causal clause relation touches the supported explanation chain. The source establishes a causal connection but not which event is the antecedent, so the full why-answer remains unresolved."
          : "A candidate, disputed or unknown causal, motivational or enabling alternative touches the supported explanation chain. It may change an intermediate explanation step or enabling condition, so the runtime retains every competing event and relation instead of presenting the supported path as complete."
      });
    }
    const supportedEnablingConditions = supportedRelations.filter(item =>
      item.kind === "enables" && chainEventIds.has(item.to)
    );
    const describeEnablingCondition = (relation: NarrativeRelation): string => {
      const antecedent = state.events.find(item => item.id === relation.from)!;
      const enabled = state.events.find(item => item.id === relation.to)!;
      return "\"" + antecedent.predicate + "\" —enables→ \"" + enabled.predicate + "\"";
    };
    if (chain.length === 1) {
      if (supportedEnablingConditions.length === 0) {
        return Object.freeze({
          status: "unknown", answer: null, evidence: Object.freeze([]),
          explanation: "No supported causal, motivational or enabling antecedent is recorded for this event."
        });
      }
      const enablingEvents = supportedEnablingConditions.flatMap(relation =>
        state.events.filter(item => item.id === relation.from || item.id === relation.to)
      );
      return Object.freeze({
        status: "answered",
        answer: supportedEnablingConditions.map(relation =>
          describeEnablingCondition(relation) + " (enabling condition; not a complete cause)"
        ).join("; "),
        evidence: freezeEvidence([
          ...event.evidence,
          ...enablingEvents.flatMap(item => item.evidence),
          ...supportedEnablingConditions.flatMap(item => item.evidence)
        ]),
        explanation: "The graph records one or more supported enabling conditions for this event, but an enabling condition establishes that the event was made possible, not why it actually occurred or that the condition was sufficient by itself."
      });
    }
    const chronologicalEvents = [...chain].reverse();
    const chronologicalEdges = [...chainEdges].reverse();
    const explanationParts: string[] = [chronologicalEvents[0]!.predicate];
    for (let index = 0; index < chronologicalEdges.length; index++) {
      const relation = chronologicalEdges[index]!;
      const next = chronologicalEvents[index + 1]!;
      // Preserve the semantic difference between a cause and a motivation in
      // the user-facing explanation, not merely in the hidden graph record.
      const connector = relation.kind === "motivates"
        ? " —motivates→ "
        : " —causes→ ";
      explanationParts.push(connector, next.predicate);
    }
    const enablingLines = supportedEnablingConditions.map(describeEnablingCondition);
    const answer = enablingLines.length > 0
      ? explanationParts.join("") +
        ". Recorded enabling conditions (not sufficient causes): " +
        enablingLines.join("; ") + "."
      : explanationParts.join("");
    const enablingEvidence = supportedEnablingConditions.flatMap(relation => [
      ...state.events.filter(item => item.id === relation.from || item.id === relation.to)
        .flatMap(item => item.evidence),
      ...relation.evidence,
    ]);
    return Object.freeze({
      status: "answered",
      answer,
      evidence: freezeEvidence([
        ...chronologicalEvents.flatMap(item => item.evidence),
        ...chronologicalEdges.flatMap(item => item.evidence),
        ...enablingEvidence
      ]),
      explanation: "The uniquely supported explanation chain is returned from earliest recorded antecedent to the requested event. Each edge is explicitly labeled as a cause or a motivation; separately recorded enabling conditions show what made an event possible and are not presented as sufficient causes."
    });
  }
  if (question.kind === "who-participated") {
    const participantIds = new Set<string>();
    const identityEvidence: NarrativeEvidenceSpan[] = [...event.evidence];
    let unresolvedArgument = false;
    const participantEvidenceSpans = [
      ...event.evidence,
      ...(event.arguments ?? []).flatMap(argument => argument.evidence),
    ];
    for (const participantId of event.participants) {
      const character = state.characters.find(item => item.id === participantId);
      if (!character) {
        unresolvedArgument = true;
        continue;
      }
      // A declared participant ID is not enough by itself. At least one exact
      // character mention must fall inside this event's own source evidence
      // (or one of its exact argument spans), otherwise an identity link from
      // another paragraph could be attached to the wrong event.
      const linkedMentions = character.mentions.filter(mention =>
        participantEvidenceSpans.some(span =>
          span.startUtf16 <= mention.startUtf16 &&
          span.endUtf16 >= mention.endUtf16
        )
      );
      const conflictingIdentityEvidence = linkedMentions.flatMap(mention =>
        state.characters.flatMap(other => other.id === character.id ? [] :
          other.mentions.filter(otherMention =>
            otherMention.startUtf16 === mention.startUtf16 &&
            otherMention.endUtf16 === mention.endUtf16 &&
            otherMention.quote === mention.quote
          )
        )
      );
      identityEvidence.push(...linkedMentions, ...conflictingIdentityEvidence);
      if (linkedMentions.length === 0 || conflictingIdentityEvidence.length > 0 ||
          resolveRuntime30NarrativeCharacterIdentityStatus(character) !== "confirmed") {
        unresolvedArgument = true;
        continue;
      }
      participantIds.add(participantId);
    }
    const participantRoles = new Set([
      "agent", "actor", "patient", "undergoer", "experiencer", "stimulus",
      "recipient", "beneficiary", "speaker", "addressee", "theme",
      "protagonist", "antagonist", "co-agent", "co-patient", "causer"
    ]);
    for (const argument of event.arguments ?? []) {
      // Adjunct roles such as location, time, instrument and manner must never
      // become character identities merely because their surface matches a name.
      if (!participantRoles.has(argument.role.normalize("NFKC").toLocaleLowerCase("en"))) continue;
      // Identity is linked by the exact source span, not by a repeated name
      // surface elsewhere in the story. Aliases alone never establish coreference.
      const matches = state.characters.flatMap(character => {
        const matchedMentions = character.mentions.filter(mention =>
          argument.evidence.some(span =>
            span.startUtf16 === mention.startUtf16 &&
            span.endUtf16 === mention.endUtf16 &&
            span.quote === mention.quote
          )
        );
        return matchedMentions.length > 0 ? [{character, mentions:matchedMentions}] : [];
      });
      if (matches.length === 0) {
        // A participant-role argument without an exact source-mentioned
        // character is unresolved. Omitting it would turn a partial list into
        // an apparently complete answer about who participated.
        unresolvedArgument = true;
        identityEvidence.push(...argument.evidence);
        continue;
      }
      if (matches.length > 1) {
        unresolvedArgument = true;
        identityEvidence.push(...argument.evidence, ...matches.flatMap(item => item.mentions));
        continue;
      }
      if (matches.length === 1) {
        const match = matches[0]!;
        if (resolveRuntime30NarrativeCharacterIdentityStatus(match.character) !== "confirmed") {
          unresolvedArgument = true;
          identityEvidence.push(...argument.evidence, ...match.mentions);
          continue;
        }
        participantIds.add(match.character.id);
        identityEvidence.push(...argument.evidence, ...match.mentions);
      }
    }
    if (unresolvedArgument) return Object.freeze({
      status: "ambiguous", answer: null, evidence: freezeEvidence(identityEvidence),
      explanation: "At least one participant link lacks an event-local source-grounded mention, is candidate-only or mention-only, or shares the exact mention span with another character identity; no unconfirmed identity is selected."
    });
    const participants = [...participantIds].map(id => state.characters.find(item => item.id === id)!).filter(Boolean);
    if (!participants.length) return Object.freeze({
      status: "unknown", answer: null, evidence: Object.freeze([]),
      explanation: "No supported participant identity is attached to this event."
    });
    return Object.freeze({
      status: "answered", answer: participants.map(item => item.id).join(", "),
      evidence: freezeEvidence(identityEvidence),
      explanation: "Participants combine explicit confirmed identity links with unique exact source-span matches; aliases and mention-only nodes cannot establish identity."
    });
  }
  if (question.kind === "character-trajectory") {
    const character = state.characters.find(item => item.id === question.characterId &&
      resolveRuntime30NarrativeCharacterIdentityStatus(item) === "confirmed");
    if (!character || !validId(question.characterId) ||
        (question.attribute !== undefined &&
          (typeof question.attribute !== "string" || !question.attribute.trim()))) {
      return Object.freeze({
        status: "unknown", answer: null, evidence: Object.freeze([]),
        explanation: "A character trajectory requires a confirmed character identity and, when supplied, a non-empty exact state attribute."
      });
    }
    const normalizeAttribute = (value: string): string =>
      value.normalize("NFKC").toLocaleLowerCase(state.languageTag);
    const targetAttribute = question.attribute === undefined
      ? undefined : normalizeAttribute(question.attribute);
    const matchingStates = state.states.filter(item =>
      item.characterId === question.characterId &&
      (targetAttribute === undefined || normalizeAttribute(item.attribute) === targetAttribute)
    );
    if (matchingStates.length === 0) return Object.freeze({
      status: "unknown", answer: null, evidence: Object.freeze([]),
      explanation: "No source-grounded state assertions are recorded for this character and requested attribute."
    });

    const eventById = new Map(state.events.map(item => [item.id, item]));
    const supportedEventIds = new Set(state.events
      .filter(item => item.status === "supported").map(item => item.id));
    const temporalAdjacency = buildNarrativeTemporalAdjacency(state.relations, supportedEventIds);
    const temporalConflictIssues = state.issues.filter(issue =>
      issue.code === "TEMPORAL_CYCLE" || issue.code === "TEMPORAL_INDEX_CONFLICT"
    );
    const temporalConflictSubjects = new Set(temporalConflictIssues.flatMap(issue => issue.subjectIds));
    // A complete conflict-free chronology is already an accredited total order.
    // Use its rank map instead of repeatedly searching the event array and
    // traversing the temporal graph for every pair of state assertions.
    const chronologicalPosition = state.chronologicalEventIds.length === state.events.length &&
      temporalConflictIssues.length === 0
      ? new Map(state.chronologicalEventIds.map((id,index) => [id,index] as const))
      : undefined;
    const compareTrajectoryEventOrder = (leftId: string,rightId: string): number | null => {
      if (chronologicalPosition !== undefined) {
        const left = chronologicalPosition.get(leftId);
        const right = chronologicalPosition.get(rightId);
        if (left === undefined || right === undefined) return null;
        return Math.sign(left-right);
      }
      return compareNarrativeEventOrder(leftId,rightId,state.events,temporalAdjacency);
    };
    const pendingStates: NarrativeCharacterState[] = [];
    const supportedStates: NarrativeCharacterState[] = [];

    for (const assertion of matchingStates) {
      const assertionEvent = eventById.get(assertion.atEventId);
      if (!assertionEvent) continue;
      const order = compareTrajectoryEventOrder(assertion.atEventId,event.id);
      const hasTemporalConflict = temporalConflictSubjects.has(event.id) ||
        temporalConflictSubjects.has(assertion.atEventId);
      if (hasTemporalConflict) {
        const involved = new Set(temporalConflictIssues.filter(issue =>
          issue.subjectIds.includes(event.id) || issue.subjectIds.includes(assertion.atEventId)
        ).flatMap(issue => issue.subjectIds));
        const relatedEvidence = state.events.filter(item => involved.has(item.id))
          .flatMap(item => item.evidence);
        const relationEvidence = state.relations.filter(item =>
          item.status === "supported" &&
          involved.has(item.from) && involved.has(item.to) &&
          (item.kind === "before" || item.kind === "after")
        ).flatMap(item => item.evidence);
        return Object.freeze({
          status: "ambiguous", answer: null,
          evidence: freezeEvidence([
            event.evidence,
            assertion.evidence,
            assertionEvent.evidence,
            relatedEvidence,
            relationEvidence,
          ].flat()),
          explanation: "A supported temporal cycle or index conflict affects this character trajectory; the runtime retains the competing evidence instead of choosing a state order."
        });
      }
      if (assertionEvent.status !== "supported" || assertion.status !== "supported") {
        // A candidate future state can change the trajectory if its temporal
        // position is unresolved, so it remains an explicit open hypothesis.
        if (order !== 1) pendingStates.push(assertion);
        continue;
      }
      if (order === null) {
        return Object.freeze({
          status: "unknown", answer: null,
          evidence: freezeEvidence([
            ...event.evidence,
            ...matchingStates.flatMap(item => [
              ...item.evidence,
              ...(eventById.get(item.atEventId)?.evidence ?? []),
            ]),
          ]),
          explanation: "A relevant character-state assertion is temporally incomparable with the requested event using supported chronology. Evidence for every relevant state assertion and its event is retained; the trajectory is withheld rather than ordered by input position."
        });
      }
      if (order <= 0) supportedStates.push(assertion);
    }

    if (pendingStates.length > 0) {
      const pendingEvents = pendingStates.flatMap(assertion => {
        const related = eventById.get(assertion.atEventId);
        return related ? related.evidence : [];
      });
      return Object.freeze({
        status: "ambiguous", answer: null,
        evidence: freezeEvidence([
          ...event.evidence,
          ...pendingStates.flatMap(item => item.evidence),
          ...pendingEvents,
        ]),
        explanation: "Candidate, disputed or event-unconfirmed character-state changes may alter this trajectory. Their evidence is preserved, but they are not promoted to confirmed goals, beliefs, relationships or other character facts."
      });
    }
    if (supportedStates.length === 0) return Object.freeze({
      status: "unknown", answer: null, evidence: Object.freeze([]),
      explanation: "No supported character-state assertions are established at or before the requested event."
    });

    const byAttribute = new Map<string, NarrativeCharacterState[]>();
    for (const assertion of supportedStates) {
      const key = normalizeAttribute(assertion.attribute);
      const group = byAttribute.get(key) ?? [];
      group.push(assertion);
      byAttribute.set(key, group);
    }
    const trajectoryLines: string[] = [];
    const trajectoryEvidence: NarrativeEvidenceSpan[] = [...event.evidence];

    for (const [attribute, assertions] of byAttribute) {
      // First collapse identical repeated assertions at one event; conflicting
      // values at the same narrative point are not silently selected.
      const byEvent = new Map<string, NarrativeCharacterState[]>();
      for (const assertion of assertions) {
        const group = byEvent.get(assertion.atEventId) ?? [];
        group.push(assertion);
        byEvent.set(assertion.atEventId, group);
      }
      const eventAssertions: NarrativeCharacterState[] = [];
      for (const [eventId, group] of byEvent) {
        const values = new Set(group.map(item => item.value));
        if (values.size > 1) {
          return Object.freeze({
            status: "ambiguous", answer: null,
            evidence: freezeEvidence([
              ...event.evidence,
              ...group.flatMap(item => item.evidence),
              ...(eventById.get(eventId)?.evidence ?? []),
            ]),
            explanation: "Conflicting supported values for one character attribute occur at the same narrative event; no trajectory is selected."
          });
        }
        eventAssertions.push(group[0]!);
        trajectoryEvidence.push(...group.flatMap(item => item.evidence));
      }
      for (let left = 0; left < eventAssertions.length; left++) {
        for (let right = left + 1; right < eventAssertions.length; right++) {
          const order = compareNarrativeEventOrder(
            eventAssertions[left]!.atEventId,
            eventAssertions[right]!.atEventId,
            state.events,
            temporalAdjacency
          );
          if (order === null) {
            const leftState = eventAssertions[left]!;
            const rightState = eventAssertions[right]!;
            return Object.freeze({
              status: "unknown", answer: null,
              evidence: freezeEvidence([
                ...event.evidence,
                ...leftState.evidence,
                ...rightState.evidence,
                ...(eventById.get(leftState.atEventId)?.evidence ?? []),
                ...(eventById.get(rightState.atEventId)?.evidence ?? []),
              ]),
              explanation: "Two supported changes to the same character attribute are temporally incomparable. A coherent trajectory cannot be reconstructed from the available ordering evidence."
            });
          }
        }
      }
      eventAssertions.sort((left, right) =>
        compareNarrativeEventOrder(left.atEventId, right.atEventId, state.events, temporalAdjacency) ?? 0
      );
      const parts: string[] = [];
      for (let index = 0; index < eventAssertions.length; index++) {
        const assertion = eventAssertions[index]!;
        const stateEvent = eventById.get(assertion.atEventId)!;
        parts.push(assertion.value + " (at " + stateEvent.predicate + ")");
        if (index > 0) {
          const previous = eventAssertions[index - 1]!;
          const orderPath = findTemporalRelationPath(previous.atEventId, assertion.atEventId, temporalAdjacency);
          if (orderPath) trajectoryEvidence.push(...orderPath.flatMap(item => item.evidence));
        }
      }
      const last = eventAssertions[eventAssertions.length - 1]!;
      const pathToTarget = findTemporalRelationPath(last.atEventId, event.id, temporalAdjacency);
      if (pathToTarget) trajectoryEvidence.push(...pathToTarget.flatMap(item => item.evidence));
      trajectoryLines.push(attribute + ": " + parts.join(" → "));
    }
    return Object.freeze({
      status: "answered",
      answer: character.id + " — " + trajectoryLines.join("; "),
      evidence: freezeEvidence(trajectoryEvidence),
      explanation: "The trajectory contains only source-grounded supported state assertions whose events can be ordered against one another and the requested story point. Attribute values such as goals, beliefs, trust or role are reported as recorded assertions, not inferred mental states."
    });
  }
  if (question.kind === "character-state") {
    const targetCharacterIds = question.characterId
      ? [question.characterId]
      : event.participants;
    if (targetCharacterIds.length === 0 || targetCharacterIds.some(id =>
      !state.characters.some(character => character.id === id &&
        resolveRuntime30NarrativeCharacterIdentityStatus(character) === "confirmed")
    )) return Object.freeze({
      status: "unknown", answer: null, evidence: Object.freeze([]),
      explanation: "A character-state question requires an explicitly confirmed identity or supported event participant; a mention-only node is insufficient."
    });
    const eventById = new Map(state.events.map(item => [item.id, item] as const));
    const relevantStateAssertions = state.states.filter(item =>
      targetCharacterIds.includes(item.characterId)
    );
    const supportedEventIds = new Set(state.events
      .filter(item=>item.status==="supported").map(item=>item.id));
    const temporalAdjacency = buildNarrativeTemporalAdjacency(state.relations,supportedEventIds);
    const temporalReverseAdjacency = reverseNarrativeTemporalAdjacency(temporalAdjacency);
    // One forward and one reverse traversal from the query event establish
    // reachability for every assertion-to-query comparison in this request.
    const reachableAfterTarget = collectNarrativeTemporalReachability(event.id,temporalAdjacency);
    const reachableBeforeTarget = collectNarrativeTemporalReachability(event.id,temporalReverseAdjacency);
    const compareEventToTarget = (candidateId: string): number | null => {
      if (candidateId === event.id) return 0;
      const candidate = eventById.get(candidateId);
      if (!candidate) return null;
      const candidateBeforeTarget = reachableBeforeTarget.has(candidateId);
      const targetBeforeCandidate = reachableAfterTarget.has(candidateId);
      if (candidateBeforeTarget && targetBeforeCandidate) return null;
      if (candidate.timeIndex !== undefined && event.timeIndex !== undefined) {
        const indexedOrder = Math.sign(candidate.timeIndex - event.timeIndex);
        if ((candidateBeforeTarget && indexedOrder > 0) ||
            (targetBeforeCandidate && indexedOrder < 0) ||
            (indexedOrder === 0 && (candidateBeforeTarget || targetBeforeCandidate))) return null;
        if (indexedOrder !== 0) return indexedOrder;
      }
      if (candidateBeforeTarget) return -1;
      if (targetBeforeCandidate) return 1;
      return null;
    };
    const pathToQuery = (from: string): readonly NarrativeRelation[] | null => {
      if (!reachableBeforeTarget.has(from)) return null;
      const path: NarrativeRelation[] = [];
      const seen = new Set<string>([from]);
      let cursor = from;
      while (cursor !== event.id) {
        const step = reachableBeforeTarget.get(cursor);
        if (!step || seen.has(step.previous)) return null;
        path.push(step.relation);
        cursor = step.previous;
      }
      return Object.freeze(path);
    };
    // Keep pairwise state-comparison traversals bounded: retaining one full
    // reachability map per historical state event could grow quadratically.
    const MAX_TEMPORAL_REACHABILITY_CACHE_ENTRIES = 4;
    const reachabilityCache = new Map<string,ReadonlyMap<string,NarrativeTemporalReachabilityStep>>([
      [event.id,reachableAfterTarget],
    ]);
    const reachableFrom = (start: string) => {
      const cached = reachabilityCache.get(start);
      if (cached) {
        // Refresh insertion order so the active comparison pair stays cached.
        reachabilityCache.delete(start);
        reachabilityCache.set(start,cached);
        return cached;
      }
      const collected = collectNarrativeTemporalReachability(start,temporalAdjacency);
      reachabilityCache.set(start,collected);
      while (reachabilityCache.size > MAX_TEMPORAL_REACHABILITY_CACHE_ENTRIES) {
        const oldest = reachabilityCache.keys().next().value;
        if (oldest === undefined) break;
        reachabilityCache.delete(oldest);
      }
      return collected;
    };
    const compareCachedEvents = (leftId: string,rightId: string): number | null => {
      if (leftId === rightId) return 0;
      const left = eventById.get(leftId);
      const right = eventById.get(rightId);
      if (!left || !right) return null;
      const leftBeforeRight = reachableFrom(leftId).has(rightId);
      const rightBeforeLeft = reachableFrom(rightId).has(leftId);
      if (leftBeforeRight && rightBeforeLeft) return null;
      if (left.timeIndex !== undefined && right.timeIndex !== undefined) {
        const indexedOrder = Math.sign(left.timeIndex - right.timeIndex);
        if ((leftBeforeRight && indexedOrder > 0) ||
            (rightBeforeLeft && indexedOrder < 0) ||
            (indexedOrder === 0 && (leftBeforeRight || rightBeforeLeft))) return null;
        if (indexedOrder !== 0) return indexedOrder;
      }
      if (leftBeforeRight) return -1;
      if (rightBeforeLeft) return 1;
      return null;
    };
    const pathFromCache = (
      from: string,
      to: string,
      cache: ReadonlyMap<string,NarrativeTemporalReachabilityStep>,
    ): readonly NarrativeRelation[] | null => {
      if (!cache.has(to)) return null;
      const path: NarrativeRelation[] = [];
      let cursor = to;
      const seen = new Set<string>([to]);
      while (cursor !== from) {
        const step = cache.get(cursor);
        if (!step || seen.has(step.previous)) return null;
        seen.add(step.previous);
        path.push(step.relation);
        cursor = step.previous;
      }
      return Object.freeze(path.reverse());
    };

    // Do not silently discard uncertain state evidence. A candidate/disputed/
    // unknown value, or an assertion anchored to an unconfirmed event, keeps
    // the answer open whenever it is not proven to occur after the query point.
    const pendingStateAssertions = relevantStateAssertions.filter(assertion => {
      const assertionEvent = eventById.get(assertion.atEventId);
      if (!assertionEvent) return false;
      const order = compareEventToTarget(assertion.atEventId);
      return (assertion.status !== "supported" || assertionEvent.status !== "supported") &&
        order !== 1;
    });
    if (pendingStateAssertions.length > 0) {
      return Object.freeze({
        status: "ambiguous", answer: null,
        evidence: freezeEvidence([
          ...event.evidence,
          ...pendingStateAssertions.flatMap(assertion => [
            ...assertion.evidence,
            ...(eventById.get(assertion.atEventId)?.evidence ?? []),
          ]),
        ]),
        explanation: "Candidate, disputed, unknown or event-unconfirmed character-state evidence may alter the requested state. It is preserved as an unresolved hypothesis; only assertions proven to occur after the requested event are excluded."
      });
    }

    const temporalConflicts = state.issues.filter(issue =>
      (issue.code === "TEMPORAL_CYCLE" || issue.code === "TEMPORAL_INDEX_CONFLICT") &&
      (issue.subjectIds.includes(event.id) || relevantStateAssertions.some(item =>
        issue.subjectIds.includes(item.atEventId)
      ))
    );
    if (temporalConflicts.length > 0) {
      const involved = new Set(temporalConflicts.flatMap(issue => issue.subjectIds));
      const affectedEvents = state.events.filter(item => involved.has(item.id));
      const affectedStates = relevantStateAssertions.filter(item => involved.has(item.atEventId));
      const conflictingRelations = state.relations.filter(relation =>
        relation.status === "supported" &&
        (relation.kind === "before" || relation.kind === "after") &&
        involved.has(relation.from) && involved.has(relation.to)
      );
      return Object.freeze({
        status: "ambiguous", answer: null,
        evidence: freezeEvidence([
          ...event.evidence,
          ...affectedEvents.flatMap(item => item.evidence),
          ...affectedStates.flatMap(item => item.evidence),
          ...conflictingRelations.flatMap(item => item.evidence),
        ]),
        explanation: "A supported temporal cycle or ordinal-index conflict affects the requested character state. The system retains the state, event and conflicting chronology evidence instead of choosing a latest value."
      });
    }
    const resolved: string[] = [];
    const stateEvidence: NarrativeEvidenceSpan[] = [...event.evidence];
    const normalizeStateAttribute = (value: string): string =>
      value.normalize("NFKC").toLocaleLowerCase(state.languageTag);
    for (const characterId of targetCharacterIds) {
      // Attribute labels are semantic keys, not display strings. Normalize
      // them exactly as character-trajectory does so case/compatibility
      // variants cannot evade same-attribute conflict detection.
      const latestByAttribute = new Map<string, NarrativeCharacterState>();
      for (const assertion of relevantStateAssertions.filter(item =>
        item.characterId === characterId && item.status === "supported" &&
        supportedEventIds.has(item.atEventId)
      )) {
        const assertionVsTarget = compareEventToTarget(assertion.atEventId);
        if (assertionVsTarget === null) return Object.freeze({
          status: "unknown", answer: null,
          evidence: freezeEvidence([
            ...event.evidence,
            ...assertion.evidence,
            ...(eventById.get(assertion.atEventId)?.evidence ?? []),
          ]),
          explanation: "A relevant state assertion cannot be ordered against the requested event using explicit timestamps or supported before/after evidence; its source evidence is retained without selecting it as the latest value."
        });
        if (assertionVsTarget > 0) continue;
        const assertionBeforeTarget = pathToQuery(assertion.atEventId);
        if (assertionBeforeTarget) {
          stateEvidence.push(...assertionBeforeTarget.flatMap(relation=>relation.evidence));
        }
        const attributeKey = normalizeStateAttribute(assertion.attribute);
        const current = latestByAttribute.get(attributeKey);
        if (!current) {
          latestByAttribute.set(attributeKey, assertion);
          continue;
        }
        const currentVsAssertion = compareCachedEvents(current.atEventId, assertion.atEventId);
        if (currentVsAssertion === null) return Object.freeze({
          status: "unknown", answer: null, evidence: Object.freeze([]),
          explanation: "Two relevant state assertions are temporally incomparable; the system will not choose a latest value."
        });
        const orderPath = currentVsAssertion < 0
          ? pathFromCache(current.atEventId,assertion.atEventId,reachableFrom(current.atEventId))
          : currentVsAssertion > 0
            ? pathFromCache(assertion.atEventId,current.atEventId,reachableFrom(assertion.atEventId))
            : null;
        if (orderPath) stateEvidence.push(...orderPath.flatMap(relation=>relation.evidence));
        if (currentVsAssertion < 0) {
          latestByAttribute.set(attributeKey, assertion);
        } else if (currentVsAssertion === 0 && current.value !== assertion.value) {
          return Object.freeze({
            status: "ambiguous", answer: null,
            evidence: freezeEvidence([...current.evidence, ...assertion.evidence]),
            explanation: "Conflicting supported values exist for the same character attribute at the same latest narrative point."
          });
        }
      }
      for (const selected of latestByAttribute.values()) {
        resolved.push(characterId + ": " + selected.attribute + "=" + selected.value);
        stateEvidence.push(...selected.evidence);
      }
    }
    if (resolved.length === 0) return Object.freeze({
      status: "unknown", answer: null, evidence: Object.freeze([]),
      explanation: "No supported character-state assertion is available at or before the requested event."
    });
    return Object.freeze({
      status: "answered", answer: resolved.join("; "),
      evidence: freezeEvidence(stateEvidence),
      explanation: "The latest supported state assertions at or before the requested event are returned using the story's resolved chronology."
    });
  }
  if (question.kind === "when") {
    const temporalConflict = state.issues.find(issue =>
      (issue.code === "TEMPORAL_CYCLE" || issue.code === "TEMPORAL_INDEX_CONFLICT") &&
      issue.subjectIds.includes(event.id)
    );
    if (temporalConflict) {
      const involved = new Set(temporalConflict.subjectIds);
      const conflictingRelations = state.relations.filter(relation =>
        relation.status === "supported" &&
        (relation.kind === "before" || relation.kind === "after") &&
        involved.has(relation.from) && involved.has(relation.to)
      );
      const involvedEvents = state.events.filter(item => involved.has(item.id));
      return Object.freeze({
        status: "ambiguous", answer: null,
        evidence: freezeEvidence([
          ...event.evidence,
          ...involvedEvents.flatMap(item => item.evidence),
          ...conflictingRelations.flatMap(item => item.evidence)
        ]),
        explanation: temporalConflict.code === "TEMPORAL_CYCLE"
          ? "A supported temporal cycle involves this event; its position cannot be reported as a resolved time."
          : "An explicit temporal relation conflicts with the supplied sequence indices; the system retains both evidence sources instead of selecting one."
      });
    }

    const supportedEventIds = new Set(state.events
      .filter(item=>item.status==="supported").map(item=>item.id));
    const temporalAdjacency = buildNarrativeTemporalAdjacency(state.relations,supportedEventIds);
    const reverseAdjacency = reverseNarrativeTemporalAdjacency(temporalAdjacency);
    // Two shared traversals replace one path search per event and pairwise
    // reachability searches during nearest-neighbor filtering.
    const ancestorPaths = collectNarrativeTemporalReachability(event.id,reverseAdjacency);
    const descendantPaths = collectNarrativeTemporalReachability(event.id,temporalAdjacency);
    const ancestors = new Set(ancestorPaths.keys());
    const descendants = new Set(descendantPaths.keys());
    const temporalEdges = state.relations
      .filter(relation => relation.status === "supported" &&
        (relation.kind === "before" || relation.kind === "after"))
      .map(relation => relation.kind === "before" ? relation : {
        ...relation,from:relation.to,to:relation.from,kind:"before" as const
      });

    const precedingUnits = groupNarrativeTemporalComponents(ancestors,temporalEdges);
    const followingUnits = groupNarrativeTemporalComponents(descendants,temporalEdges);
    // In the ancestor subgraph, the nearest predecessors are maximal SCC units:
    // no member may lead to a different reachable ancestor component.
    const nearestPreceding = precedingUnits.units
      .map((unit,unitIndex)=>({unit,unitIndex}))
      .filter(({unit,unitIndex})=>!unit.some(id=>
        (temporalAdjacency.get(id)??[]).some(edge=>
          ancestors.has(edge.to) && precedingUnits.unitByEvent.get(edge.to)!==unitIndex
        )
      ));
    // In the descendant subgraph, the nearest successors are minimal SCC units.
    const nearestFollowing = followingUnits.units
      .map((unit,unitIndex)=>({unit,unitIndex}))
      .filter(({unit,unitIndex})=>!unit.some(id=>
        (reverseAdjacency.get(id)??[]).some(edge=>
          descendants.has(edge.to) && followingUnits.unitByEvent.get(edge.to)!==unitIndex
        )
      ));

    const eventById = new Map(state.events.map(item=>[item.id,item] as const));
    const describeUnit = (unit: readonly string[]): string => {
      const predicates = unit.map(id=>eventById.get(id)?.predicate ?? id);
      return unit.length > 1
        ? "unresolved temporal component (" + predicates.join("; ") + ")"
        : predicates[0] ?? unit[0] ?? "unknown event";
    };
    const temporalContextRelations = state.relations.filter(relation =>
      relation.status === "supported" && relation.kind === "temporal-context" &&
      supportedEventIds.has(relation.from) && supportedEventIds.has(relation.to) &&
      (relation.from === event.id || relation.to === event.id)
    );
    const temporalContextEventIds = temporalContextRelations.map(relation =>
      relation.from === event.id ? relation.to : relation.from
    );
    const positions = [
      ...nearestPreceding.map(item=>"after "+describeUnit(item.unit)),
      ...nearestFollowing.map(item=>"before "+describeUnit(item.unit)),
      ...temporalContextEventIds.map(id=>
        "in a reviewed temporal construction with "+
        (eventById.get(id)?.predicate ?? id)+" (relative order unspecified)"
      ),
    ];
    const precedingTargets = nearestPreceding.flatMap(item=>item.unit);
    const followingTargets = nearestFollowing.flatMap(item=>item.unit);
    const pathRelationsById = new Map<string,NarrativeRelation>();
    for (const relation of [
      ...collectTemporalPathRelationsForTargets(event.id,precedingTargets,ancestorPaths),
      ...collectTemporalPathRelationsForTargets(event.id,followingTargets,descendantPaths)
    ]) pathRelationsById.set(relation.id,relation);
    const nearestCycleEventIds = new Set([
      ...nearestPreceding.filter(item=>item.unit.length>1).flatMap(item=>item.unit),
      ...nearestFollowing.filter(item=>item.unit.length>1).flatMap(item=>item.unit)
    ]);
    // A cyclic unit is reported as unresolved only when its internal edges are
    // included in the evidence returned to the caller, alongside its exit path.
    for (const relation of state.relations) {
      if (relation.status === "supported" &&
          (relation.kind === "before" || relation.kind === "after") &&
          nearestCycleEventIds.has(relation.from) && nearestCycleEventIds.has(relation.to)) {
        pathRelationsById.set(relation.id,relation);
      }
    }
    const pathRelations = [...pathRelationsById.values()];
    const nearestEventIds = [
      ...nearestPreceding.flatMap(item=>item.unit),
      ...nearestFollowing.flatMap(item=>item.unit)
    ];
    const evidence = freezeEvidence([
      ...event.evidence,
      ...nearestEventIds.flatMap(id=>eventById.get(id)?.evidence??[]),
      ...temporalContextEventIds.flatMap(id=>eventById.get(id)?.evidence??[]),
      ...pathRelations.flatMap(relation=>relation.evidence),
      ...temporalContextRelations.flatMap(relation=>relation.evidence)
    ]);
    if (positions.length === 0) {
      const pendingTemporalRelations = pendingRelations.filter(relation =>
        relation.kind === "before" || relation.kind === "after" || relation.kind === "temporal-context"
      );
      if (pendingTemporalRelations.length > 0) {
        const counterpartIds = pendingTemporalRelations.map(relation =>
          relation.from === event.id ? relation.to : relation.from
        );
        const counterpartEvidence = counterpartIds.flatMap(id =>
          eventById.get(id)?.evidence ?? []
        );
        return Object.freeze({
          status: "ambiguous", answer: null,
          evidence: freezeEvidence([
            ...event.evidence,
            ...pendingTemporalRelations.flatMap(relation => relation.evidence),
            ...counterpartEvidence
          ]),
          explanation: "Candidate or disputed temporal relations involve this event, but they are not confirmed ordering facts; the related events and source spans are retained without choosing a chronology."
        });
      }
    }
    if (positions.length > 0) return Object.freeze({
      status: "answered",
      answer: positions.join("; "),
      evidence,
      explanation: "The event's temporal description combines supported before/after paths with reviewed temporal-clause context. Multiple preceding or following events are compatible constraints, not competing dates; cyclic groups remain unresolved blocks, and temporal-context links never imply a direction. This is narrative order, not a clock time or calendar date."
    });
    if (event.timeIndex === undefined) return Object.freeze({
      status: "unknown", answer: null, evidence: Object.freeze([]),
      explanation: "No explicit timestamp or supported before/after relation is available; narrative order remains unknown."
    });
    return Object.freeze({
      status: "answered", answer: "sequence index " + String(event.timeIndex),
      evidence: freezeEvidence(event.evidence),
      explanation: "Only an ordinal sequence index is available. It does not establish a clock time or calendar date."
    });
  }
  return Object.freeze({
    status: "answered",
    answer: event.arguments?.length
      ? event.predicate + " — " + event.arguments.map(argument => argument.role + ": " + argument.text).join("; ")
      : event.predicate,
    evidence: freezeEvidence([
      ...event.evidence,
      ...(event.arguments ?? []).flatMap(argument => argument.evidence)
    ]),
    explanation: event.arguments?.length
      ? "The predicate and semantic-role arguments are returned with source-grounded spans; role labels do not imply character identity."
      : "The event predicate is returned with its supporting source spans."
  });
}
