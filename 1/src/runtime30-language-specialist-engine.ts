/**
 * RUNTIME-30 — adapter from the project-owned language document runtime
 * to the common specialist-engine evidence contract.
 *
 * Only configured/reviewed resources can yield linguistic candidates. Empty
 * resource sets produce explicit abstention diagnostics, never invented parses.
 */
import { MAX_LANGUAGE_PRAGMATICS_CONTEXT_WINDOW_UNITS } from "./language-pragmatics.js";
import { selectApprovedLanguageSemanticContextEntriesForExactLocale } from "./language-semantic-context.js";
import {
  trainRuntime30SpecialistCorpusProfiles,
  type Runtime30SpecialistCorpusTrainingResult,
  type Runtime30SpecialistTrainingLayer,
} from "./runtime30-specialist-corpus-training.js";
import { resolveLanguageTag } from "./language-catalog.js";
import {
  processLanguageDocument,
  type LanguageDocumentRuntimeInput,
  type LanguageDocumentRuntimeComplete,
  type LanguageDocumentRuntimeFailure,
  type LanguageDocumentRuntimeResult,
} from "./language-document-runtime.js";
import type {
  Runtime30EngineRequest,
  Runtime30EngineResponse,
  Runtime30Evidence,
  Runtime30Layer,
  Runtime30LinguisticSpecialistEngine,
} from "./language-engine-contracts.js";

type RuntimeResourceOptions = Partial<Pick<LanguageDocumentRuntimeInput,
  | "approvedLexiconEntries"
  | "approvedMorphologyEntries"
  | "approvedMorphologyParadigmRules"
  | "approvedSyntaxEntries"
  | "approvedSemanticContextEntries"
  | "approvedSemanticRelationEntries"
  | "approvedPragmaticsEntries"
  | "limits"
>>;

export interface Runtime30LanguageSpecialistEngineOptions {
  readonly resources?: RuntimeResourceOptions;
  readonly runtime?: (input: LanguageDocumentRuntimeInput) => LanguageDocumentRuntimeResult;
  readonly projectId?: string;
  readonly documentIdPrefix?: string;
  /** Private corpus-pretraining checkpoint. Its features remain provisional, never gold parses. */
  readonly corpusPretraining?: Runtime30SpecialistCorpusTrainingResult;
  /** SHA-256 of the private checkpoint artifact, when supplied by the loader. */
  readonly corpusPretrainingSha256?: string;
}

const DISTRIBUTIONAL_MIN_PROFILE_SOURCES = 2;
const DISTRIBUTIONAL_MIN_MATCHED_DOCUMENT_SUPPORT = 2;
const DISTRIBUTIONAL_MIN_MATCHED_INDEPENDENT_SOURCE_SUPPORT = 2;
const DISTRIBUTIONAL_MIN_MATCHED_FEATURE_COVERAGE = 0.1;

const PROFILE_LAYERS: readonly {
  readonly key: keyof Pick<LanguageDocumentRuntimeComplete,
    "morphologyProfiles" | "syntaxProfiles" | "grammaticalRelationProfiles" |
    "semanticContextProfiles" | "semanticRelationProfiles" | "pragmaticsProfiles" | "interpretationProfiles">;
  readonly layer: Runtime30Layer;
}[] = [
  {key:"morphologyProfiles",layer:"morphology"},
  {key:"syntaxProfiles",layer:"syntax"},
  {key:"grammaticalRelationProfiles",layer:"grammatical-relations"},
  {key:"semanticContextProfiles",layer:"semantics"},
  {key:"semanticRelationProfiles",layer:"semantic-relations"},
  {key:"pragmaticsProfiles",layer:"pragmatics"},
  {key:"interpretationProfiles",layer:"ambiguity"},
];


function collectSemanticContextProvenance(analysis: unknown): string[] {
  if (analysis === null || typeof analysis !== "object" || Array.isArray(analysis)) return [];
  const occurrences = (analysis as Record<string, unknown>).occurrences;
  if (!Array.isArray(occurrences)) return [];
  const values = new Set<string>();
  const add = (value: unknown): void => {
    if (typeof value === "string" && value.length > 0) values.add(value);
  };
  for (const occurrence of occurrences) {
    if (occurrence === null || typeof occurrence !== "object" || Array.isArray(occurrence)) continue;
    const candidates = (occurrence as Record<string, unknown>).candidates;
    if (!Array.isArray(candidates)) continue;
    for (const candidate of candidates) {
      if (candidate === null || typeof candidate !== "object" || Array.isArray(candidate)) continue;
      const provenance = (candidate as Record<string, unknown>).provenance;
      if (provenance === null || typeof provenance !== "object" || Array.isArray(provenance)) continue;
      const record = provenance as Record<string, unknown>;
      for (const field of [
        "resourceId", "resourceSha256", "sourceReference",
        "reviewEvidenceReference", "reviewedAt", "reviewMode"
      ]) add(record[field]);
      for (const field of ["reviewerReferences", "aiReviewReferences"]) {
        const references = record[field];
        if (Array.isArray(references)) for (const reference of references) add(reference);
      }
    }
  }
  return [...values].sort();
}

