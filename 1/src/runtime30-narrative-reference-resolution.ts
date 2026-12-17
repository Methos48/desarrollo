/**
 * RUNTIME-30 — conservative evidence-based narrative reference candidates.
 *
 * It retains reviewed morphology readings, compares pronoun agreement against
 * source-grounded participant mentions, and reports candidate/ambiguous/
 * unresolved links. It never upgrades a candidate reference to an identity fact.
 */
import type {
  NarrativeEvidenceSpan,
  NarrativeEventArgument,
  NarrativeStoryState,
} from "./runtime30-narrative-state.js";

export type Runtime30NarrativeReferenceStatus = "candidate" | "ambiguous" | "unresolved";
export type Runtime30NarrativeReferenceDirection = "anaphoric" | "cataphoric" | "none";

export interface Runtime30NarrativeReferenceMention {
  readonly eventId: string;
  readonly argumentIndex: number;
  readonly text: string;
  readonly upos: string;
  readonly role: string;
  readonly startUtf16: number;
  readonly endUtf16: number;
}

export interface Runtime30NarrativeReferenceAntecedent {
  readonly mention: Runtime30NarrativeReferenceMention;
  readonly sharedFeatures: readonly {
    readonly feature: string;
    readonly values: readonly string[];
  }[];
  readonly evidence: readonly NarrativeEvidenceSpan[];
}

export interface Runtime30NarrativeReferenceCandidate {
  readonly id: string;
  readonly status: Runtime30NarrativeReferenceStatus;
  readonly direction: Runtime30NarrativeReferenceDirection;
  readonly expression: Runtime30NarrativeReferenceMention;
  readonly antecedents: readonly Runtime30NarrativeReferenceAntecedent[];
  readonly evidence: readonly NarrativeEvidenceSpan[];
  readonly explanation: string;
}

export interface Runtime30NarrativeReferenceResolution {
  readonly schema: "runtime30-narrative-reference-candidates-v1";
  readonly languageTag: string;
  readonly referenceCount: number;
  readonly uniquelyCandidateCount: number;
  readonly ambiguousCount: number;
  readonly unresolvedCount: number;
  readonly candidates: readonly Runtime30NarrativeReferenceCandidate[];
}

const PARTICIPANT_ROLES = new Set([
  "agent", "actor", "patient", "undergoer", "experiencer", "stimulus",
  "recipient", "beneficiary", "speaker", "addressee", "theme",
  "protagonist", "antagonist", "co-agent", "co-patient"
]);
const ANTECEDENT_UPOS = new Set(["PROPN", "NOUN"]);
const AGREEMENT_FEATURES = ["Person", "Number", "Gender", "Animacy"] as const;

interface MentionWithArgument {
  readonly mention: Runtime30NarrativeReferenceMention;
  readonly argument: NarrativeEventArgument;
  readonly evidence: readonly NarrativeEvidenceSpan[];
}

function featureReadings(argument: NarrativeEventArgument): readonly Readonly<Record<string, readonly string[]>>[] {
  return (argument.morphologyAnalyses ?? []).map(item => item.features);
}

function compatibleReadings(
  pronoun: NarrativeEventArgument,
  antecedent: NarrativeEventArgument,
): { compatible: boolean; shared: readonly { feature: string; values: readonly string[] }[] } {
  const pronounReadings = featureReadings(pronoun);
  const antecedentReadings = featureReadings(antecedent);
  if (pronounReadings.length === 0 || antecedentReadings.length === 0) {
    return { compatible: true, shared: Object.freeze([]) };
  }
  const possible: { feature: string; values: readonly string[] }[][] = [];
  let foundCompatiblePair = false;
  for (const left of pronounReadings) {
    for (const right of antecedentReadings) {
      let conflict = false;
      const shared: { feature: string; values: readonly string[] }[] = [];
      for (const feature of AGREEMENT_FEATURES) {
        const leftValues = left[feature];
        const rightValues = right[feature];
        if (!leftValues || leftValues.length === 0 || !rightValues || rightValues.length === 0) continue;
        const rightSet = new Set(rightValues);
        const intersection = [...new Set(leftValues.filter(value => rightSet.has(value)))];
        if (intersection.length === 0) {
          conflict = true;
          break;
        }
        shared.push({ feature, values: Object.freeze(intersection) });
      }
      if (!conflict) {
        foundCompatiblePair = true;
        possible.push(shared);
      }
    }
  }
  if (!foundCompatiblePair) return { compatible: false, shared: Object.freeze([]) };
  const common = new Map<string, Set<string>>();
  const allFeatures = new Set(possible.flatMap(items => items.map(item => item.feature)));
  for (const feature of allFeatures) {
    const values = possible.map(items => new Set(items.find(item => item.feature === feature)?.values ?? []));
    const intersection = [...(values[0] ?? new Set<string>())].filter(value =>
      values.every(set => set.has(value))
    );
    if (intersection.length > 0) common.set(feature, new Set(intersection));
  }
  return {
    compatible: true,
    shared: Object.freeze([...common.entries()].map(([feature, values]) => Object.freeze({
      feature, values: Object.freeze([...values])
    })))
  };
}

