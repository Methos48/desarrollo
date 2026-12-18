/**
 * RUNTIME-30 — conservative narrative candidate extraction from reviewed
 * semantic-frame evidence emitted by the linguistic specialist engine.
 *
 * This adapter does not promote candidates to facts, infer cross-sentence
 * identity, or invent causal/temporal links. It projects exact predicate and
 * argument spans plus clause direction explicitly present in reviewed syntax.
 */
import type { Runtime30EngineResponse, Runtime30Evidence } from "./language-engine-contracts.js";
import type { Runtime30MultiEngineResult } from "./runtime30-multi-engine-orchestrator.js";
import { inferRuntime30NarrativeDiscourseCueRelations } from "./runtime30-narrative-discourse-cues.js";
import {
  buildRuntime30NarrativeState,
  type NarrativeCharacter,
  type NarrativeCharacterState,
  type NarrativeMorphologyAnalysis,
  type NarrativeRelation,
  type NarrativeStoryState
} from "./runtime30-narrative-state.js";

export interface Runtime30NarrativeRoleArgument {
  readonly role: string;
  readonly text: string;
  readonly lemma: string;
  readonly upos: string;
  readonly startUtf16: number;
  readonly endUtf16: number;
  readonly quote: string;
  readonly morphologyStatus: string;
  readonly morphologyAnalyses?: readonly NarrativeMorphologyAnalysis[];
  readonly supportedBySyntax: boolean;
}
export interface Runtime30NarrativeStateCandidate {
  /** Exact predicate occurrence that owns this state assertion. */
  readonly predicateStartUtf16: number;
  readonly predicateEndUtf16: number;
  readonly predicateQuote: string;
  /** Exact proper-name or pronoun participant span in the same semantic frame. */
  readonly participantStartUtf16: number;
  readonly participantEndUtf16: number;
  readonly participantQuote: string;
  /** State category supplied by the specialist; never inferred from the event verb. */
  readonly attribute: string;
  /** Exact source quote expressing the state value. */
  readonly value: string;
  readonly valueStartUtf16: number;
  readonly valueEndUtf16: number;
  readonly valueQuote: string;
  /** Source span that explicitly links the participant to the state assertion. */
  readonly evidenceStartUtf16: number;
  readonly evidenceEndUtf16: number;
  readonly evidenceQuote: string;
  readonly evidenceId: string;
  readonly provenance: readonly string[];
}
export type Runtime30NarrativeCrossSegmentRelationKind =
  | "causes" | "motivates" | "enables" | "prevents" | "reveals" | "contradicts";

/**
 * Explicit specialist proposal linking a prior story event to a current
 * segment event. The runtime resolves the prior ID against validated memory.
 */
export interface Runtime30NarrativeCrossSegmentRelationCandidate {
  readonly id: string;
  readonly fromEventId: string;
  readonly toEventCandidateId: string;
  readonly kind: Runtime30NarrativeCrossSegmentRelationKind;
  readonly evidenceStartUtf16: number;
  readonly evidenceEndUtf16: number;
  readonly evidenceQuote: string;
  readonly evidenceId: string;
  readonly engineVersion: string;
  readonly provenance: readonly string[];
}

export interface Runtime30NarrativeEventCandidate {
  readonly id: string;
  readonly status: "candidate";
  readonly languageTag: string;
  readonly predicate: string;
  readonly predicateLemma: string;
  readonly predicateUpos: string;
  readonly predicateStartUtf16: number;
  readonly predicateEndUtf16: number;
  readonly predicateQuote: string;
  readonly frameId: string;
  readonly frameLabel: string;
  readonly arguments: readonly Runtime30NarrativeRoleArgument[];
  /** Optional source-grounded state assertions explicitly attached to this frame. */
  readonly narrativeStates?: readonly Runtime30NarrativeStateCandidate[];
  readonly evidenceId: string;
  readonly engineVersion: string;
  readonly provenance: readonly string[];
  readonly limitation: "single-clause-candidate-no-cross-sentence-resolution";
}
export interface Runtime30NarrativeExtractionResult {
  readonly schema: "runtime30-narrative-candidates-v1";
  readonly languageTag: string;
  readonly sourceLengthUtf16: number;
  readonly candidates: readonly Runtime30NarrativeEventCandidate[];
  /** Provisional links derived from exact, reviewed clause-level annotations inside this segment. */
  readonly relations?: readonly NarrativeRelation[];
  /** Explicit specialist event-link proposals; the runtime validates prior-memory and current-segment IDs. */
  readonly crossSegmentRelations?: readonly Runtime30NarrativeCrossSegmentRelationCandidate[];
  readonly abstentions: readonly string[];
}

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
}
function stringField(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}
function integerField(value: unknown): number | undefined {
  return Number.isSafeInteger(value) && typeof value === "number" ? value : undefined;
}

/** Compact deterministic key for graph IDs assembled from variable-length engine IDs. */
function stableNarrativeRelationDigest(value: string): string {
  let first=0x811c9dc5;
  let second=0x9e3779b9;
  for (let index=0;index<value.length;index++) {
    const code=value.charCodeAt(index);
    first=Math.imul(first^code,0x01000193);
    second=Math.imul(second^(code+index),0x85ebca6b);
  }
  return (first>>>0).toString(16).padStart(8,"0")+
    (second>>>0).toString(16).padStart(8,"0");
}
function quoteAt(text: string, start: number, end: number): string | undefined {
  if (start < 0 || end <= start || end > text.length) return undefined;
  const quote = text.slice(start, end);
  return quote.length > 0 ? quote : undefined;
}
function span(value: unknown, text: string): {start:number;end:number;quote:string} | undefined {
  const item = record(value);
  if (!item) return undefined;
  const start = integerField(item.startUtf16);
  const end = integerField(item.endUtf16);
  if (start === undefined || end === undefined) return undefined;
  const quote = quoteAt(text, start, end);
  return quote === undefined ? undefined : {start,end,quote};
}
function payloadCandidates(payload: unknown): readonly unknown[] {
  const root = record(payload);
  return root && Array.isArray(root.candidates) ? root.candidates : [];
}
const NARRATIVE_PARTICIPANT_ROLES = new Set([
  "agent", "actor", "patient", "undergoer", "experiencer", "stimulus",
  "recipient", "beneficiary", "speaker", "addressee", "theme",
  "protagonist", "antagonist", "co-agent", "co-patient", "causer"
]);