function resourcesForExactLocale(
  resources: RuntimeResourceOptions,
  languageTag: string
): RuntimeResourceOptions {
  const {
    approvedSemanticContextEntries,
    approvedLexiconEntries,
    ...otherResources
  } = resources;
  const resolved = resolveLanguageTag(languageTag);
  const semanticEntries = approvedSemanticContextEntries === undefined
    ? undefined
    : selectApprovedLanguageSemanticContextEntriesForExactLocale(
        approvedSemanticContextEntries,
        languageTag
      );
  const lexiconEntries = approvedLexiconEntries === undefined || resolved.status !== "catalogued"
    ? undefined
    : approvedLexiconEntries.filter(entry =>
        entry.languageTag === resolved.baseLanguage &&
        entry.variantTag === resolved.canonicalTag
      );
  return {
    ...otherResources,
    ...(semanticEntries === undefined || semanticEntries === null
      ? {}
      : { approvedSemanticContextEntries: semanticEntries }),
    ...(lexiconEntries === undefined || lexiconEntries.length === 0
      ? {}
      : { approvedLexiconEntries: lexiconEntries })
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Some specialist runtimes report source.textLengthUtf16 in the same absolute
 * coordinate frame as source.endUtf16; others already report the selected
 * paragraph/segment length. Rebase only the former. A local length can be
 * smaller than an absolute end offset when the source segment begins after
 * caller-supplied context.
 */
function rebaseSourceTextLength(source: unknown, offset: number): unknown {
  if (!isRecord(source)) return undefined;
  const length = source.textLengthUtf16;
  const end = source.endUtf16;
  if (typeof length !== "number" || !Number.isSafeInteger(length) ||
      typeof end !== "number" || !Number.isSafeInteger(end)) return length;
  return length >= end ? Math.max(0, length - offset) : length;
}

/**
 * Semantic relation analyses are produced from the combined context+target
 * document. Rebase every source-bearing predicate/argument span to the target
 * segment before publishing it through the engine contract.
 */
function rebaseSemanticRelationPayload(analysis: unknown, offset: number): unknown {
  if (!isRecord(analysis)) return analysis;
  const rebaseSpan = (value: unknown): unknown => {
    if (!isRecord(value)) return value;
    const start = value.startUtf16;
    const end = value.endUtf16;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
        typeof start !== "number" || typeof end !== "number") return value;
    return { ...value, startUtf16: start - offset, endUtf16: end - offset };
  };
  const source = isRecord(analysis.source)
    ? {
        ...analysis.source,
        startUtf16: typeof analysis.source.startUtf16 === "number"
          ? analysis.source.startUtf16 - offset : analysis.source.startUtf16,
        endUtf16: typeof analysis.source.endUtf16 === "number"
          ? analysis.source.endUtf16 - offset : analysis.source.endUtf16,
        ...(typeof analysis.source.textLengthUtf16 === "number"
          ? { textLengthUtf16: rebaseSourceTextLength(analysis.source, offset) }
          : {}),
      }
    : analysis.source;
  const candidates = Array.isArray(analysis.candidates)
    ? analysis.candidates.map(rawCandidate => {
        if (!isRecord(rawCandidate) || !Array.isArray(rawCandidate.relations)) return rawCandidate;
        return {
          ...rawCandidate,
          relations: rawCandidate.relations.map(rawRelation => {
            if (!isRecord(rawRelation)) return rawRelation;
            return {
              ...rawRelation,
              predicate: rebaseSpan(rawRelation.predicate),
              argument: rebaseSpan(rawRelation.argument),
            };
          }),
          ...(rawCandidate.narrativeStates === undefined ? {} : {
            narrativeStates: Array.isArray(rawCandidate.narrativeStates)
              ? rawCandidate.narrativeStates.map(rawState => {
                  if (!isRecord(rawState)) return rawState;
                  return {
                    ...rawState,
                    predicate: rebaseSpan(rawState.predicate),
                    subject: rebaseSpan(rawState.subject),
                    value: rebaseSpan(rawState.value),
                    evidence: rebaseSpan(rawState.evidence),
                  };
                })
              : rawCandidate.narrativeStates
          }),
        };
      })
    : analysis.candidates;
  return { ...analysis, source, candidates };
}

/** Rebase reviewed clause/connector spans to the exact requested segment. */
function rebaseGrammaticalRelationPayload(analysis: unknown, offset: number): unknown {
  if (!isRecord(analysis)) return analysis;
  const rebaseSpan = (value: unknown): unknown => {
    if (!isRecord(value)) return value;
    const start = value.startUtf16;
    const end = value.endUtf16;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
        typeof start !== "number" || typeof end !== "number") return value;
    return { ...value,startUtf16:start-offset,endUtf16:end-offset };
  };
  const source = isRecord(analysis.source)
    ? {
        ...analysis.source,
        startUtf16:typeof analysis.source.startUtf16==="number"
          ? analysis.source.startUtf16-offset : analysis.source.startUtf16,
        endUtf16:typeof analysis.source.endUtf16==="number"
          ? analysis.source.endUtf16-offset : analysis.source.endUtf16,
        ...(typeof analysis.source.textLengthUtf16==="number"
          ? {textLengthUtf16:rebaseSourceTextLength(analysis.source,offset)} : {})
      }
    : analysis.source;
  const candidates = Array.isArray(analysis.candidates)
    ? analysis.candidates.map(rawCandidate=>{
        if (!isRecord(rawCandidate) || !isRecord(rawCandidate.clauseEvidence)) return rawCandidate;
        const clauseEvidence = rawCandidate.clauseEvidence;
        return {
          ...rawCandidate,
          relations:Array.isArray(rawCandidate.relations)
            ? rawCandidate.relations.map(rawRelation=>{
                if (!isRecord(rawRelation)) return rawRelation;
                return {
                  ...rawRelation,
                  dependent:rebaseSpan(rawRelation.dependent),
                  head:rebaseSpan(rawRelation.head)
                };
              })
            : rawCandidate.relations,
          clauseEvidence:{
            ...clauseEvidence,
            clauses:Array.isArray(clauseEvidence.clauses)
              ? clauseEvidence.clauses.map(rebaseSpan) : clauseEvidence.clauses,
            ...(clauseEvidence.connector===undefined
              ? {} : {connector:rebaseSpan(clauseEvidence.connector)})
          }
        };
      })
    : analysis.candidates;
  return {...analysis,source,candidates};
}

