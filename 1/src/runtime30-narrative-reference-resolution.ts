/**
 * RUNTIME-30 — conservative evidence-based narrative reference candidates.
 *
 * It retains reviewed morphology readings, compares pronoun agreement against
 * source-grounded participant mentions, and reports candidate/ambiguous/
 * unresolved links. It never upgrades a candidate reference to an identity fact.
 */
import { resolveRuntime30NarrativeCharacterIdentityStatus } from "./runtime30-narrative-state.js";
import type {
  NarrativeEvidenceSpan,
  NarrativeCharacterIdentityStatus,
  NarrativeEventArgument,
  NarrativeStoryState,
} from "./runtime30-narrative-state.js";

export type Runtime30NarrativeReferenceStatus = "candidate" | "ambiguous" | "unresolved";
export type Runtime30NarrativeReferenceDirection = "anaphoric" | "cataphoric" | "none";
export type Runtime30NarrativeReferenceKind = "pronoun" | "repeated-name";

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
  /** Whether the source-grounded mention occurs in the same event or another event. */
  readonly scope: "same-event" | "cross-event";
  /** Character IDs are attached only when an exact source span is already registered. */
  readonly characterIds: readonly string[];
  readonly characterIdentityStatus: "unlinked" | "unique" | "ambiguous";
  readonly characterEvidenceStatus: "unlinked" | "mention-only" | "candidate" | "confirmed" | "mixed";
  readonly sharedFeatures: readonly {
    readonly feature: string;
    readonly values: readonly string[];
  }[];
  readonly evidence: readonly NarrativeEvidenceSpan[];
}

export interface Runtime30NarrativeReferenceCandidate {
  readonly id: string;
  readonly kind: Runtime30NarrativeReferenceKind;
  readonly status: Runtime30NarrativeReferenceStatus;
  readonly direction: Runtime30NarrativeReferenceDirection;
  readonly expression: Runtime30NarrativeReferenceMention;
  readonly antecedents: readonly Runtime30NarrativeReferenceAntecedent[];
  /** Union of character IDs grounded at the candidate antecedent spans; never a confirmed identity fact. */
  readonly candidateCharacterIds: readonly string[];
  readonly candidateCharacterIdentityStatus: "unlinked" | "unique-candidate" | "ambiguous";
  readonly candidateCharacterEvidenceStatus: "unlinked" | "mention-only" | "candidate" | "confirmed" | "mixed";
  readonly evidence: readonly NarrativeEvidenceSpan[];
  readonly explanation: string;
}

export interface Runtime30NarrativeReferenceResolution {
  readonly schema: "runtime30-narrative-reference-candidates-v5";
  readonly languageTag: string;
  readonly referenceCount: number;
  readonly pronounReferenceCount: number;
  readonly repeatedNameCandidateCount: number;
  readonly uniquelyCandidateCount: number;
  readonly ambiguousCount: number;
  readonly unresolvedCount: number;
  readonly candidates: readonly Runtime30NarrativeReferenceCandidate[];
}

const PARTICIPANT_ROLES = new Set([
  "agent", "actor", "patient", "undergoer", "experiencer", "stimulus",
  "recipient", "beneficiary", "speaker", "addressee", "theme",
  "protagonist", "antagonist", "co-agent", "co-patient", "causer"
]);
const ANTECEDENT_UPOS = new Set(["PROPN", "NOUN"]);
const REFLEXIVE_SUBJECT_ROLES = new Set([
  "agent", "actor", "co-agent", "experiencer", "speaker", "causer", "protagonist"
]);
const AGREEMENT_FEATURES = ["Person", "Number", "Gender", "Animacy"] as const;
// Two distinct prior spans are sufficient to keep a repeated-name link ambiguous.
const MAX_REPEATED_NAME_ANTECEDENTS = 2;

interface MentionWithArgument {
  readonly mention: Runtime30NarrativeReferenceMention;
  readonly argument: NarrativeEventArgument;
  readonly evidence: readonly NarrativeEvidenceSpan[];
  readonly characterIds: readonly string[];
  readonly characterEvidence: readonly NarrativeEvidenceSpan[];
  readonly characterEvidenceStatus: "unlinked" | "mention-only" | "candidate" | "confirmed" | "mixed";
}

function morphologyIsUncertain(argument: NarrativeEventArgument): boolean {
  return argument.morphologyStatus === "ambiguous" ||
    argument.morphologyStatus === "conflict" ||
    argument.morphologyStatus === "unmatched";
}