function morphologyReadings(value: unknown): readonly NarrativeMorphologyAnalysis[] {
  if (!Array.isArray(value)) return Object.freeze([]);
  const output: NarrativeMorphologyAnalysis[] = [];
  for (const raw of value.slice(0, 64)) {
    const reading = record(raw);
    const features = record(reading?.features);
    const lemma = stringField(reading?.lemma);
    const upos = stringField(reading?.upos);
    const featureBundle = typeof reading?.featureBundle === "string" ? reading.featureBundle : "";
    if (!features || !lemma || !upos || !/^[A-Z]+$/u.test(upos)) continue;
    const normalized: Record<string, readonly string[]> = {};
    for (const [key, rawValues] of Object.entries(features).slice(0, 64)) {
      if (!/^[A-Za-z][A-Za-z0-9_-]{0,31}$/u.test(key) || !Array.isArray(rawValues)) continue;
      const values = rawValues.filter((item): item is string =>
        typeof item === "string" && item.length > 0 && item.length <= 64
      ).slice(0, 16);
      if (values.length > 0) normalized[key] = Object.freeze(values);
    }
    output.push(Object.freeze({
      lemma, upos, featureBundle,
      features: Object.freeze(normalized)
    }));
  }
  return Object.freeze(output);
}
function evidenceFrom(
  value: unknown,
  text: string,
  languageTag: string,
  abstentions: string[]
): Runtime30NarrativeEventCandidate[] {
  const evidence = value as Runtime30Evidence;
  if (evidence.engine !== "linguistic-specialist" ||
      evidence.layer !== "semantic-relations" ||
      evidence.languageTag !== languageTag ||
      evidence.status !== "candidate" && evidence.status !== "supported") return [];
  const output: Runtime30NarrativeEventCandidate[] = [];
  const candidates = payloadCandidates(evidence.payload);
  for (let frameIndex = 0; frameIndex < candidates.length; frameIndex++) {
    const frame = record(candidates[frameIndex]);
    if (!frame || !Array.isArray(frame.relations)) continue;
    const declaredSpan = evidence.span;
    const predicateOccurrences = new Map<string, {
      predicate: Record<string, unknown>;
      sourceSpan: {start:number;end:number;quote:string};
    }>();
    let invalidPredicateAnnotation = false;
    for (const rawRelation of frame.relations) {
      const relation = record(rawRelation);
      const predicate = record(relation?.predicate);
      const predicateSpan = span(predicate, text);
      const predicateText = stringField(predicate?.text);
      if (!predicate || !predicateSpan || !predicateText ||
          predicateSpan.quote !== predicateText ||
          (declaredSpan !== undefined &&
            (predicateSpan.start < declaredSpan.start || predicateSpan.end > declaredSpan.end))) {
        invalidPredicateAnnotation = true;
        continue;
      }
      const key = predicateSpan.start + ":" + predicateSpan.end;
      if (!predicateOccurrences.has(key)) {
        predicateOccurrences.set(key, {predicate, sourceSpan:predicateSpan});
      }
    }
    // One malformed predicate annotation invalidates the frame as a whole.
    // Otherwise a valid sibling role could conceal a corrupted predicate span.
    if (invalidPredicateAnnotation) {
      abstentions.push("narrative-predicate-source-span-mismatch:" +
        evidence.evidenceId + ":" + frameIndex);
      continue;
    }
    const frameId = stringField(frame.frameId);
    const frameLabel = stringField(frame.frameLabel);
    if (!frameId || !frameLabel) continue;

    for (const {predicate, sourceSpan:predicateSpan} of predicateOccurrences.values()) {
      const predicateText = stringField(predicate.text);
      const predicateLemma = stringField(predicate.lemma);
      const predicateUpos = stringField(predicate.upos);
      if (!predicateText || !predicateLemma || !predicateUpos) continue;
      const args: Runtime30NarrativeRoleArgument[] = [];
      for (const rawRelation of frame.relations) {
        const relation = record(rawRelation);
        if (!relation || relation.supported !== true) continue;
        const role = stringField(relation.semanticRole);
        const relationPredicate = span(relation.predicate, text);
        if (!relationPredicate ||
            relationPredicate.start !== predicateSpan.start ||
            relationPredicate.end !== predicateSpan.end) continue;
        const argument = record(relation.argument);
        const argumentSpan = span(argument, text);
        const argumentText = stringField(argument?.text);
        const lemma = stringField(argument?.lemma);
        const upos = stringField(argument?.upos);
        if (!role || !argumentSpan ||
            (declaredSpan !== undefined &&
              (argumentSpan.start < declaredSpan.start || argumentSpan.end > declaredSpan.end)) ||
            !argumentText || argumentSpan.quote !== argumentText ||
            !lemma || !upos) continue;
        args.push(Object.freeze({
          role, text:argumentText, lemma, upos,
          startUtf16:argumentSpan.start, endUtf16:argumentSpan.end,
          quote:argumentSpan.quote,
          morphologyStatus:stringField(argument?.morphologyStatus) ?? "not-supplied",
          morphologyAnalyses:morphologyReadings(argument?.morphologyAnalyses),
          supportedBySyntax:true
        }));
      }
      if (args.length === 0) continue;

      const provenance = new Set<string>([
        evidence.evidenceId, evidence.engineVersion, ...evidence.provenance
      ]);
      const frameProvenance = record(frame.provenance);
      if (frameProvenance) {
        for (const key of ["resourceId","resourceSha256","sourceReference","reviewEvidenceReference","reviewMode","reviewedAt"]) {
          const item = stringField(frameProvenance[key]);
          if (item) provenance.add(item);
        }
        for (const key of ["reviewerReferences","aiReviewReferences"]) {
          const refs = frameProvenance[key];
          if (Array.isArray(refs)) for (const ref of refs) {
            const item = stringField(ref);
            if (item) provenance.add(item);
          }
        }
      }

      const narrativeStates: Runtime30NarrativeStateCandidate[] = [];
      if (frame.narrativeStates !== undefined && !Array.isArray(frame.narrativeStates)) {
        abstentions.push("narrative-state-collection-invalid:" + evidence.evidenceId + ":" + frameIndex);
      } else if (Array.isArray(frame.narrativeStates)) {
        for (let stateIndex = 0; stateIndex < frame.narrativeStates.length; stateIndex++) {
          const rawState = record(frame.narrativeStates[stateIndex]);
          const statePredicate = span(rawState?.predicate, text);
          const statePredicateText = stringField(record(rawState?.predicate)?.text);
          if (!statePredicate || !statePredicateText ||
              statePredicate.quote !== statePredicateText) {
            abstentions.push("narrative-state-predicate-span-mismatch:" +
              evidence.evidenceId + ":" + frameIndex + ":" + stateIndex);
            continue;
          }
          // State assertions belong to one exact predicate occurrence only.
          if (statePredicate.start !== predicateSpan.start ||
              statePredicate.end !== predicateSpan.end) continue;

          const subjectRecord = record(rawState?.subject);
          const valueRecord = record(rawState?.value);
          const subjectSpan = span(subjectRecord, text);
          const valueSpan = span(valueRecord, text);
          const evidenceSpan = span(rawState?.evidence, text);
          const subjectText = stringField(subjectRecord?.text);
          const valueText = stringField(valueRecord?.text);
          const attribute = stringField(rawState?.attribute);
          const attributeValid = attribute !== undefined &&
            /^[\p{L}][\p{L}\p{N} _.-]{0,63}$/u.test(attribute.trim());
          const subjectIsParticipant = subjectSpan !== undefined && subjectText !== undefined &&
            subjectSpan.quote === subjectText &&
            args.some(argument =>
              (argument.upos === "PROPN" || argument.upos === "PRON") &&
              NARRATIVE_PARTICIPANT_ROLES.has(argument.role.normalize("NFKC").toLocaleLowerCase(languageTag)) &&
              argument.startUtf16 === subjectSpan.start &&
              argument.endUtf16 === subjectSpan.end &&
              argument.quote === subjectText
            );
          const insideDeclaredEvidence = (candidateSpan: {start:number;end:number} | undefined) =>
            candidateSpan !== undefined && (declaredSpan === undefined ||
              (candidateSpan.start >= declaredSpan.start && candidateSpan.end <= declaredSpan.end));
          const statementConnectsSubjectAndValue = subjectSpan !== undefined &&
            valueSpan !== undefined && evidenceSpan !== undefined &&
            evidenceSpan.start <= subjectSpan.start && evidenceSpan.end >= subjectSpan.end &&
            evidenceSpan.start <= valueSpan.start && evidenceSpan.end >= valueSpan.end &&
            evidenceSpan.start <= predicateSpan.start && evidenceSpan.end >= predicateSpan.end;
          if (!rawState || !subjectSpan || !valueSpan || !evidenceSpan ||
              !subjectIsParticipant || !attributeValid ||
              !valueText || valueSpan.quote !== valueText ||
              !statementConnectsSubjectAndValue ||
              !insideDeclaredEvidence(subjectSpan) ||
              !insideDeclaredEvidence(valueSpan) ||
              !insideDeclaredEvidence(evidenceSpan) ||
              text.slice(statePredicate.start, statePredicate.end) !== statePredicateText) {
            abstentions.push("narrative-state-source-span-mismatch:" +
              evidence.evidenceId + ":" + frameIndex + ":" + stateIndex);
            continue;
          }
          narrativeStates.push(Object.freeze({
            predicateStartUtf16: statePredicate.start,
            predicateEndUtf16: statePredicate.end,
            predicateQuote: statePredicate.quote,
            participantStartUtf16: subjectSpan.start,
            participantEndUtf16: subjectSpan.end,
            participantQuote: subjectText!,
            attribute: attribute!.trim(),
            value: valueText,
            valueStartUtf16: valueSpan.start,
            valueEndUtf16: valueSpan.end,
            valueQuote: valueSpan.quote,
            evidenceStartUtf16: evidenceSpan.start,
            evidenceEndUtf16: evidenceSpan.end,
            evidenceQuote: evidenceSpan.quote,
            evidenceId: evidence.evidenceId + ":narrative-state:" + stateIndex,
            provenance: Object.freeze([...provenance]),
          }));
        }
      }

      output.push(Object.freeze({
        id:evidence.evidenceId + ":frame:" + frameIndex + ":" + predicateSpan.start,
        status:"candidate",
        languageTag,
        predicate:predicateText,
        predicateLemma,
        predicateUpos,
        predicateStartUtf16:predicateSpan.start,
        predicateEndUtf16:predicateSpan.end,
        predicateQuote:predicateSpan.quote,
        frameId,
        frameLabel,
        arguments:Object.freeze(args),
        ...(narrativeStates.length === 0 ? {} : {
          narrativeStates:Object.freeze(narrativeStates)
        }),
        evidenceId:evidence.evidenceId,
        engineVersion:evidence.engineVersion,
        provenance:Object.freeze([...provenance]),
        limitation:"single-clause-candidate-no-cross-sentence-resolution"
      }));
    }
  }
  return output;
}
type NarrativeConnectorAlignmentStatus =
  | "within-clause"
  | "between-clauses"
  | "partial-clause-overlap"
  | "outside-annotated-clauses";