/**
 * A completed/partial layer execution is not itself linguistic evidence.
 * Candidate status requires an actual reviewed match or annotation in that
 * layer's result; a no-match/empty partial result must remain an abstention.
 */
function hasLayerSpecificEvidence(layer: Runtime30Layer, analysis: unknown): boolean {
  if (!isRecord(analysis)) return false;
  const rows = (key: string): readonly unknown[] =>
    Array.isArray(analysis[key]) ? analysis[key] as readonly unknown[] : [];
  const hasCandidates = (value: unknown): boolean =>
    isRecord(value) && Array.isArray(value.candidates) && value.candidates.length > 0;

  switch (layer) {
    case "morphology":
      return rows("tokens").some(token => isRecord(token) &&
        (token.status === "analyzed" || token.status === "ambiguous") &&
        hasCandidates(token));
    case "syntax":
      return rows("sentences").some(sentence => hasCandidates(sentence));
    case "grammatical-relations":
      return rows("candidates").some(candidate => isRecord(candidate) &&
        ((Array.isArray(candidate.relations) && candidate.relations.length > 0) ||
         (candidate.clauseEvidence !== null && candidate.clauseEvidence !== undefined)));
    case "semantics":
      return rows("occurrences").some(occurrence => hasCandidates(occurrence));
    case "semantic-relations":
      return rows("candidates").some(candidate => isRecord(candidate) &&
        Array.isArray(candidate.relations) && candidate.relations.length > 0);
    case "pragmatics":
      return rows("occurrences").some(occurrence => hasCandidates(occurrence));
    case "ambiguity":
      return rows("senseDecisions").length > 0 ||
        rows("semanticRoleDecisions").length > 0 ||
        rows("pragmaticDecisions").length > 0 ||
        rows("findings").some(finding => isRecord(finding) && finding.severity === "conflict");
    default:
      return false;
  }
}

function statusForAnalysis(layer: Runtime30Layer, analysis: unknown): Runtime30Evidence["status"] {
  if (isRecord(analysis) && analysis.status === "unavailable") return "unavailable";
  return hasLayerSpecificEvidence(layer, analysis) ? "candidate" : "abstained";
}

export class Runtime30LanguageDocumentSpecialistEngine implements Runtime30LinguisticSpecialistEngine {
  readonly kind = "linguistic-specialist" as const;
  readonly #resources: RuntimeResourceOptions;
  readonly #runtime: (input: LanguageDocumentRuntimeInput) => LanguageDocumentRuntimeResult;
  readonly #projectId: string;
  readonly #documentIdPrefix: string;
  readonly #corpusPretraining: Runtime30SpecialistCorpusTrainingResult | undefined;
  readonly #corpusPretrainingSha256: string | undefined;
  #requestSequence = 0;