/** Only an explicitly confirmed reading may eliminate a possible antecedent. */
function featureReadings(argument: NarrativeEventArgument): readonly Readonly<Record<string, readonly string[]>>[] {
  if (argument.morphologyStatus !== "confirmed") return Object.freeze([]);
  return (argument.morphologyAnalyses ?? []).map(item => item.features);
}

interface Runtime30ReflexiveResolution {
  readonly confirmed: boolean;
  readonly plural: boolean;
  readonly uncertain: boolean;
}

/**
 * Reflexive restrictions are applied only when reviewed morphology explicitly
 * contains Reflex=Yes. If readings disagree, retain only local candidates and
 * keep the result ambiguous; plural reflexives require a group node we do not
 * currently model.
 */
function resolveReflexivePronoun(argument: NarrativeEventArgument): Runtime30ReflexiveResolution | undefined {
  if (argument.upos !== "PRON") return undefined;
  const readings = (argument.morphologyAnalyses ?? []).map(item => item.features);
  if (readings.length === 0 || !readings.some(reading =>
    Array.isArray(reading.Reflex) && reading.Reflex.includes("Yes")
  )) return undefined;
  const plural = readings.some(reading =>
    Array.isArray(reading.Number) && reading.Number.includes("Plur")
  );
  const confirmed = argument.morphologyStatus === "confirmed" && readings.every(reading =>
    Array.isArray(reading.Reflex) && reading.Reflex.length === 1 && reading.Reflex[0] === "Yes"
  );
  return Object.freeze({confirmed,plural,uncertain:!confirmed||plural});
}

/**
 * First/second-person pronouns are deictic: a nearby name is not their
 * antecedent unless the graph explicitly marks that mention as speaker or
 * addressee. Ambiguous readings are inspected only to preserve possible
 * deictic constraints; they never eliminate candidates as confirmed evidence.
 * Plural deictic references remain ambiguous because this graph has no group
 * identity node: a speaker/addressee mention may be only one group member.
 */
interface Runtime30DeicticResolution {
  readonly possiblePersons: readonly string[];
  readonly allowedRoles?: ReadonlySet<"speaker" | "addressee">;
  readonly plural: boolean;
  readonly uncertain: boolean;
}

function resolveDeicticPerson(argument: NarrativeEventArgument): Runtime30DeicticResolution | undefined {
  if (argument.upos !== "PRON") return undefined;
  const readings = (argument.morphologyAnalyses ?? []).map(item => item.features);
  if (readings.length === 0) return undefined;
  const possiblePersons = [...new Set(readings.flatMap(reading =>
    Array.isArray(reading.Person) ? reading.Person : []
  ))].sort();
  const deicticPersons = possiblePersons.filter(person => person === "1" || person === "2");
  if (deicticPersons.length === 0) return undefined;
  const missingPersonReading = readings.some(reading =>
    !Array.isArray(reading.Person) || reading.Person.length === 0
  );
  const includesNonDeicticPerson = possiblePersons.some(person => person !== "1" && person !== "2");
  const allowedRoles = !missingPersonReading && !includesNonDeicticPerson
    ? new Set<"speaker" | "addressee">(deicticPersons.map(person =>
        person === "1" ? "speaker" : "addressee"
      ))
    : undefined;
  const plural = readings.some(reading =>
    Array.isArray(reading.Number) && reading.Number.includes("Plur")
  );
  return Object.freeze({
    possiblePersons: Object.freeze(possiblePersons),
    ...(allowedRoles ? {allowedRoles} : {}),
    plural,
    uncertain: argument.morphologyStatus !== "confirmed" ||
      missingPersonReading || includesNonDeicticPerson ||
      deicticPersons.length > 1 || plural
  });
}