function alignNarrativeConnectorToClauses(
  connector: {readonly start:number;readonly end:number},
  clauses: readonly {readonly start:number;readonly end:number;readonly sourceIndex:number}[]
): {readonly status:NarrativeConnectorAlignmentStatus;readonly clauseIndexes:readonly number[]} {
  const containing: {readonly sourceIndex:number;readonly width:number}[]=[];
  const partialIndexes:number[]=[];
  for (const clause of clauses) {
    const overlaps=connector.start<clause.end && connector.end>clause.start;
    const contains=connector.start>=clause.start && connector.end<=clause.end;
    if (contains) containing.push({sourceIndex:clause.sourceIndex,width:clause.end-clause.start});
    else if (overlaps) partialIndexes.push(clause.sourceIndex);
  }
  if (partialIndexes.length>0) {
    return {
      status:"partial-clause-overlap",
      clauseIndexes:Object.freeze([...new Set([
        ...containing.map(item=>item.sourceIndex),...partialIndexes
      ])].sort((left,right)=>left-right))
    };
  }
  if (containing.length>0) {
    const minimumWidth=Math.min(...containing.map(item=>item.width));
    return {
      status:"within-clause",
      clauseIndexes:Object.freeze(containing
        .filter(item=>item.width===minimumWidth)
        .map(item=>item.sourceIndex))
    };
  }
  const preceding=clauses.filter(item=>item.end<=connector.start);
  const following=clauses.filter(item=>item.start>=connector.end);
  if (preceding.length===0 || following.length===0) {
    return {status:"outside-annotated-clauses",clauseIndexes:Object.freeze([])};
  }
  const nearestPrecedingEnd=Math.max(...preceding.map(item=>item.end));
  const nearestFollowingStart=Math.min(...following.map(item=>item.start));
  const nearest=[
    ...preceding.filter(item=>item.end===nearestPrecedingEnd),
    ...following.filter(item=>item.start===nearestFollowingStart)
  ];
  nearest.sort((left,right)=>left.start-right.start || left.sourceIndex-right.sourceIndex);
  return {
    status:"between-clauses",
    clauseIndexes:Object.freeze([...new Set(nearest.map(item=>item.sourceIndex))])
  };
}