  constructor(options: Runtime30LanguageSpecialistEngineOptions = {}) {
    this.#resources = options.resources ?? {};
    this.#runtime = options.runtime ?? processLanguageDocument;
    this.#projectId = options.projectId ?? "runtime30-specialist";
    this.#documentIdPrefix = options.documentIdPrefix ?? "analysis";
    this.#corpusPretraining = options.corpusPretraining;
    if (options.corpusPretrainingSha256 !== undefined &&
        !/^[a-f0-9]{64}$/i.test(options.corpusPretrainingSha256)) {
      throw new TypeError("Specialist corpus checkpoint SHA-256 must be a 64-character hexadecimal digest.");
    }
    this.#corpusPretrainingSha256 = options.corpusPretrainingSha256?.toLowerCase();
  }

  async analyze(request: Runtime30EngineRequest, signal?: AbortSignal): Promise<Runtime30EngineResponse> {
    if (signal?.aborted) throw Object.assign(new Error("Engine analysis was cancelled."), { code: "ENGINE_ABORTED" });
    const requested = new Set(request.requestedLayers);
    const supportedRequestedLayers = PROFILE_LAYERS.some(item => requested.has(item.layer)) ||
      requested.has("idioms") || requested.has("cultural-pragmatics");
    if (!supportedRequestedLayers) {
      return {
        engine: "linguistic-specialist",
        engineVersion: "language-document-runtime@not-invoked",
        evidence: [],
        diagnostics: ["No linguistic-specialist layer was requested; specialist parsing was skipped."],
      };
    }
    const language = resolveLanguageTag(request.languageTag);
    if (language.status !== "catalogued" || language.canonicalTag !== request.languageTag) {
      return {
        engine: "linguistic-specialist",
        engineVersion: "language-document-runtime@not-invoked",
        evidence: [],
        diagnostics: ["Specialist analysis abstained: requested language tag is not an exact canonical RUNTIME-30 catalogue entry."],
      };
    }
    const contextBefore = request.contextBefore ?? "";
    const narrativeContext = request.narrativeContext ?? "";
    const contextAfter = request.contextAfter ?? "";
    const narrativeContextSeparator = narrativeContext.length > 0
      ? "\n\n" + narrativeContext + "\n\n"
      : "";
    const combinedText = contextBefore + narrativeContextSeparator + request.text + contextAfter;
    const contextAccepted = combinedText.length <= MAX_LANGUAGE_PRAGMATICS_CONTEXT_WINDOW_UNITS;
    const analysisText = contextAccepted ? combinedText : request.text;
    const targetStartUtf16 = contextAccepted
      ? contextBefore.length + narrativeContextSeparator.length
      : 0;
    const distributionalText = contextBefore + request.text + contextAfter;
    const distributionalContextAccepted = contextAccepted &&
      distributionalText.length <= MAX_LANGUAGE_PRAGMATICS_CONTEXT_WINDOW_UNITS;
    const targetEndUtf16 = targetStartUtf16 + request.text.length;
    const bytes = new TextEncoder().encode(analysisText);
    const requestSequence = ++this.#requestSequence;
    const result = this.#runtime({
      ...resourcesForExactLocale(this.#resources, request.languageTag),
      projectId: this.#projectId,
      documentId: this.#documentIdPrefix + "-" + requestSequence + "-" + analysisText.length,
      revision: 1,
      fileName: "runtime30-analysis.txt",
      bytes,
      languageTag: request.languageTag,
    });
    if (signal?.aborted) throw Object.assign(new Error("Engine analysis was cancelled."), { code: "ENGINE_ABORTED" });
    if (result.status === "rejected" || result.status === "unavailable") {
      const failure = result as LanguageDocumentRuntimeFailure;
      return {
        engine: "linguistic-specialist",
        engineVersion: failure.engineVersion,
        evidence: [],
        // Runtime error messages may echo source fragments; expose only the stable error code.
        diagnostics: [failure.error.code + ": analysis rejected; details withheld to protect source text."],
      };
    }
    const complete = result as LanguageDocumentRuntimeComplete;