function compatibleReadings(
  pronoun: NarrativeEventArgument,
  antecedent: NarrativeEventArgument,
  options: { ignorePerson?: boolean; ignoreNumber?: boolean } = {},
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
        if (options.ignorePerson === true && feature === "Person") continue;
        // A plural deictic pronoun denotes a group; a singular speaker or
        // addressee may be one member, so the member's grammatical number
        // must not be compared with the group's number.
        if (options.ignoreNumber === true && feature === "Number") continue;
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

function normalizedProperName(value: string, languageTag: string): string {
  return value.normalize("NFKC").trim().toLocaleLowerCase(languageTag);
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
      // Link only the exact source span selected for this mention. Another span
      // in the same argument evidence array must not transfer a character ID.
      const matchingCharacterMentions = state.characters.flatMap(character =>
        character.mentions.filter(mention =>
          span.startUtf16 === mention.startUtf16 &&
          span.endUtf16 === mention.endUtf16 &&
          span.quote === mention.quote
        ).map(mention => ({characterId: character.id, mention, identityStatus: resolveRuntime30NarrativeCharacterIdentityStatus(character)}))
      );
      const characterIds = Object.freeze([...new Set(
        matchingCharacterMentions.map(item => item.characterId)
      )].sort());
      const characterEvidence = Object.freeze(matchingCharacterMentions.map(item => item.mention));
      const identityStatuses: NarrativeCharacterIdentityStatus[] = [...new Set(matchingCharacterMentions.map(item => item.identityStatus))];
      const characterEvidenceStatus: MentionWithArgument["characterEvidenceStatus"] =
        identityStatuses.length === 0 ? "unlinked" :
        identityStatuses.length === 1 ? identityStatuses[0]! : "mixed";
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
        evidence: Object.freeze(evidence),
        characterIds,
        characterEvidence,
        characterEvidenceStatus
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
  kind: Runtime30NarrativeReferenceKind,
  languageTag: string,
): Runtime30NarrativeReferenceCandidate {
  // Use disjoint source spans rather than event IDs alone: semantic roles from
  // one clause can establish a provisional intra-event pronoun candidate.
  const prior = mentions.filter(item =>
    ANTECEDENT_UPOS.has(item.mention.upos) &&
    (kind === "pronoun" || item.mention.eventId !== target.mention.eventId) &&
    item.mention.endUtf16 <= target.mention.startUtf16 &&
    (kind === "pronoun" || (
      item.mention.upos === "PROPN" &&
      normalizedProperName(item.mention.text, languageTag) ===
        normalizedProperName(target.mention.text, languageTag)
    ))
  );
  const deictic = kind === "pronoun" ? resolveDeicticPerson(target.argument) : undefined;
  const reflexive = kind === "pronoun" ? resolveReflexivePronoun(target.argument) : undefined;
  const eligibleAntecedent = (item: MentionWithArgument) => {
    if (reflexive !== undefined && (
      item.mention.eventId !== target.mention.eventId ||
      !REFLEXIVE_SUBJECT_ROLES.has(item.mention.role)
    )) return false;
    return ANTECEDENT_UPOS.has(item.mention.upos) &&
      (deictic?.allowedRoles === undefined || deictic.allowedRoles.has(
        item.mention.role as "speaker" | "addressee"
      ));
  };
  const eligiblePrior = prior.filter(eligibleAntecedent);
  const later = kind === "pronoun" ? mentions.filter(item =>
    eligibleAntecedent(item) &&
    item.mention.startUtf16 >= target.mention.endUtf16
  ) : [];
  const toAntecedents = (pool: readonly MentionWithArgument[]) => {
    let uncertainMorphology = false;
    const items = pool.flatMap(item => {
      const match = compatibleReadings(target.argument, item.argument, {
        ignorePerson: deictic?.allowedRoles !== undefined,
        ignoreNumber: deictic?.plural === true || reflexive?.plural === true
      });
      if (!match.compatible) return [];
      if (morphologyIsUncertain(item.argument)) uncertainMorphology = true;
      return [{
        mention: item.mention,
        scope: item.mention.eventId === target.mention.eventId
          ? "same-event" as const
          : "cross-event" as const,
        characterIds: item.characterIds,
        characterIdentityStatus: item.characterIds.length === 0
          ? "unlinked" as const
          : item.characterIds.length === 1 ? "unique" as const : "ambiguous" as const,
        characterEvidenceStatus: item.characterEvidenceStatus,
        sharedFeatures: match.shared,
        evidence: Object.freeze([...item.evidence, ...item.characterEvidence])
      }];
    });
    return { items, uncertainMorphology };
  };
  let direction: Runtime30NarrativeReferenceDirection = "none";
  let selected = toAntecedents(eligiblePrior);
  if (selected.items.length > 0) {
    direction = "anaphoric";
  } else {
    selected = toAntecedents(later);
    if (selected.items.length > 0) direction = "cataphoric";
  }
  const antecedents = selected.items;
  const uncertainMorphology = morphologyIsUncertain(target.argument) ||
    selected.uncertainMorphology || deictic?.uncertain === true || reflexive?.uncertain === true;
  const ambiguousCharacterIdentity = antecedents.some(item =>
    item.characterIdentityStatus === "ambiguous"
  );
  const candidateCharacterIds = Object.freeze([...new Set(
    antecedents.flatMap(item => item.characterIds)
  )].sort());
  const allAntecedentsUniquelyLinked = antecedents.length > 0 &&
    antecedents.every(item => item.characterIdentityStatus === "unique");
  const candidateCharacterIdentityStatus: Runtime30NarrativeReferenceCandidate["candidateCharacterIdentityStatus"] =
    candidateCharacterIds.length === 0
      ? "unlinked"
      : allAntecedentsUniquelyLinked && candidateCharacterIds.length === 1
        ? "unique-candidate" : "ambiguous";
  const characterEvidenceStatuses = [...new Set(antecedents.map(item => item.characterEvidenceStatus))];
  const candidateCharacterEvidenceStatus: Runtime30NarrativeReferenceCandidate["candidateCharacterEvidenceStatus"] =
    characterEvidenceStatuses.length === 0 ? "unlinked" :
    characterEvidenceStatuses.length === 1 ? characterEvidenceStatuses[0]! : "mixed";
  const status: Runtime30NarrativeReferenceStatus = antecedents.length === 0
    ? "unresolved"
    : antecedents.length > 1 || uncertainMorphology || ambiguousCharacterIdentity
      ? "ambiguous" : "candidate";
  const evidence = Object.freeze([
    ...target.evidence,
    ...antecedents.flatMap(item => item.evidence)
  ]);
  let explanation: string;
  if (kind === "repeated-name" && status === "ambiguous") {
    explanation = "At least two prior participant mentions share the same normalized proper-name form. This is an ambiguous repeated-name hypothesis: different people can share a name, so no character identity is selected or merged.";
  } else if (kind === "repeated-name") {
    explanation = "One prior participant mention shares the same NFKC- and locale-normalized proper-name form. This is only a provisional identity hypothesis; different people can share a name, so the runtime does not merge characters or confirm coreference.";
  } else if (target.argument.morphologyStatus === "conflict") {
    explanation = "The pronoun has conflicting morphology analyses; any retained links remain ambiguous and are not resolved as an identity.";
  } else if (target.argument.morphologyStatus === "ambiguous" && reflexive !== undefined) {
    explanation = "Morphology is ambiguous and includes a possible Reflex=Yes reading; only a same-event subject-like nominal remains eligible, and the reference stays ambiguous.";
  } else if (target.argument.morphologyStatus === "ambiguous" && deictic?.possiblePersons.includes("1")) {
    explanation = "The pronoun has ambiguous morphology and a possible first-person reading; only an explicit speaker mention can remain a candidate.";
  } else if (target.argument.morphologyStatus === "ambiguous" && deictic?.possiblePersons.includes("2")) {
    explanation = "The pronoun has ambiguous morphology and a possible second-person reading; only an explicit addressee mention can remain a candidate.";
  } else if (target.argument.morphologyStatus === "ambiguous") {
    explanation = "The pronoun has ambiguous morphology; its available readings are not used to eliminate possible antecedents.";
  } else if (target.argument.morphologyStatus === "unmatched") {
    explanation = "The pronoun did not match a reviewed morphology analysis; morphology cannot support a unique antecedent.";
  } else if (reflexive !== undefined && reflexive.uncertain) {
    explanation = "Morphology includes a possible Reflex=Yes reading, but reflexivity or group membership is not uniquely confirmed; the retained same-event link remains ambiguous.";
  } else if (reflexive !== undefined && antecedents.length === 0) {
    explanation = "A confirmed Reflex=Yes pronoun requires a same-event, source-grounded subject-like nominal antecedent; mentions in other events are ineligible.";
  } else if (reflexive !== undefined && antecedents.length > 1) {
    explanation = "A confirmed Reflex=Yes pronoun has multiple compatible same-event subject-like nominal candidates; no antecedent is selected.";
  } else if (reflexive !== undefined) {
    explanation = "A confirmed Reflex=Yes pronoun has one source-grounded same-event subject-like nominal candidate; this remains provisional, not a confirmed identity.";
  } else if (deictic?.plural) {
    explanation = "A plural first/second-person pronoun can denote a group. A source-grounded speaker/addressee is only a possible group member; group identity is not represented, so the reference remains ambiguous.";
  } else if (deictic?.possiblePersons.includes("1") && deictic.possiblePersons.includes("2")) {
    explanation = "The morphology allows both first- and second-person readings. Only explicit speaker/addressee mentions are retained, and the reference remains ambiguous.";
  } else if (deictic?.possiblePersons.includes("1") && deictic.uncertain) {
    explanation = "Morphology includes a possible first-person reading; without one uniquely confirmed reading, the reference remains ambiguous and cannot be attached to an arbitrary nearby participant.";
  } else if (deictic?.possiblePersons.includes("2") && deictic.uncertain) {
    explanation = "Morphology includes a possible second-person reading; without one uniquely confirmed reading, the reference remains ambiguous and cannot be attached to an arbitrary nearby participant.";
  } else if (deictic?.possiblePersons.includes("1")) {
    explanation = "A first-person pronoun requires an explicit source-grounded speaker mention; proximity to another participant is insufficient.";
  } else if (deictic?.possiblePersons.includes("2")) {
    explanation = "A second-person pronoun requires an explicit source-grounded addressee mention; proximity to another participant is insufficient.";
  } else if (selected.uncertainMorphology) {
    explanation = "At least one possible antecedent has ambiguous, conflicting, or unmatched morphology; no unique reference is selected.";
  } else if (ambiguousCharacterIdentity || candidateCharacterIdentityStatus === "ambiguous") {
    explanation = "One or more possible antecedent spans have multiple or incomplete character links; identity remains ambiguous.";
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
    kind,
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
    candidateCharacterIds,
    candidateCharacterIdentityStatus,
    candidateCharacterEvidenceStatus,
    evidence: Object.freeze(evidence),
    explanation
  });
}