function crossSegmentRelationsFromEvidence(
  text: string,
  languageTag: string,
  evidence: Runtime30Evidence,
  events: readonly Runtime30NarrativeEventCandidate[],
  abstentions: string[]
): readonly Runtime30NarrativeCrossSegmentRelationCandidate[] {
  if (evidence.engine !== "linguistic-specialist" ||
      evidence.layer !== "semantic-relations" ||
      evidence.languageTag !== languageTag ||
      (evidence.status !== "candidate" && evidence.status !== "supported")) return [];
  const output: Runtime30NarrativeCrossSegmentRelationCandidate[] = [];
  const frames=payloadCandidates(evidence.payload);
  const allowedKinds=new Set<Runtime30NarrativeCrossSegmentRelationKind>([
    "causes","motivates","enables","prevents","reveals","contradicts"
  ]);
  for (let frameIndex=0;frameIndex<frames.length;frameIndex++) {
    const frame=record(frames[frameIndex]);
    if (!frame || frame.narrativeRelations===undefined) continue;
    if (!Array.isArray(frame.narrativeRelations) || frame.narrativeRelations.length>16) {
      abstentions.push("cross-segment-relation-collection-invalid:"+evidence.evidenceId+":"+frameIndex);
      continue;
    }
    const frameId=stringField(frame.frameId);
    const frameTargetEvents=frameId
      ? events.filter(event=>
          event.evidenceId===evidence.evidenceId &&
          event.frameId===frameId
        )
      : [];
    for (let relationIndex=0;relationIndex<frame.narrativeRelations.length;relationIndex++) {
      const raw=record(frame.narrativeRelations[relationIndex]);
      const fromEventId=stringField(raw?.fromEventId);
      const kind=stringField(raw?.kind) as Runtime30NarrativeCrossSegmentRelationKind | undefined;
      const rawEvidence=record(raw?.evidence);
      const evidenceSpan=span(rawEvidence,text);
      const evidenceText=stringField(rawEvidence?.text);
      const declaredSpan=evidence.span;
      const insideDeclaredEvidence=evidenceSpan!==undefined && (
        declaredSpan===undefined ||
        (evidenceSpan.start>=declaredSpan.start && evidenceSpan.end<=declaredSpan.end)
      );
      if (!raw || !fromEventId || fromEventId.length>160 || fromEventId.trim()!==fromEventId ||
          !kind || !allowedKinds.has(kind) ||
          !evidenceSpan || !evidenceText || evidenceSpan.quote!==evidenceText ||
          !insideDeclaredEvidence) {
        abstentions.push("cross-segment-relation-source-evidence-invalid:"+evidence.evidenceId+":"+frameIndex+":"+relationIndex);
        continue;
      }
      // Legacy single-predicate frames need no extra target annotation.
      // Multi-predicate frames must supply an exact source-quoted target span
      // on each relation so the link cannot drift to the first event in order.
      let targetCandidates: readonly Runtime30NarrativeEventCandidate[] = [];
      if (raw.targetPredicate === undefined) {
        if (frameTargetEvents.length === 1) targetCandidates=frameTargetEvents;
      } else {
        const targetPredicate=record(raw.targetPredicate);
        const targetPredicateSpan=span(targetPredicate,text);
        const targetPredicateText=stringField(targetPredicate?.text);
        if (!targetPredicateSpan || !targetPredicateText ||
            targetPredicateSpan.quote!==targetPredicateText) {
          abstentions.push("cross-segment-target-predicate-source-span-invalid:"+
            evidence.evidenceId+":"+frameIndex+":"+relationIndex);
          continue;
        }
        targetCandidates=frameTargetEvents.filter(event=>
          event.predicateStartUtf16===targetPredicateSpan.start &&
          event.predicateEndUtf16===targetPredicateSpan.end &&
          event.predicateQuote===targetPredicateText
        );
      }
      if (targetCandidates.length!==1) {
        abstentions.push("cross-segment-target-predicate-ambiguous:"+
          evidence.evidenceId+":"+frameIndex+":"+relationIndex);
        continue;
      }
      const target=targetCandidates[0]!;
      output.push(Object.freeze({
        id:"cross-segment-candidate:"+stableNarrativeRelationDigest(
          evidence.evidenceId+"|"+frameIndex+"|"+relationIndex+"|"+fromEventId+"|"+target.id+"|"+kind
        ),
        fromEventId,
        toEventCandidateId:target.id,
        kind,
        evidenceStartUtf16:evidenceSpan.start,
        evidenceEndUtf16:evidenceSpan.end,
        evidenceQuote:evidenceSpan.quote,
        evidenceId:evidence.evidenceId+":cross-segment-relation:"+frameIndex+":"+relationIndex,
        engineVersion:evidence.engineVersion,
        provenance:Object.freeze([...new Set([
          evidence.evidenceId,evidence.engineVersion,...evidence.provenance,
          "cross-segment-relation-kind:"+kind
        ])])
      }));
    }
  }
  return Object.freeze(output);
}