function collectMentions(state: NarrativeStoryState): MentionWithArgument[] {
  const output: MentionWithArgument[] = [];
  for (const event of state.events) {
    if (event.status === "disputed" || event.status === "unknown") continue;
    for (let argumentIndex = 0; argumentIndex < (event.arguments ?? []).length; argumentIndex++) {
      const argument = event.arguments![argumentIndex]!;
      const role = argument.role.normalize("NFKC").toLocaleLowerCase(state.languageTag);
      if (!PARTICIPANT_ROLES.has(role) || !argument.upos) continue;
      const evidence = [...argument.evidence].sort((left, right) => left.startUtf16 - right.startUtf16);
      const span = evidence[0];
      if (!span) continue;
      output.push({
        mention: Object.freeze({
          eventId: event.id,
          argumentIndex,
          text: argument.text,
          upos: argument.upos,
          role,
          startUtf16: span.startUtf16,
          endUtf16: span.endUtf16
        }),
        argument,
        evidence: Object.freeze(evidence)
      });
    }
  }
  return output.sort((left, right) =>
    left.mention.startUtf16 - right.mention.startUtf16 ||
    left.mention.endUtf16 - right.mention.endUtf16 ||
    left.mention.eventId.localeCompare(right.mention.eventId) ||
    left.mention.argumentIndex - right.mention.argumentIndex
  );
}

function resolveOne(
  target: MentionWithArgument,
  mentions: readonly MentionWithArgument[],
): Runtime30NarrativeReferenceCandidate {
  const prior = mentions.filter(item =>
    item.mention.eventId !== target.mention.eventId &&
    ANTECEDENT_UPOS.has(item.mention.upos) &&
    item.mention.startUtf16 < target.mention.startUtf16
  );
  const later = mentions.filter(item =>
    item.mention.eventId !== target.mention.eventId &&
    ANTECEDENT_UPOS.has(item.mention.upos) &&
    item.mention.startUtf16 > target.mention.startUtf16
  );
  const toAntecedents = (pool: readonly MentionWithArgument[]) => pool.flatMap(item => {
    const match = compatibleReadings(target.argument, item.argument);
    if (!match.compatible) return [];
    return [{
      mention: item.mention,
      sharedFeatures: match.shared,
      evidence: item.evidence
    }];
  });
  let direction: Runtime30NarrativeReferenceDirection = "none";
  let antecedents = toAntecedents(prior);
  if (antecedents.length > 0) {
    direction = "anaphoric";
  } else {
    antecedents = toAntecedents(later);
    if (antecedents.length > 0) direction = "cataphoric";
  }
  const status: Runtime30NarrativeReferenceStatus = antecedents.length === 1
    ? "candidate"
    : antecedents.length > 1 ? "ambiguous" : "unresolved";
  const evidence = Object.freeze([
    ...target.evidence,
    ...antecedents.flatMap(item => item.evidence)
  ]);
  let explanation: string;
  if (target.argument.morphologyStatus === "conflict") {
    explanation = "The pronoun has conflicting morphology analyses; candidate links are retained but no antecedent is selected as an identity.";
  } else if (status === "candidate") {
    const shared = antecedents[0]!.sharedFeatures;
    explanation = shared.length > 0
      ? "One source-grounded prior/following participant mention is morphologically compatible; this remains a candidate, not a confirmed identity."
      : "One source-grounded prior/following participant mention remains possible, but morphology supplies no discriminating agreement; this remains a candidate.";
  } else if (status === "ambiguous") {
    explanation = "Multiple source-grounded participant mentions are morphologically compatible; no antecedent is selected.";
  } else {
    explanation = "No source-grounded nominal participant mention is morphologically compatible or available in this story graph.";
  }
  return Object.freeze({
    id: "reference:" + target.mention.eventId + ":argument:" + target.mention.argumentIndex,
    status,
    direction,
    expression: target.mention,
    antecedents: Object.freeze(antecedents.map(item => Object.freeze({
      ...item,
      sharedFeatures: Object.freeze(item.sharedFeatures.map(feature => Object.freeze({
        ...feature, values: Object.freeze([...feature.values])
      }))),
      evidence: Object.freeze([...item.evidence])
    }))),
    evidence: Object.freeze(evidence),
    explanation
  });
}

/**
 * Resolves only explicit PRON arguments against source-grounded nominal
 * participant mentions. Unique results remain provisional identity candidates.
 */
export function resolveRuntime30NarrativeReferences(
  state: NarrativeStoryState,
): Runtime30NarrativeReferenceResolution {
  if (!state || state.schema !== "runtime30-evidence-narrative-v1" ||
      !Array.isArray(state.events) || typeof state.languageTag !== "string") {
    throw new TypeError("Narrative reference resolution requires a validated story state.");
  }
  const mentions = collectMentions(state);
  const candidates = mentions
    .filter(item => item.mention.upos === "PRON")
    .map(item => resolveOne(item, mentions));
  return Object.freeze({
    schema: "runtime30-narrative-reference-candidates-v1",
    languageTag: state.languageTag,
    referenceCount: candidates.length,
    uniquelyCandidateCount: candidates.filter(item => item.status === "candidate").length,
    ambiguousCount: candidates.filter(item => item.status === "ambiguous").length,
    unresolvedCount: candidates.filter(item => item.status === "unresolved").length,
    candidates: Object.freeze(candidates)
  });
}