    const evidence: Runtime30Evidence[] = [];
    for (const descriptor of PROFILE_LAYERS) {
      if (signal?.aborted) throw Object.assign(new Error("Engine analysis was cancelled."), { code: "ENGINE_ABORTED" });
      if (!requested.has(descriptor.layer)) continue;
      const profiles = complete[descriptor.key] as readonly {
        readonly nodeId: string;
        readonly startUtf16: number;
        readonly endUtf16: number;
        readonly analysis: { readonly status: string };
      }[];
      const targetProfiles = profiles.filter(profile => profile.startUtf16 < targetEndUtf16 && profile.endUtf16 > targetStartUtf16);
      if (targetProfiles.length === 0) {
        evidence.push({
          evidenceId: "specialist:" + descriptor.layer + ":unavailable:" + request.languageTag + ":" + requestSequence,
          engine: "linguistic-specialist",
          engineVersion: complete.engineVersion,
          languageTag: request.languageTag,
          layer: descriptor.layer,
          status: "unavailable",
          payload: {status:"unavailable",reason:"no-reviewed-resource-or-matching-analysis"},
          scoreMeaning: "explicit resource availability state; not a linguistic judgment",
          sourceKind: "project-owned",
          provenance: ["language-document-runtime@" + complete.engineVersion],
          abstentionReason: "No reviewed resource or matching analysis is available for this requested layer.",
        });
        continue;
      }
      for (let index = 0; index < targetProfiles.length; index++) {
        const profile = targetProfiles[index];
        if (!profile) continue;
        const semanticProvenance = descriptor.layer === "semantics"
          ? collectSemanticContextProvenance(profile.analysis)
          : [];
        const evidenceStatus = statusForAnalysis(descriptor.layer, profile.analysis);
        evidence.push({
          evidenceId: "specialist:" + descriptor.layer + ":" + requestSequence + ":" + profile.nodeId + ":" + index + ":" + profile.startUtf16,
          engine: "linguistic-specialist",
          engineVersion: complete.engineVersion,
          languageTag: request.languageTag,
          layer: descriptor.layer,
          status: evidenceStatus,
          span: {start:Math.max(profile.startUtf16,targetStartUtf16)-targetStartUtf16,end:Math.min(profile.endUtf16,targetEndUtf16)-targetStartUtf16},
          payload: descriptor.layer === "semantic-relations"
            ? rebaseSemanticRelationPayload(profile.analysis, targetStartUtf16)
            : descriptor.layer === "grammatical-relations"
              ? rebaseGrammaticalRelationPayload(profile.analysis,targetStartUtf16)
              : profile.analysis,
          scoreMeaning: "resource-backed rule/lexicon analysis status; not a calibrated probability",
          sourceKind: "project-owned",
          provenance: [...new Set([
            "language-document-runtime@" + complete.engineVersion,
            profile.nodeId,
            ...semanticProvenance
          ])],
          ...(evidenceStatus === "unavailable"
            ? {abstentionReason:"No reviewed resource produced an analysis."}
            : evidenceStatus === "abstained"
              ? {abstentionReason:"The layer ran but produced no matching reviewed annotation for the selected text."}
              : {}),
        });
      }
    }
    const pragmaticsProfiles = complete.pragmaticsProfiles.filter(profile =>
      profile.startUtf16 < targetEndUtf16 && profile.endUtf16 > targetStartUtf16
    );
    for (const layer of ["idioms", "cultural-pragmatics"] as const) {
      if (!requested.has(layer)) continue;
      if (pragmaticsProfiles.length === 0) {
        evidence.push({
          evidenceId: "specialist:" + layer + ":unavailable:" + request.languageTag + ":" + requestSequence,
          engine: "linguistic-specialist",
          engineVersion: complete.engineVersion,
          languageTag: request.languageTag,
          layer,
          status: "unavailable",
          payload: {status:"unavailable",reason:"no-reviewed-exact-locale-idiom-or-cultural-pragmatics-resource"},
          scoreMeaning: "explicit resource availability state; not a linguistic judgment",
          sourceKind: "project-owned",
          provenance: ["language-document-runtime@" + complete.engineVersion],
          abstentionReason: "No reviewed exact-locale idiom or cultural-pragmatics profile is available.",
        });
        continue;
      }
      for (const profile of pragmaticsProfiles) {
        const analysis = profile.analysis;
        const overlapStart = Math.max(profile.startUtf16,targetStartUtf16);
        const overlapEnd = Math.min(profile.endUtf16,targetEndUtf16);
        const occurrences = analysis.status === "complete" || analysis.status === "partial"
          ? analysis.occurrences.filter(occurrence =>
              occurrence.startUtf16 < overlapEnd && occurrence.endUtf16 > overlapStart
            )
          : [];
        const matches = occurrences.filter(occurrence => occurrence.candidates.some(candidate =>
          layer === "idioms"
            ? candidate.patternType === "idiom" || candidate.patternType === "figurative-expression"
            : Boolean(candidate.culturalNote) || candidate.register === "region-marked"
        ));
        const provenance = new Set<string>(["language-document-runtime@" + complete.engineVersion,profile.nodeId]);
        for (const occurrence of matches) for (const candidate of occurrence.candidates) {
          if (layer === "idioms" && candidate.patternType !== "idiom" && candidate.patternType !== "figurative-expression") continue;
          if (layer === "cultural-pragmatics" && !candidate.culturalNote && candidate.register !== "region-marked") continue;
          provenance.add(candidate.provenance.resourceId);
          provenance.add(candidate.provenance.resourceSha256);
          provenance.add(candidate.provenance.sourceReference);
          provenance.add(candidate.provenance.reviewEvidenceReference);
          provenance.add(candidate.provenance.reviewedAt);
          if ("reviewMode" in candidate.provenance) provenance.add(candidate.provenance.reviewMode);
          if ("aiReviewReferences" in candidate.provenance && candidate.provenance.aiReviewReferences !== undefined) {
            for (const reference of candidate.provenance.aiReviewReferences) provenance.add(reference);
          }
          for (const reviewer of candidate.provenance.reviewerReferences) provenance.add(reviewer);
        }
        const unavailable = analysis.status === "unavailable";
        evidence.push({
          evidenceId: "specialist:" + layer + ":" + requestSequence + ":" + profile.nodeId + ":" + profile.sentenceIndex,
          engine: "linguistic-specialist",
          engineVersion: complete.engineVersion,
          languageTag: request.languageTag,
          layer,
          status: unavailable ? "unavailable" : matches.length > 0 ? "candidate" : "abstained",
          span: {start:overlapStart-targetStartUtf16,end:overlapEnd-targetStartUtf16},
          payload: {
            status: analysis.status,
            matchCount: matches.length,
            occurrences: matches,
            coverage: analysis.status === "complete" || analysis.status === "partial" ? analysis.coverage : null,
            culturalNotes: layer === "cultural-pragmatics"
              ? matches.flatMap(occurrence => occurrence.candidates.map(candidate => candidate.culturalNote).filter((note): note is string => typeof note === "string" && note.length > 0))
              : [],
            interpretationScope: layer === "idioms"
              ? "reviewed idiom/figurative-expression patterns with sentence context"
              : "explicit source-backed cultural notes and region-marked register only; never a universal claim about a community"
          },
          scoreMeaning: "exact-locale reviewed expression and context evidence; not a calibrated probability",
          sourceKind: "project-owned",
          provenance: [...provenance],
          ...(unavailable
            ? {abstentionReason:"The exact-locale idiom/pragmatics resource is unavailable."}
            : matches.length === 0
              ? {abstentionReason:"No reviewed exact-locale idiom or cultural-pragmatics pattern matched the selected text."}
              : {}),
        });
      }
    }
    // Corpus pretraining is consumed only as hash-matched distributional evidence.
    // It cannot create reviewed parses, resolve contradictions, or become "supported".
    if (this.#corpusPretraining) {
      const distributional = this.#buildDistributionalEvidence(
        request,
        requestSequence,
        complete.engineVersion,
        distributionalText,
        distributionalContextAccepted,
        contextBefore.length,
        contextAfter.length,
      );
      evidence.push(...distributional);
    }
    const diagnostics = [
      ...complete.warnings,
      ...complete.limitations,
      ...(this.#corpusPretraining && !this.#corpusPretrainingSha256
        ? ["Corpus-pretraining checkpoint digest was not supplied; distributional evidence is provisional and its artifact integrity is not independently verified by this adapter."]
        : []),
      ...(!contextAccepted ? ["External context was omitted because the combined context window exceeded the configured UTF-16 limit."] : []),
      ...((contextBefore.length > 0 || contextAfter.length > 0) ? ["Caller-supplied context text is interpreted as belonging to the exact requested languageTag; mixed-locale context is not detected automatically."] : []),
      ...(narrativeContext.length > 0 ? ["A derived prior-story graph was supplied as structured context; it is not source evidence and is kept separate from statistical scoring."] : []),
      ...(evidence.length === 0 || evidence.every(item => item.status === "unavailable") ? ["Requested linguistic layers have no reviewed matching resource; explicit abstentions are preserved."] : []),
    ];
    return {
      engine: "linguistic-specialist",
      engineVersion: complete.engineVersion,
      evidence,
      diagnostics,
    };
  }

  #buildDistributionalEvidence(
    request: Runtime30EngineRequest,
    requestSequence: number,
    runtimeVersion: string,
    analysisText: string,
    contextAccepted: boolean,
    contextBeforeUtf16Units: number,
    contextAfterUtf16Units: number,
  ): Runtime30Evidence[] {
    const checkpoint = this.#corpusPretraining;
    if (!checkpoint) return [];
    const requested = new Set(request.requestedLayers);
    const resolution = resolveLanguageTag(request.languageTag);
    if (resolution.status !== "catalogued") return [];
    const baseLanguageTag = resolution.baseLanguage;
    const canonicalRequestedTag = resolution.canonicalTag;
    // Resolve aliases through the curated catalogue (e.g. nb/nn -> no).
    // Never borrow a sibling regional profile: only exact locale or canonical base.
    const profile = checkpoint.languages.find(item => item.languageTag === canonicalRequestedTag)
      ?? checkpoint.languages.find(item => item.languageTag === baseLanguageTag);
    if (!profile) return [];
    const profileResolution = profile.languageTag === canonicalRequestedTag
      ? "exact-locale"
      : "base-language-fallback";
    const layers: readonly Runtime30SpecialistTrainingLayer[] = [
      "morphology", "syntax", "grammatical-relations", "semantics",
      "semantic-relations", "pragmatics", "cultural-pragmatics", "idioms", "ambiguity",
    ];
    const requestedProfileLayers = layers.filter(layer => requested.has(layer));
    if (requestedProfileLayers.length === 0) return [];
    const observed = trainRuntime30SpecialistCorpusProfiles([{
      sourceId: "runtime-inference-target",
      languageTag: profile.languageTag,
      text: request.text,
    }], undefined, requestedProfileLayers);
    const observedLanguage = observed.languages[0];
    if (!observedLanguage) return [];

    // Keep target-fragment matches separate from contextual matches. Context may
    // add useful co-occurrence signals, but it must never be reported as evidence
    // located inside the selected fragment or upgrade its candidate status alone.
    const contextUsed = contextAccepted && (contextBeforeUtf16Units > 0 || contextAfterUtf16Units > 0);
    const contextObserved = contextUsed && analysisText !== request.text
      ? trainRuntime30SpecialistCorpusProfiles([{
          sourceId: "runtime-inference-context",
          languageTag: profile.languageTag,
          text: analysisText,
        }], undefined, requestedProfileLayers)
      : null;
    const contextObservedLanguage = contextObserved?.languages[0] ?? null;
    const output: Runtime30Evidence[] = [];
    for (const layer of layers) {
      if (!requested.has(layer)) continue;
      const stored = profile.layers[layer];
      const current = observedLanguage.layers[layer];
      const contextCurrent = contextObservedLanguage?.layers[layer] ?? null;
      const storedByHash = new Map(stored.features.map(item => [item.keyHash,item]));
      const matches = current.features.flatMap(item => {
        const learned = storedByHash.get(item.keyHash);
        return learned ? [{observed:item,learned}] : [];
      });
      const currentHashes = new Set(current.features.map(item => item.keyHash));
      const contextOnlyMatches = (contextCurrent?.features ?? []).flatMap(item => {
        if (currentHashes.has(item.keyHash)) return [];
        const learned = storedByHash.get(item.keyHash);
        return learned ? [{observed:item,learned}] : [];
      });
      const contextFeatureCount = contextCurrent?.features.length ?? 0;
      const contextMatchedFeatureCount = contextOnlyMatches.length;
      const contextOnlyFeatureCoverage = contextFeatureCount === 0
        ? 0
        : contextMatchedFeatureCount / contextFeatureCount;
      const contextOnlyMatchedOccurrences = contextOnlyMatches.reduce(
        (sum,item) => sum + item.observed.occurrences, 0
      );
      const observedFeatureCount = current.features.length;
      const matchedFeatureCount = matches.length;
      const matchedFeatureCoverage = observedFeatureCount===0?0:matchedFeatureCount/observedFeatureCount;
      const matchedOccurrenceCount = matches.reduce((sum,item)=>sum+item.observed.occurrences,0);
      const matchedProfileOccurrenceSupport = matches.reduce((sum,item)=>sum+item.learned.occurrences,0);
      const matchedProfileDocumentSupport = matches.reduce((sum,item)=>sum+item.learned.documentSupport,0);
      // Document/segment support can be inflated by splitting one work into many
      // pieces. Acceptance therefore also requires at least one exact feature to
      // recur across two distinct authorized source works.
      const matchedProfileIndependentSourceSupport = matches.reduce(
        (maximum,item)=>Math.max(maximum,item.learned.sourceSupport ?? 0),0
      );
      const candidateSupportRequirementsMet =
        layer !== "cultural-pragmatics" &&
        matchedFeatureCount > 0 &&
        profile.sourceCount >= DISTRIBUTIONAL_MIN_PROFILE_SOURCES &&
        matchedProfileDocumentSupport >= DISTRIBUTIONAL_MIN_MATCHED_DOCUMENT_SUPPORT &&
        matchedProfileIndependentSourceSupport >= DISTRIBUTIONAL_MIN_MATCHED_INDEPENDENT_SOURCE_SUPPORT &&
        matchedFeatureCoverage >= DISTRIBUTIONAL_MIN_MATCHED_FEATURE_COVERAGE;
      const status: Runtime30Evidence["status"] = candidateSupportRequirementsMet ? "candidate" : "abstained";
      const abstentionReason = layer === "cultural-pragmatics"
        ? "Self-supervised distributional evidence cannot establish cultural pragmatics without reviewed exact-locale cultural notes."
        : matchedFeatureCount === 0
          ? "No feature hash matched the selected private corpus profile."
          : profile.sourceCount < DISTRIBUTIONAL_MIN_PROFILE_SOURCES
            ? "Distributional evidence requires at least two authorized source works for the exact selected language profile."
            : matchedProfileIndependentSourceSupport < DISTRIBUTIONAL_MIN_MATCHED_INDEPENDENT_SOURCE_SUPPORT
              ? "No matched feature recurs across at least two independent authorized source works."
              : matchedProfileDocumentSupport < DISTRIBUTIONAL_MIN_MATCHED_DOCUMENT_SUPPORT
                ? "Matched features do not recur across at least two training documents."
                : matchedFeatureCoverage < DISTRIBUTIONAL_MIN_MATCHED_FEATURE_COVERAGE
                  ? "Matched feature coverage is below the conservative candidate threshold."
                  : undefined;
      output.push({
        evidenceId: "specialist:distributional:" + layer + ":" + requestSequence,
        engine: "linguistic-specialist",
        engineVersion: runtimeVersion + "+corpus-pretraining@" + checkpoint.schema,
        languageTag: request.languageTag,
        layer,
        status,
        span: {start:0,end:request.text.length},
        payload: {
          evidenceKind: "self-supervised-distributional-observation",
          profileLanguageTag: profile.languageTag,
          profileResolution,
          matchedFeatureCount,
          inputFeatureCount: observedFeatureCount,
          matchedFeatureCoverage,
          matchedObservedOccurrences: matchedOccurrenceCount,
          matchedProfileOccurrenceSupport,
          matchedProfileDocumentSupport,
          matchedProfileIndependentSourceSupport,
          profileSourceCount: profile.sourceCount,
          candidateSupportRequirementsMet,
          candidateSupportThresholds: Object.freeze({
            minimumProfileSources: DISTRIBUTIONAL_MIN_PROFILE_SOURCES,
            minimumMatchedDocumentSupport: DISTRIBUTIONAL_MIN_MATCHED_DOCUMENT_SUPPORT,
            minimumMatchedIndependentSourceSupport: DISTRIBUTIONAL_MIN_MATCHED_INDEPENDENT_SOURCE_SUPPORT,
            minimumMatchedFeatureCoverage: DISTRIBUTIONAL_MIN_MATCHED_FEATURE_COVERAGE
          }),
          profileFeatureCount: stored.features.length,
          contextualEvidence: Object.freeze({
            used: contextUsed,
            accepted: contextAccepted,
            scope: contextUsed ? "context-only-matched-hashes; not-attributed-to-target-span" : "no-external-context",
            beforeUtf16Units: contextBeforeUtf16Units,
            afterUtf16Units: contextAfterUtf16Units,
            inputFeatureCount: contextFeatureCount,
            matchedFeatureCount: contextMatchedFeatureCount,
            matchedFeatureCoverage: contextOnlyFeatureCoverage,
            matchedObservedOccurrences: contextOnlyMatchedOccurrences,
            matchedFeatureHashes: contextOnlyMatches.map(item => item.observed.keyHash),
            statusPromotionAllowed: false,
          }),
          ...(layer === "morphology" ? {subwordMetrics: Object.freeze({observations:stored.subwordObservations,storedUniqueFeatures:stored.storedSubwordFeatureCount,retainedCheckpointFeatures:stored.retainedSubwordFeatureCount})} : {}),
          profileFeatureCapacityReached: stored.featureCapacityReached,
          profileTruncatedFeatureObservations: stored.truncatedFeatureObservations,
          profileDocumentCount: profile.documentCount,
          featureHashes: matches.map(item => item.observed.keyHash),
          interpretation: "Unlabelled corpus co-occurrence only; target-span and contextual overlap metrics are descriptive, not a validated morphology, syntax, semantic, pragmatic, idiom or cultural parse. Context-only matches never inherit the target span.",
          metricDefinitions: {
            matchedFeatureCoverage: "matched distinct observed feature hashes divided by all distinct observed feature hashes",
            matchedObservedOccurrences: "occurrences of matched features in the selected request text only",
            contextualEvidence: "separate hashes observed only after adding accepted caller-supplied context; these matches do not alter target-span status",
            matchedProfileOccurrenceSupport: "training-corpus occurrences associated with matched feature hashes",
            matchedProfileDocumentSupport: "training documents containing matched feature hashes",
            matchedProfileIndependentSourceSupport: "maximum number of distinct authorized source works containing any one matched feature hash",
            profileTruncatedFeatureObservations: "feature observations omitted after the specialist layer reached its bounded unique-feature capacity"
          },
          scoreCalibrated: false,
        },
        scoreMeaning: "count of matching SHA-256 feature keys; not a probability, correctness score, or linguistic confidence",
        sourceKind: "authorized-statistical-profile",
        resourceVersion: checkpoint.schema,
        provenance: [
          "authorized-CC0-or-public-domain-corpus-pretraining",
          "profile-language:" + profile.languageTag,
          "profile-resolution:" + profileResolution,
          ...(this.#corpusPretrainingSha256
            ? ["checkpoint-sha256:" + this.#corpusPretrainingSha256]
            : ["checkpoint-sha256:not-supplied"]),
        ],
        uncertainty: "Distributional matches are provisional candidates and must not resolve contradictions or be promoted to reviewed linguistic facts.",
        ...(abstentionReason === undefined ? {} : {abstentionReason}),
      });
    }
    return output;
  }
}