/**
 * Map exactly two reviewed clause spans to exactly one event candidate apiece.
 * Temporal links stay direction-neutral. Causal links become directed only
 * when syntax explicitly records distinct cause/effect clause indexes. Both
 * forms remain candidate assertions: clause structure does not establish that
 * either described event actually happened.
 */
function reviewedClauseRelationsFromEvidence(
  text: string,
  languageTag: string,
  evidence: Runtime30Evidence,
  events: readonly Runtime30NarrativeEventCandidate[],
  abstentions: string[]
): readonly NarrativeRelation[] {
  if (evidence.engine !== "linguistic-specialist" ||
      evidence.layer !== "grammatical-relations" ||
      evidence.languageTag !== languageTag ||
      (evidence.status !== "candidate" && evidence.status !== "supported")) return [];
  const analysis = record(evidence.payload);
  if (!analysis || !Array.isArray(analysis.candidates)) return [];
  const output: NarrativeRelation[] = [];
  for (let candidateIndex=0;candidateIndex<analysis.candidates.length;candidateIndex++) {
    const candidate=record(analysis.candidates[candidateIndex]);
    const clauseEvidence=record(candidate?.clauseEvidence);
    if (!clauseEvidence) continue;
    const relationKind = clauseEvidence.relation === "temporal"
      ? "temporal-context"
      : clauseEvidence.relation === "causal"
        ? "causal-context" : undefined;
    if (relationKind===undefined) continue;
    // Missing direction metadata keeps the old undirected behavior. Malformed
    // metadata abstains instead of silently falling back to a weaker reading.
    const hasCausalDirection = clauseEvidence.causalDirection !== undefined;
    const causalDirection = hasCausalDirection
      ? record(clauseEvidence.causalDirection)
      : undefined;
    const causalDirectionCauseIndex = causalDirection
      ? integerField(causalDirection.causeClauseIndex)
      : undefined;
    const causalDirectionEffectIndex = causalDirection
      ? integerField(causalDirection.effectClauseIndex)
      : undefined;
    if (hasCausalDirection && (
      relationKind !== "causal-context" ||
      (causalDirectionCauseIndex !== 0 && causalDirectionCauseIndex !== 1) ||
      (causalDirectionEffectIndex !== 0 && causalDirectionEffectIndex !== 1) ||
      causalDirectionCauseIndex === causalDirectionEffectIndex
    )) {
      abstentions.push("causal-clause-direction-invalid:" + evidence.evidenceId + ":" + candidateIndex);
      continue;
    }
    const clauses=clauseEvidence.clauses;
    if (!Array.isArray(clauses) || clauses.length!==2) {
      abstentions.push("temporal-clause-requires-exactly-two-clauses:"+evidence.evidenceId+":"+candidateIndex);
      continue;
    }
    const provenance=record(clauseEvidence.provenance);
    const reviewers=provenance?.reviewerReferences;
    if (!provenance ||
        typeof provenance.sourceReference!=="string" || provenance.sourceReference.length===0 ||
        typeof provenance.reviewEvidenceReference!=="string" || provenance.reviewEvidenceReference.length===0 ||
        !Array.isArray(reviewers) || reviewers.length!==2 ||
        !reviewers.every(value=>typeof value==="string" && value.length>0) ||
        new Set(reviewers).size!==2 ||
        typeof provenance.reviewedAt!=="string" ||
        !Number.isFinite(Date.parse(provenance.reviewedAt)) ||
        typeof provenance.resourceSha256!=="string" || !/^[a-f0-9]{64}$/u.test(provenance.resourceSha256)) {
      abstentions.push("temporal-clause-review-provenance-invalid:"+evidence.evidenceId+":"+candidateIndex);
      continue;
    }
    const preparedClauses: {start:number;end:number;quote:string;role:string;sourceIndex:number}[]=[];
    let invalid=false;
    for (let sourceIndex=0;sourceIndex<clauses.length;sourceIndex++) {
      const rawClause=clauses[sourceIndex];
      const clause=record(rawClause);
      const span=clause ? {
        start:integerField(clause.startUtf16),
        end:integerField(clause.endUtf16),
        text:stringField(clause.text),
        role:stringField(clause.role)
      } : undefined;
      if (!span || span.start===undefined || span.end===undefined ||
          !span.text || !span.role || span.start<0 || span.end<=span.start ||
          span.end>text.length || text.slice(span.start,span.end)!==span.text ||
          (evidence.span!==undefined &&
            (span.start<evidence.span.start || span.end>evidence.span.end))) {
        invalid=true;
        break;
      }
      preparedClauses.push({start:span.start,end:span.end,quote:span.text,role:span.role,sourceIndex});
    }
    if (invalid) {
      abstentions.push("temporal-clause-source-span-mismatch:"+evidence.evidenceId+":"+candidateIndex);
      continue;
    }
    const connector=clauseEvidence.connector===undefined
      ? undefined : record(clauseEvidence.connector);
    let connectorSpan: {start:number;end:number;quote:string}|undefined;
    if (connector!==undefined) {
      const start=integerField(connector.startUtf16);
      const end=integerField(connector.endUtf16);
      const quote=stringField(connector.text);
      if (start===undefined || end===undefined || !quote ||
          start<0 || end<=start || end>text.length || text.slice(start,end)!==quote ||
          (evidence.span!==undefined &&
            (start<evidence.span.start || end>evidence.span.end)) ||
          !["within-clause","between-clauses"].includes(String(clauseEvidence.connectorAlignmentStatus))) {
        abstentions.push("temporal-clause-connector-span-mismatch:"+evidence.evidenceId+":"+candidateIndex);
        continue;
      }
      connectorSpan={start,end,quote};
    }
    if (connectorSpan) {
      const computedAlignment=alignNarrativeConnectorToClauses(connectorSpan,preparedClauses);
      if (computedAlignment.status!==clauseEvidence.connectorAlignmentStatus) {
        abstentions.push("temporal-clause-connector-alignment-mismatch:"+evidence.evidenceId+":"+candidateIndex);
        continue;
      }
      if (clauseEvidence.connectorClauseIndexes!==undefined) {
        const declared=clauseEvidence.connectorClauseIndexes;
        if (!Array.isArray(declared) ||
            declared.length!==computedAlignment.clauseIndexes.length ||
            declared.some((value,index)=>value!==computedAlignment.clauseIndexes[index])) {
          abstentions.push("temporal-clause-connector-index-mismatch:"+evidence.evidenceId+":"+candidateIndex);
          continue;
        }
      }
      if (hasCausalDirection && (
        computedAlignment.status!=="between-clauses" ||
        !computedAlignment.clauseIndexes.includes(causalDirectionCauseIndex!) ||
        !computedAlignment.clauseIndexes.includes(causalDirectionEffectIndex!)
      )) {
        abstentions.push("causal-clause-connector-not-between-cause-and-effect:"+evidence.evidenceId+":"+candidateIndex);
        continue;
      }
    } else if (hasCausalDirection && clauseEvidence.connectorAlignmentStatus!=="not-present") {
      abstentions.push("causal-clause-connector-missing-or-inconsistent:"+evidence.evidenceId+":"+candidateIndex);
      continue;
    }
    const orderedClauses=preparedClauses.sort((left,right)=>left.start-right.start || left.end-right.end);
    const mapped=orderedClauses.map(clause=>({
      clause,
      matches:events.filter(event=>
        event.predicateStartUtf16>=clause.start &&
        event.predicateEndUtf16<=clause.end
      )
    }));
    if (mapped.some(item=>item.matches.length!==1)) {
      abstentions.push("temporal-clause-event-mapping-not-unique:"+evidence.evidenceId+":"+candidateIndex);
      continue;
    }
    const left=mapped[0]!.matches[0]!;
    const right=mapped[1]!.matches[0]!;
    if (left.id===right.id) {
      abstentions.push("temporal-clause-events-not-distinct:"+evidence.evidenceId+":"+candidateIndex);
      continue;
    }
    let emittedRelationKind: NarrativeRelation["kind"] = relationKind;
    let relationFrom = left.id;
    let relationTo = right.id;
    if (hasCausalDirection) {
      const cause = mapped.find(item =>
        item.clause.sourceIndex === causalDirectionCauseIndex
      )?.matches[0];
      const effect = mapped.find(item =>
        item.clause.sourceIndex === causalDirectionEffectIndex
      )?.matches[0];
      if (!cause || !effect || cause.id === effect.id) {
        abstentions.push("causal-clause-direction-event-mapping-invalid:" + evidence.evidenceId + ":" + candidateIndex);
        continue;
      }
      emittedRelationKind = "causes";
      relationFrom = cause.id;
      relationTo = effect.id;
    }
    const sourceProvenance=[
      evidence.evidenceId,
      evidence.engineVersion,
      ...evidence.provenance,
      provenance.sourceReference,
      provenance.reviewEvidenceReference,
      ...reviewers,
      provenance.reviewedAt,
      provenance.resourceSha256,
      ...(typeof clauseEvidence.construction==="string"
        ? ["clause-construction:"+clauseEvidence.construction] : ""),
      ...orderedClauses.map(item=>"clause-role:"+item.role),
      ...(hasCausalDirection ? [
        "causal-direction:cause-clause:" + causalDirectionCauseIndex,
        "causal-direction:effect-clause:" + causalDirectionEffectIndex
      ] : "")
    ];
    const deduplicatedProvenance=Object.freeze([...new Set(sourceProvenance)]);
    const clauseEvidenceIdPrefix = relationKind === "causal-context"
      ? "causal-clause"
      : "temporal-clause";
    const relationEvidence=orderedClauses.map((clause,index)=>Object.freeze({
      startUtf16:clause.start,
      endUtf16:clause.end,
      quote:clause.quote,
      evidenceId:evidence.evidenceId+":"+clauseEvidenceIdPrefix+":"+candidateIndex+":clause:"+index,
      engine:"linguistic-specialist",
      provenance:deduplicatedProvenance
    }));
    if (connectorSpan) relationEvidence.push(Object.freeze({
      startUtf16:connectorSpan.start,
      endUtf16:connectorSpan.end,
      quote:connectorSpan.quote,
      evidenceId:evidence.evidenceId+":"+clauseEvidenceIdPrefix+":"+candidateIndex+":connector",
      engine:"linguistic-specialist",
      provenance:deduplicatedProvenance
    }));
    output.push(Object.freeze({
      id:emittedRelationKind+":"+stableNarrativeRelationDigest(
        evidence.evidenceId+"|"+candidateIndex+"|"+relationFrom+"|"+relationTo
      ),
      from:relationFrom,
      to:relationTo,
      kind:emittedRelationKind,
      status:"candidate",
      evidence:Object.freeze(relationEvidence)
    }));
  }
  return Object.freeze(output);
}