/**
 * Resolves explicit PRON arguments against source-grounded nominal participant
 * mentions in this or another event. Same-event links remain provisional:
 * semantic roles and local order do not establish coreference by themselves.
 */
export function resolveRuntime30NarrativeReferences(
  state: NarrativeStoryState,
): Runtime30NarrativeReferenceResolution {
  if (!state || state.schema !== "runtime30-evidence-narrative-v1" ||
      !Array.isArray(state.events) || typeof state.languageTag !== "string") {
    throw new TypeError("Narrative reference resolution requires a validated story state.");
  }
  const mentions = collectMentions(state);
  // Keep pronoun candidates first to preserve the existing consumer ordering.
  const pronounMentions = mentions.filter(item => item.mention.upos === "PRON");
  const pronounCandidates = pronounMentions.map(item =>
    resolveOne(item, mentions, "pronoun", state.languageTag)
  );

  // Repeated proper names are useful continuity hypotheses, but identical
  // spellings are not proof of identity. Keep each source span distinct and
  // require a prior occurrence in a different event before emitting a link.
  const earlierProperNames = new Map<string, Map<string, MentionWithArgument>>();
  const repeatedNameCandidates: Runtime30NarrativeReferenceCandidate[] = [];
  for (const mention of mentions) {
    if (mention.mention.upos !== "PROPN") continue;
    const key = normalizedProperName(mention.mention.text, state.languageTag);
    if (key.length === 0) continue;
    const earlierBySpan = earlierProperNames.get(key);
    if (earlierBySpan) {
      const priorMentions = [...earlierBySpan.values()].filter(item =>
        item.mention.eventId !== mention.mention.eventId
      );
      if (priorMentions.length > 0) {
        repeatedNameCandidates.push(resolveOne(
          mention,
          priorMentions,
          "repeated-name",
          state.languageTag,
        ));
      }
    }
    const bySpan = earlierBySpan ?? new Map<string, MentionWithArgument>();
    const spanKey = mention.mention.startUtf16 + ":" + mention.mention.endUtf16;
    if (!bySpan.has(spanKey) && bySpan.size < MAX_REPEATED_NAME_ANTECEDENTS) {
      bySpan.set(spanKey, mention);
    }
    if (!earlierBySpan) earlierProperNames.set(key, bySpan);
  }

  const candidates = [...pronounCandidates, ...repeatedNameCandidates];
  return Object.freeze({
    schema: "runtime30-narrative-reference-candidates-v5",
    languageTag: state.languageTag,
    referenceCount: candidates.length,
    pronounReferenceCount: pronounCandidates.length,
    repeatedNameCandidateCount: repeatedNameCandidates.length,
    uniquelyCandidateCount: candidates.filter(item => item.status === "candidate").length,
    ambiguousCount: candidates.filter(item => item.status === "ambiguous").length,
    unresolvedCount: candidates.filter(item => item.status === "unresolved").length,
    candidates: Object.freeze(candidates)
  });
}
