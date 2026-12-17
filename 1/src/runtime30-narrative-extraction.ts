/**
 * RUNTIME-30 — conservative narrative candidate extraction from reviewed
 * semantic-frame evidence emitted by the linguistic specialist engine.
 *
 * This adapter does not promote candidates to facts, infer cross-sentence
 * identity, or invent causal/temporal links. It only projects exact predicate
 * and argument spans that the semantic-relations engine already grounded.
 */
import type { Runtime30EngineResponse, Runtime30Evidence } from "./language-engine-contracts.js";
import type { Runtime30MultiEngineResult } from "./runtime30-multi-engine-orchestrator.js";
import {
  buildRuntime30NarrativeState,
  type NarrativeCharacter,
  type NarrativeMorphologyAnalysis,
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
function evidenceFrom(value: unknown, text: string, languageTag: string): Runtime30NarrativeEventCandidate[] {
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
    const predicateValue = frame.relations
      .map(item => record(item)?.predicate)
      .find(item => item !== undefined);
    const predicate = record(predicateValue);
    const predicateSpan = span(predicate, text);
    const declaredSpan = evidence.span;
    const predicateInsideEvidence = predicateSpan !== undefined &&
      (declaredSpan === undefined || (predicateSpan.start >= declaredSpan.start && predicateSpan.end <= declaredSpan.end));
    const predicateText = stringField(predicate?.text);
    const predicateLemma = stringField(predicate?.lemma);
    const predicateUpos = stringField(predicate?.upos);
    const frameId = stringField(frame.frameId);
    const frameLabel = stringField(frame.frameLabel);
    if (!predicateSpan || !predicateInsideEvidence || !predicateText || predicateSpan.quote !== predicateText ||
        !predicateLemma || !predicateUpos || !frameId || !frameLabel) continue;
    const args: Runtime30NarrativeRoleArgument[] = [];
    for (const rawRelation of frame.relations) {
      const relation = record(rawRelation);
      if (!relation || relation.supported !== true) continue;
      const role = stringField(relation.semanticRole);
      const relationPredicate = span(relation.predicate, text);
      if (!relationPredicate || relationPredicate.start !== predicateSpan.start || relationPredicate.end !== predicateSpan.end) continue;
      const argument = record(relation.argument);
      const argumentSpan = span(argument, text);
      const argumentText = stringField(argument?.text);
      const lemma = stringField(argument?.lemma);
      const upos = stringField(argument?.upos);
      if (!role || !argumentSpan || (declaredSpan !== undefined &&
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
      evidenceId:evidence.evidenceId,
      engineVersion:evidence.engineVersion,
      provenance:Object.freeze([...provenance]),
      limitation:"single-clause-candidate-no-cross-sentence-resolution"
    }));
  }
  return output;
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
  const abstentions: string[] = [];
  for (const response of responses) {
    if (!response || !Array.isArray(response.evidence)) {
      abstentions.push("invalid-engine-response");
      continue;
    }
    for (const evidence of response.evidence) {
      if (evidence.layer !== "semantic-relations" || evidence.engine !== "linguistic-specialist") continue;
      if (evidence.languageTag !== languageTag) {
        abstentions.push("language-tag-mismatch:" + evidence.evidenceId);
        continue;
      }
      const extracted = evidenceFrom(evidence, text, languageTag);
      if (extracted.length === 0) abstentions.push("no-source-grounded-supported-role-frame:" + evidence.evidenceId);
      candidates.push(...extracted);
    }
  }
  const unique = new Map<string, Runtime30NarrativeEventCandidate>();
  for (const candidate of candidates) unique.set(candidate.id, candidate);
  return Object.freeze({
    schema:"runtime30-narrative-candidates-v1",
    languageTag,
    sourceLengthUtf16:text.length,
    candidates:Object.freeze([...unique.values()]),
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
 * Only predicate/argument source spans are transferred. Participants, identity
 * links, time, causal edges and character states stay empty until independent
 * evidence resolves them; semantic roles are not automatically people.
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
  // Register one provisional mention node per exact proper-noun participant
  // span. These records make source-grounded antecedents addressable by the
  // reference resolver; they are deliberately NOT merged by alias text and do
  // not assert that two mentions refer to the same person or even to a person.
  const participantRoles = new Set([
    "agent", "actor", "patient", "undergoer", "experiencer", "stimulus",
    "recipient", "beneficiary", "speaker", "addressee", "theme",
    "protagonist", "antagonist", "co-agent", "co-patient"
  ]);
  const mentionNodes = new Map<string, NarrativeCharacter>();
  for (const event of events) {
    for (const argument of event.arguments ?? []) {
      const role = argument.role.normalize("NFKC").toLocaleLowerCase(languageTag);
      if (argument.upos !== "PROPN" || !participantRoles.has(role)) continue;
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

  return buildRuntime30NarrativeState({
    storyId, languageTag, text,
    characters:Object.freeze([...mentionNodes.values()]),
    events:Object.freeze(events),
    relations:Object.freeze([]),
    states:Object.freeze([])
  });
}