/**
 * Extract only clause-level event candidates from actual semantic-frame engine
 * responses. Candidate evidence remains provisional even when syntax supports
 * the mapped roles; event truth and narrative relations need separate evidence.
 */
export function extractRuntime30NarrativeCandidates(
  text: string,
  languageTag: string,
  responses: readonly Runtime30EngineResponse[]
): Runtime30NarrativeExtractionResult {
  if (typeof text !== "string" || text.length === 0 ||
      typeof languageTag !== "string" || languageTag.length === 0 ||
      !Array.isArray(responses)) {
    throw new TypeError("Narrative extraction requires source text, an exact language tag and engine responses.");
  }
  const candidates: Runtime30NarrativeEventCandidate[] = [];
  const crossSegmentRelations: Runtime30NarrativeCrossSegmentRelationCandidate[] = [];
  const grammaticalEvidence: Runtime30Evidence[] = [];
  const abstentions: string[] = [];
  for (const response of responses) {
    if (!response || !Array.isArray(response.evidence)) {
      abstentions.push("invalid-engine-response");
      continue;
    }
    for (const evidence of response.evidence) {
      if (evidence.engine !== "linguistic-specialist") continue;
      if (evidence.languageTag !== languageTag) {
        if (evidence.layer==="semantic-relations" || evidence.layer==="grammatical-relations") {
          abstentions.push("language-tag-mismatch:" + evidence.evidenceId);
        }
        continue;
      }
      if (evidence.layer==="grammatical-relations") {
        grammaticalEvidence.push(evidence);
        continue;
      }
      if (evidence.layer !== "semantic-relations") continue;
      const extracted = evidenceFrom(evidence, text, languageTag, abstentions);
      if (extracted.length === 0) abstentions.push("no-source-grounded-supported-role-frame:" + evidence.evidenceId);
      candidates.push(...extracted);
      crossSegmentRelations.push(...crossSegmentRelationsFromEvidence(
        text,languageTag,evidence,extracted,abstentions
      ));
    }
  }
  const unique = new Map<string, Runtime30NarrativeEventCandidate>();
  for (const candidate of candidates) unique.set(candidate.id, candidate);
  const uniqueCandidates=Object.freeze([...unique.values()]);
  const relations=grammaticalEvidence.flatMap(evidence=>
    reviewedClauseRelationsFromEvidence(text,languageTag,evidence,uniqueCandidates,abstentions)
  );
  const uniqueRelations=new Map<string,NarrativeRelation>();
  for (const relation of relations) uniqueRelations.set(relation.id,relation);
  const uniqueCrossSegmentRelations=new Map<string,Runtime30NarrativeCrossSegmentRelationCandidate>();
  for (const relation of crossSegmentRelations) uniqueCrossSegmentRelations.set(relation.id,relation);
  return Object.freeze({
    schema:"runtime30-narrative-candidates-v1",
    languageTag,
    sourceLengthUtf16:text.length,
    candidates:uniqueCandidates,
    relations:Object.freeze([...uniqueRelations.values()]),
    crossSegmentRelations:Object.freeze([...uniqueCrossSegmentRelations.values()]),
    abstentions:Object.freeze(abstentions)
  });
}

/** Convenience integration for the orchestrator's canonical multi-engine result. */
export function extractRuntime30NarrativeCandidatesFromResult(
  text: string,
  languageTag: string,
  result: Pick<Runtime30MultiEngineResult, "responses">
): Runtime30NarrativeExtractionResult {
  if (!result || !Array.isArray(result.responses)) {
    throw new TypeError("Narrative extraction requires a valid multi-engine result.");
  }
  return extractRuntime30NarrativeCandidates(text, languageTag, result.responses);
}


/**
 * Project extracted clause candidates into the persistent narrative graph.
 * Predicate/argument spans and provisional clause-context links are transferred.
 * Explicit specialist-supplied character-state assertions are retained only as
 * candidates when exact participant, value and statement spans all match source text.
 * Semantic roles and mention nodes never establish a confirmed person identity.
 */
export function buildRuntime30NarrativeCandidateState(
  storyId: string,
  text: string,
  languageTag: string,
  extraction: Runtime30NarrativeExtractionResult
): NarrativeStoryState {
  if (!extraction || extraction.schema !== "runtime30-narrative-candidates-v1" ||
      extraction.languageTag !== languageTag || extraction.sourceLengthUtf16 !== text.length ||
      !Array.isArray(extraction.candidates)) {
    throw new TypeError("Narrative candidate integration requires matching source text and language-tagged extraction.");
  }
  const events = extraction.candidates.map(candidate => {
    if (candidate.languageTag !== languageTag ||
        typeof candidate.predicate !== "string" || candidate.predicate !== candidate.predicateQuote ||
        typeof candidate.evidenceId !== "string" || candidate.evidenceId.length === 0 ||
        candidate.arguments == null ||
        candidate.predicateStartUtf16 < 0 ||
        candidate.predicateEndUtf16 > text.length ||
        text.slice(candidate.predicateStartUtf16, candidate.predicateEndUtf16) !== candidate.predicateQuote) {
      throw new TypeError("Narrative candidate does not match the supplied source.");
    }
    const spans = [{
      startUtf16:candidate.predicateStartUtf16,
      endUtf16:candidate.predicateEndUtf16,
      quote:candidate.predicateQuote,
      evidenceId:candidate.evidenceId + ":predicate",
      engine:"linguistic-specialist",
      provenance:candidate.provenance
    }, ...candidate.arguments.map((argument: Runtime30NarrativeRoleArgument, index: number) => {
      if (typeof argument.role !== "string" || argument.role.length === 0 ||
          typeof argument.text !== "string" || argument.text !== argument.quote ||
          argument.startUtf16 < 0 || argument.endUtf16 > text.length ||
          text.slice(argument.startUtf16, argument.endUtf16) !== argument.quote) {
        throw new TypeError("Narrative argument does not match the supplied source.");
      }
      return {
        startUtf16:argument.startUtf16,
        endUtf16:argument.endUtf16,
        quote:argument.quote,
        evidenceId:candidate.evidenceId + ":argument:" + index,
        engine:"linguistic-specialist",
        provenance:candidate.provenance
      };
    })];
    return Object.freeze({
      id:candidate.id,
      predicate:candidate.predicate,
      participants:Object.freeze([] as string[]),
      arguments:Object.freeze(candidate.arguments.map((argument: Runtime30NarrativeRoleArgument) => Object.freeze({
        role:argument.role,
        text:argument.text,
        lemma:argument.lemma,
        upos:argument.upos,
        morphologyStatus:argument.morphologyStatus === "confirmed" ||
          argument.morphologyStatus === "ambiguous" ||
          argument.morphologyStatus === "conflict" ||
          argument.morphologyStatus === "unmatched" ||
          argument.morphologyStatus === "not-supplied"
            ? argument.morphologyStatus : "not-supplied",
        ...(argument.morphologyAnalyses === undefined ? {} : {
          morphologyAnalyses:argument.morphologyAnalyses
        }),
        evidence:Object.freeze([{
          startUtf16:argument.startUtf16,
          endUtf16:argument.endUtf16,
          quote:argument.quote,
          evidenceId:candidate.evidenceId + ":role:" + argument.role,
          engine:"linguistic-specialist",
          provenance:candidate.provenance
        }])
      }))),
      status:"candidate" as const,
      evidence:Object.freeze(spans)
    });
  });
  // Register source-grounded proper-name mentions as before. Also retain a
  // pronoun mention when an explicit narrative-state assertion is attached to
  // that exact participant span: its state can then persist as an unresolved
  // mention hypothesis without being assigned to a prior character identity.
  const stateMentionKeys = new Set(extraction.candidates.flatMap(
    (candidate: Runtime30NarrativeEventCandidate) =>
      (candidate.narrativeStates ?? []).map((assertion: Runtime30NarrativeStateCandidate) =>
        assertion.participantStartUtf16 + ":" + assertion.participantEndUtf16
      )
  ));
  const mentionNodes = new Map<string, NarrativeCharacter>();
  for (const event of events) {
    for (const argument of event.arguments ?? []) {
      const role = argument.role.normalize("NFKC").toLocaleLowerCase(languageTag);
      const mentionKey = argument.evidence[0]
        ? argument.evidence[0]!.startUtf16 + ":" + argument.evidence[0]!.endUtf16
        : "";
      const properNameParticipant = argument.upos === "PROPN";
      const stateBearingPronoun = argument.upos === "PRON" && stateMentionKeys.has(mentionKey);
      if ((!properNameParticipant && !stateBearingPronoun) ||
          !NARRATIVE_PARTICIPANT_ROLES.has(role)) continue;
      const mention = argument.evidence[0];
      if (!mention) continue;
      const key = mention.startUtf16 + ":" + mention.endUtf16;
      const existing = mentionNodes.get(key);
      if (existing) {
        mentionNodes.set(key, Object.freeze({
          ...existing,
          aliases: Object.freeze([...new Set([...existing.aliases, argument.text])]),
          identityStatus: "mention-only" as const
        }));
      } else {
        mentionNodes.set(key, Object.freeze({
          id: "mention-" + mention.startUtf16 + "-" + mention.endUtf16,
          aliases: Object.freeze([argument.text]),
          mentions: Object.freeze([mention]),
          identityStatus: "mention-only" as const
        }));
      }
    }
  }

  const states: NarrativeCharacterState[] = extraction.candidates.flatMap(
    (candidate: Runtime30NarrativeEventCandidate) =>
    (candidate.narrativeStates ?? []).map((assertion: Runtime30NarrativeStateCandidate) => {
      const mentionKey = assertion.participantStartUtf16 + ":" + assertion.participantEndUtf16;
      const characterId = mentionNodes.get(mentionKey)?.id;
      if (!characterId ||
          assertion.predicateStartUtf16 !== candidate.predicateStartUtf16 ||
          assertion.predicateEndUtf16 !== candidate.predicateEndUtf16 ||
          assertion.predicateQuote !== candidate.predicateQuote ||
          text.slice(assertion.predicateStartUtf16, assertion.predicateEndUtf16) !== assertion.predicateQuote ||
          text.slice(assertion.participantStartUtf16, assertion.participantEndUtf16) !== assertion.participantQuote ||
          text.slice(assertion.valueStartUtf16, assertion.valueEndUtf16) !== assertion.valueQuote ||
          text.slice(assertion.evidenceStartUtf16, assertion.evidenceEndUtf16) !== assertion.evidenceQuote ||
          !assertion.evidenceQuote.includes(assertion.participantQuote) ||
          !assertion.evidenceQuote.includes(assertion.valueQuote)) {
        throw new TypeError("Narrative state candidate lost its exact participant, value or statement evidence.");
      }
      return Object.freeze({
        characterId,
        attribute: assertion.attribute,
        value: assertion.value,
        atEventId: candidate.id,
        status: "candidate" as const,
        evidence: Object.freeze([Object.freeze({
          startUtf16: assertion.evidenceStartUtf16,
          endUtf16: assertion.evidenceEndUtf16,
          quote: assertion.evidenceQuote,
          evidenceId: assertion.evidenceId,
          engine: "linguistic-specialist",
          provenance: assertion.provenance,
        })]),
      });
    })
  );
  const explicitRelations = extraction.relations ?? [];
  const discourseCueRelations = inferRuntime30NarrativeDiscourseCueRelations(
    text, languageTag, events, explicitRelations
  );
  return buildRuntime30NarrativeState({
    storyId, languageTag, text,
    characters:Object.freeze([...mentionNodes.values()]),
    events:Object.freeze(events),
    relations:Object.freeze([...explicitRelations, ...discourseCueRelations]),
    states:Object.freeze(states)
  });
}
