/**
 * RUNTIME-30 — live evaluation runner.
 *
 * Unlike the evidence ledger, this module executes the configured engines for
 * every evaluation case and compares their actual outputs with explicit
 * expectations. Raw input and evidence payloads are never included in reports;
 * only deterministic SHA-256 digests and non-sensitive execution metadata are
 * retained.
 */
import { Sha256 } from "./sha256.js";
import { LANGUAGE_CATALOG, resolveLanguageTag } from "./language-catalog.js";
import {
  analyzeWithRuntime30Engines,
  createRuntime30EngineRequest,
  type Runtime30MultiEngineResult,
} from "./runtime30-multi-engine-orchestrator.js";
import type {
  Runtime30EngineBundle,
  Runtime30EngineKind,
  Runtime30Evidence,
  Runtime30EvidenceStatus,
  Runtime30Layer,
} from "./language-engine-contracts.js";
import {
  RUNTIME30_AI_EVALUATION_DIMENSIONS,
  RUNTIME30_AI_EVALUATION_SCENARIOS,
  type Runtime30AIEvaluationCase,
  type Runtime30AIEvaluationDimension,
  type Runtime30AIEvaluationScenario,
  type Runtime30AIEvaluationSourceClass,
  type Runtime30AIExternalSourceAuthorization,
} from "./runtime30-ai-evaluation-ledger.js";

export const RUNTIME30_LIVE_EVALUATION_SCHEMA = "runtime30-live-evaluation/1.1.0" as const;

const RUNTIME30_LIVE_EVALUATION_SOURCE_CLASSES: readonly Runtime30AIEvaluationSourceClass[] = [
  "project-original", "ai-original", "authorized-external", "synthetic-contract", "real-unannotated",
];

export interface Runtime30EvidenceMatcher {
  readonly engine?: Runtime30EngineKind;
  readonly layer?: Runtime30Layer;
  readonly status?: Runtime30EvidenceStatus;
  /** A recursively matched subset of the actual evidence payload. */
  readonly payloadContains?: Readonly<Record<string, unknown>>;
}

export interface Runtime30LiveEvaluationExpectation {
  readonly interpretationStatus: "resolved" | "ambiguous" | "insufficient-evidence";
  readonly requiredEvidence?: readonly Runtime30EvidenceMatcher[];
  readonly forbiddenEvidence?: readonly Runtime30EvidenceMatcher[];
  readonly minimumEvidenceCount?: number;
  readonly maximumEvidenceCount?: number;
}

export interface Runtime30LiveEvaluationCase {
  readonly caseId: string;
  readonly languageTag: string;
  readonly dimension: Runtime30AIEvaluationDimension;
  readonly scenario: Runtime30AIEvaluationScenario;
  readonly sourceClass: Runtime30AIEvaluationSourceClass;
  readonly sourceId?: string;
  readonly sourceAuthorization?: Runtime30AIExternalSourceAuthorization;
  readonly text: string;
  readonly contextBefore?: string;
  readonly contextAfter?: string;
  readonly requestedLayers: readonly Runtime30Layer[];
  readonly expected: Runtime30LiveEvaluationExpectation;
  readonly humanAnnotation?: Runtime30AIEvaluationCase["humanAnnotation"];
}

export interface Runtime30LiveEvaluationOptions {
  readonly timeoutMs?: number;
  /** Source IDs already used by training; evaluation IDs must be disjoint. */
  readonly trainingSourceIds?: readonly string[];
  readonly signal?: AbortSignal;
}

export interface Runtime30LiveEvaluationCaseResult {
  readonly caseId: string;
  readonly languageTag: string;
  readonly dimension: Runtime30AIEvaluationDimension;
  readonly scenario: Runtime30AIEvaluationScenario;
  readonly sourceClass: Runtime30AIEvaluationSourceClass;
  readonly sourceId?: string;
  readonly sourceAuthorization?: Runtime30AIExternalSourceAuthorization;
  readonly outcome: "pass" | "fail" | "inconclusive";
  readonly executionStatus: "complete" | "partial" | "failed";
  readonly interpretationStatus: "resolved" | "ambiguous" | "insufficient-evidence";
  readonly expectedInterpretationStatus: "resolved" | "ambiguous" | "insufficient-evidence";
  readonly inputSha256: string;
  /** Digest of the fixed scoring oracle; must match across pre/post runs. */
  readonly expectationSha256: string;
  readonly outputSha256: string;
  readonly evidenceCount: number;
  readonly matchedRequiredEvidence: number;
  readonly requiredEvidenceCount: number;
  readonly forbiddenEvidenceMatches: number;
  readonly failureCodes: readonly string[];
  readonly executedEngines: readonly string[];
  readonly humanAnnotation?: Runtime30AIEvaluationCase["humanAnnotation"];
}

export interface Runtime30LiveEvaluationSummary {
  readonly cases: number;
  readonly completed: number;
  readonly passed: number;
  readonly failed: number;
  readonly inconclusive: number;
  readonly coverage: number;
  /** Passes divided by pass+fail cases; inconclusive cases are excluded from the accuracy denominator. */
  readonly accuracy: number;
  readonly abstentionRate: number;
}

export interface Runtime30LiveEvaluationReport {
  readonly schema: typeof RUNTIME30_LIVE_EVALUATION_SCHEMA;
  readonly summary: Runtime30LiveEvaluationSummary;
  readonly perLanguage: readonly (Runtime30LiveEvaluationSummary & { readonly languageTag: string })[];
  readonly perDimension: readonly (Runtime30LiveEvaluationSummary & { readonly dimension: Runtime30AIEvaluationDimension })[];
  readonly perScenario: readonly (Runtime30LiveEvaluationSummary & { readonly scenario: Runtime30AIEvaluationScenario })[];
  /** Keep synthetic, annotated, external and unannotated examples separate. */
  readonly perSourceClass: readonly (Runtime30LiveEvaluationSummary & { readonly sourceClass: Runtime30AIEvaluationSourceClass })[];
  readonly perCase: readonly Runtime30LiveEvaluationCaseResult[];
}

function compareOrdinal(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function canonicalJson(value: unknown, stack = new Set<object>()): string {
  if (value === null) return "null";
  if (typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") return Number.isFinite(value) ? JSON.stringify(value) : "null";
  if (typeof value === "undefined") return "null";
  if (typeof value !== "object") throw new TypeError("Evaluation evidence must be JSON-serializable.");
  if (stack.has(value)) throw new TypeError("Evaluation evidence must not contain circular references.");
  stack.add(value);
  try {
    if (Array.isArray(value)) return "[" + value.map(item => canonicalJson(item, stack)).join(",") + "]";
    const descriptors = Object.getOwnPropertyDescriptors(value);
    const keys = Object.keys(descriptors).sort(compareOrdinal);
    const members: string[] = [];
    for (const key of keys) {
      const descriptor = descriptors[key];
      if (!descriptor || !("value" in descriptor)) {
        throw new TypeError("Evaluation evidence must not contain accessor properties.");
      }
      if (descriptor.value === undefined) continue;
      members.push(JSON.stringify(key) + ":" + canonicalJson(descriptor.value, stack));
    }
    return "{" + members.join(",") + "}";
  } finally {
    stack.delete(value);
  }
}

function sha256(value: unknown): string {
  return new Sha256().update(new TextEncoder().encode(canonicalJson(value))).digestHex();
}

function validMatcher(matcher: Runtime30EvidenceMatcher): boolean {
  return matcher !== null && typeof matcher === "object" &&
    (matcher.engine === undefined || ["statistical", "neural", "linguistic-specialist"].includes(matcher.engine)) &&
    (matcher.layer === undefined || [
      "orthography", "morphology", "syntax", "semantics", "grammatical-relations",
      "semantic-relations", "pragmatics", "idioms", "cultural-pragmatics", "ambiguity", "integration",
    ].includes(matcher.layer)) &&
    (matcher.status === undefined || ["supported", "candidate", "contradicted", "abstained", "unavailable"].includes(matcher.status)) &&
    (matcher.payloadContains === undefined ||
      (matcher.payloadContains !== null && typeof matcher.payloadContains === "object" && !Array.isArray(matcher.payloadContains)));
}

function matchesPartial(actual: unknown, expected: unknown): boolean {
  if (expected === null || typeof expected !== "object") return Object.is(actual, expected);
  if (Array.isArray(expected)) {
    return Array.isArray(actual) && expected.every(item =>
      actual.some(candidate => matchesPartial(candidate, item)));
  }
  if (actual === null || typeof actual !== "object" || Array.isArray(actual)) return false;
  const actualDescriptors = Object.getOwnPropertyDescriptors(actual);
  for (const [key, value] of Object.entries(expected as Record<string, unknown>)) {
    const descriptor = actualDescriptors[key];
    if (!descriptor || !("value" in descriptor) || !matchesPartial(descriptor.value, value)) return false;
  }
  return true;
}

function matchesEvidence(item: Runtime30Evidence, matcher: Runtime30EvidenceMatcher): boolean {
  return (matcher.engine === undefined || item.engine === matcher.engine) &&
    (matcher.layer === undefined || item.layer === matcher.layer) &&
    (matcher.status === undefined || item.status === matcher.status) &&
    (matcher.payloadContains === undefined || matchesPartial(item.payload, matcher.payloadContains));
}

function matchesEvaluationDimensionLayers(
  dimension: Runtime30AIEvaluationDimension,
  requestedLayers: readonly Runtime30Layer[],
): boolean {
  const layers = new Set(requestedLayers);
  switch (dimension) {
    case "morphology":
      return layers.has("morphology");
    case "syntax":
      return layers.has("syntax") || layers.has("grammatical-relations");
    case "semantics":
      return layers.has("semantics") || layers.has("semantic-relations");
    case "pragmatics":
      return layers.has("pragmatics") || layers.has("idioms") || layers.has("cultural-pragmatics");
    case "integration":
      // Cross-layer reconciliation cannot be evaluated from a single analysis layer.
      return layers.size >= 2;
    case "robustness":
      // Robustness is cross-cutting; the scenario supplies the stress condition.
      return layers.size >= 1;
    default:
      return false;
  }
}

function validateCase(item: Runtime30LiveEvaluationCase, ids: Set<string>, trainingSources: ReadonlySet<string>): void {
  if (!item || typeof item !== "object" || typeof item.caseId !== "string" ||
      item.caseId.trim().length === 0 || ids.has(item.caseId)) {
    throw new Error("Live evaluation case IDs must be non-empty and unique.");
  }
  ids.add(item.caseId);
  const resolution = resolveLanguageTag(item.languageTag);
  if (resolution.status !== "catalogued" || resolution.canonicalTag !== item.languageTag) {
    throw new Error("Live evaluation requires an exact canonical RUNTIME-30 language tag: " + item.languageTag);
  }
  if (!(RUNTIME30_AI_EVALUATION_DIMENSIONS as readonly string[]).includes(item.dimension) ||
      !(RUNTIME30_AI_EVALUATION_SCENARIOS as readonly string[]).includes(item.scenario)) {
    throw new Error("Live evaluation dimension or scenario is not registered.");
  }
  if (item.sourceClass === "real-unannotated" && item.humanAnnotation !== undefined) {
    throw new Error("Real-unannotated evaluation cases must not carry a human annotation.");
  }
  if (!["project-original", "ai-original", "authorized-external", "synthetic-contract", "real-unannotated"].includes(item.sourceClass)) {
    throw new Error("Live evaluation source class is invalid.");
  }
  if (typeof item.text !== "string" || item.text.trim().length === 0 ||
      !Array.isArray(item.requestedLayers) || item.requestedLayers.length === 0) {
    throw new Error("Live evaluation requires non-empty text and at least one requested layer.");
  }
  if (!matchesEvaluationDimensionLayers(item.dimension, item.requestedLayers)) {
    throw new Error(
      "Live evaluation requested layers must exercise the declared dimension; integration requires at least two distinct analysis layers.",
    );
  }
  if (!item.expected || !["resolved", "ambiguous", "insufficient-evidence"].includes(item.expected.interpretationStatus)) {
    throw new Error("Live evaluation requires an explicit expected interpretation status.");
  }
  const required = item.expected.requiredEvidence ?? [];
  const forbidden = item.expected.forbiddenEvidence ?? [];
  if (!Array.isArray(required) || !Array.isArray(forbidden) ||
      required.length > 32 || forbidden.length > 32 ||
      [...required, ...forbidden].some(matcher => !validMatcher(matcher))) {
    throw new Error("Live evaluation evidence matchers are malformed or exceed their bounded limits.");
  }
  const minimum = item.expected.minimumEvidenceCount ?? 0;
  const maximum = item.expected.maximumEvidenceCount;
  if (!Number.isInteger(minimum) || minimum < 0 || minimum > 10_000 ||
      (maximum !== undefined && (!Number.isInteger(maximum) || maximum < minimum || maximum > 10_000))) {
    throw new Error("Live evaluation evidence count bounds are invalid.");
  }
  if (item.sourceClass === "authorized-external") {
    const authorization = item.sourceAuthorization;
    if (typeof item.sourceId !== "string" || item.sourceId.trim().length === 0 ||
        !authorization || authorization.sourceId !== item.sourceId ||
        !/^[a-f0-9]{64}$/iu.test(authorization.contentSha256) ||
        !authorization.licenseProofRef.trim() || !authorization.sourceProofRef.trim()) {
      throw new Error("Authorized external evaluation cases require matching source ID, rights evidence and SHA-256.");
    }
    if (authorization.kind === "cc0" && authorization.license !== "CC0-1.0") {
      throw new Error("External evaluation training/holdout material must use exact CC0-1.0.");
    }
    if (authorization.kind === "public-domain" &&
        (authorization.license !== "PUBLIC-DOMAIN" || authorization.publicDomainVerified !== true ||
          !authorization.rightsJurisdiction.trim())) {
      throw new Error("Public-domain evaluation material requires a verified jurisdiction.");
    }
  } else if (item.sourceAuthorization !== undefined) {
    throw new Error("Source authorization is only valid for authorized-external evaluation cases.");
  }
  if (item.sourceId !== undefined && (typeof item.sourceId !== "string" || item.sourceId.trim().length === 0)) {
    throw new Error("Evaluation source IDs must be non-empty when supplied.");
  }
  if (item.sourceId !== undefined && trainingSources.has(item.sourceId)) {
    throw new Error("Independent live evaluation source overlaps the training source allowlist.");
  }
}

function summarize(rows: readonly Runtime30LiveEvaluationCaseResult[]): Runtime30LiveEvaluationSummary {
  const completedRows = rows.filter(row => row.executionStatus === "complete");
  const passed = rows.filter(row => row.outcome === "pass").length;
  const failed = rows.filter(row => row.outcome === "fail").length;
  const inconclusive = rows.filter(row => row.outcome === "inconclusive").length;
  const completed = completedRows.length;
  const abstentions = completedRows.filter(row => row.interpretationStatus === "insufficient-evidence").length;
  return Object.freeze({
    cases: rows.length,
    completed,
    passed,
    failed,
    inconclusive,
    coverage: rows.length === 0 ? 0 : completed / rows.length,
    // Only cases with an explicit pass/fail oracle are scorable.
    // Execution-complete but inconclusive examples are excluded, not counted as failures.
    accuracy: passed + failed === 0 ? 0 : passed / (passed + failed),
    abstentionRate: completed === 0 ? 0 : abstentions / completed,
  });
}

/**
 * Execute real engine inference for every supplied case. A case can pass only
 * when every configured engine completes and all explicit expectations match.
 * Partial engine failures are inconclusive, never silently treated as passes.
 */
export async function runRuntime30LiveEvaluation(
  bundle: Runtime30EngineBundle,
  cases: readonly Runtime30LiveEvaluationCase[],
  options: Runtime30LiveEvaluationOptions = {},
): Promise<Runtime30LiveEvaluationReport> {
  if (!Array.isArray(cases) || cases.length === 0 || cases.length > 10_000) {
    throw new RangeError("Live evaluation requires between 1 and 10000 cases.");
  }
  const trainingSources = new Set(options.trainingSourceIds ?? []);
  if (cases.some(item => item.sourceClass === "authorized-external" || item.sourceId !== undefined) && options.trainingSourceIds === undefined) {
    throw new Error("Independent external evaluation requires the exact training source ID set.");
  }
  if ([...trainingSources].some(id => typeof id !== "string" || id.trim().length === 0)) {
    throw new Error("Training source IDs must be non-empty strings.");
  }
  const ids = new Set<string>();
  for (const item of cases) validateCase(item, ids, trainingSources);
  const timeoutMs = options.timeoutMs ?? 5_000;
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 60_000) {
    throw new RangeError("Live evaluation timeout must be between 1 and 60000 ms.");
  }

  const rows: Runtime30LiveEvaluationCaseResult[] = [];
  for (const item of cases) {
    if (options.signal?.aborted) {
      throw Object.assign(new Error("Live evaluation was cancelled."), { code: "EVALUATION_ABORTED" });
    }
    const request = createRuntime30EngineRequest({
      text: item.text,
      languageTag: item.languageTag,
      requestedLayers: item.requestedLayers,
      ...(item.contextBefore === undefined ? {} : {contextBefore: item.contextBefore}),
      ...(item.contextAfter === undefined ? {} : {contextAfter: item.contextAfter}),
    });
    const requestDigest = sha256(request);
    let result: Runtime30MultiEngineResult;
    try {
      result = await analyzeWithRuntime30Engines(bundle, request, {timeoutMs});
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      rows.push(Object.freeze({
        caseId: item.caseId,
        languageTag: item.languageTag,
        dimension: item.dimension,
        scenario: item.scenario,
        sourceClass: item.sourceClass,
        ...(item.sourceId === undefined ? {} : {sourceId: item.sourceId}),
        ...(item.sourceAuthorization === undefined ? {} : {sourceAuthorization: item.sourceAuthorization}),
        outcome: "inconclusive",
        executionStatus: "failed",
        interpretationStatus: "insufficient-evidence",
        expectedInterpretationStatus: item.expected.interpretationStatus,
        inputSha256: requestDigest,
        expectationSha256: sha256(item.expected),
        outputSha256: sha256({error: message}),
        evidenceCount: 0,
        matchedRequiredEvidence: 0,
        requiredEvidenceCount: item.expected.requiredEvidence?.length ?? 0,
        forbiddenEvidenceMatches: 0,
        failureCodes: ["EVALUATION_EXECUTION_FAILED"],
        executedEngines: [],
        ...(item.humanAnnotation === undefined ? {} : {humanAnnotation: item.humanAnnotation}),
      }));
      continue;
    }

    const required = item.expected.requiredEvidence ?? [];
    const usedEvidence = new Set<string>();
    let matchedRequiredEvidence = 0;
    for (const matcher of required) {
      const match = result.evidence.find(evidence =>
        !usedEvidence.has(evidence.evidenceId) && matchesEvidence(evidence, matcher));
      if (match) {
        usedEvidence.add(match.evidenceId);
        matchedRequiredEvidence++;
      }
    }
    const forbiddenMatchers: readonly Runtime30EvidenceMatcher[] = item.expected.forbiddenEvidence ?? [];
    const forbiddenEvidenceMatches = result.evidence.filter(evidence =>
      forbiddenMatchers.some((matcher: Runtime30EvidenceMatcher) => matchesEvidence(evidence, matcher))).length;
    const minimum = item.expected.minimumEvidenceCount ?? 0;
    const maximum = item.expected.maximumEvidenceCount;
    const countMatches = result.evidence.length >= minimum &&
      (maximum === undefined || result.evidence.length <= maximum);
    const expectationsMatch = result.interpretationStatus === item.expected.interpretationStatus &&
      matchedRequiredEvidence === required.length && forbiddenEvidenceMatches === 0 && countMatches;
    // A status-only oracle can otherwise turn an empty expectation into a
    // passing semantic case. Require explicit evidence constraints before a
    // completed execution is allowed into the pass/fail accuracy denominator.
    // "Insufficient evidence" is scorable only when the oracle explicitly
    // requires an empty evidence set.
    const hasEvidenceOracle = required.length > 0 || minimum > 0 ||
      (item.expected.interpretationStatus === "insufficient-evidence" && maximum === 0);
    const outcome = item.sourceClass === "real-unannotated" || result.status !== "complete" || !hasEvidenceOracle
      ? "inconclusive"
      : expectationsMatch ? "pass" : "fail";
    rows.push(Object.freeze({
      caseId: item.caseId,
      languageTag: item.languageTag,
      dimension: item.dimension,
      scenario: item.scenario,
      sourceClass: item.sourceClass,
      ...(item.sourceId === undefined ? {} : {sourceId: item.sourceId}),
      ...(item.sourceAuthorization === undefined ? {} : {sourceAuthorization: item.sourceAuthorization}),
      outcome,
      executionStatus: result.status,
      interpretationStatus: result.interpretationStatus,
      expectedInterpretationStatus: item.expected.interpretationStatus,
      inputSha256: requestDigest,
      expectationSha256: sha256(item.expected),
      outputSha256: sha256(result),
      evidenceCount: result.evidence.length,
      matchedRequiredEvidence,
      requiredEvidenceCount: required.length,
      forbiddenEvidenceMatches,
      failureCodes: Object.freeze([
        ...result.failures.map(failure => failure.code),
        ...(!hasEvidenceOracle ? ["EVALUATION_ORACLE_HAS_NO_EVIDENCE_REQUIREMENT"] : []),
      ]),
      executedEngines: Object.freeze([...result.executedEngines]),
      ...(item.humanAnnotation === undefined ? {} : {humanAnnotation: item.humanAnnotation}),
    }));
  }

  const byLanguage = new Map<string, Runtime30LiveEvaluationCaseResult[]>();
  for (const row of rows) {
    const bucket = byLanguage.get(row.languageTag) ?? [];
    bucket.push(row);
    byLanguage.set(row.languageTag, bucket);
  }
  const languageTags = new Set([
    ...LANGUAGE_CATALOG.map(language => language.tag),
    ...byLanguage.keys(),
  ]);
  const perLanguage = [...languageTags].sort(compareOrdinal).map(languageTag =>
    Object.freeze({languageTag, ...summarize(byLanguage.get(languageTag) ?? [])}));

  const perDimension = RUNTIME30_AI_EVALUATION_DIMENSIONS.map(dimension =>
    Object.freeze({dimension, ...summarize(rows.filter(row => row.dimension === dimension))}));
  const perScenario = RUNTIME30_AI_EVALUATION_SCENARIOS.map(scenario =>
    Object.freeze({scenario, ...summarize(rows.filter(row => row.scenario === scenario))}));
  const perSourceClass = RUNTIME30_LIVE_EVALUATION_SOURCE_CLASSES.map(sourceClass =>
    Object.freeze({sourceClass, ...summarize(rows.filter(row => row.sourceClass === sourceClass))}));

  return Object.freeze({
    schema: RUNTIME30_LIVE_EVALUATION_SCHEMA,
    summary: summarize(rows),
    perLanguage: Object.freeze(perLanguage),
    perDimension: Object.freeze(perDimension),
    perScenario: Object.freeze(perScenario),
    perSourceClass: Object.freeze(perSourceClass),
    perCase: Object.freeze(rows),
  });
}

/** Convert live execution records to ledger cases; CI remains pending unless explicitly attested. */

export interface Runtime30SpecialistPrePostComparison {
  readonly status: "comparable";
  readonly languagesCompared: 30;
  readonly completeLanguageCoverage: true;
  readonly independentSourceCount: 30;
  readonly trainingSourceOverlapCount: 0;
  readonly scenarioCoverage: readonly ["ordinary", "ambiguous", "adversarial"];
  readonly independentSourcesPerLanguage: readonly {
    readonly languageTag: string;
    readonly sourceId: string;
    readonly sourceClass: Runtime30AIEvaluationSourceClass;
    readonly scenarioCoverage: readonly ["ordinary", "ambiguous", "adversarial"];
    readonly caseCount: number;
  }[];
  readonly comparisons: {
    readonly correctInterpretationAccuracy: {
      readonly meanDelta: number;
      readonly improvedLanguages: number;
      readonly degradedLanguages: number;
      readonly unchangedLanguages: number;
      readonly perLanguage: readonly {
        readonly languageTag: string;
        readonly before: number;
        readonly after: number;
        readonly delta: number;
        readonly trend: "improved" | "degraded" | "unchanged";
      }[];
    };
  };
}

/**
 * Compare two executions on the exact same fixed specialist holdout matrix.
 * This is an AI-oracle case score, not human Gold certification. It rejects
 * missing/changed cases, source leakage, non-complete executions and abstention
 * so that changed coverage or selective failures cannot inflate accuracy.
 */
export function compareRuntime30SpecialistHoldoutReports(
  before: Runtime30LiveEvaluationReport,
  after: Runtime30LiveEvaluationReport,
  trainingSourceIds: readonly string[],
): Runtime30SpecialistPrePostComparison {
  const languages = ["en","zh","es","fr","de","ru","ja","pt","it","ar","ko","nl","hi","bn","ur",
    "tr","pl","sv","fa","id","vi","el","he","uk","ro","cs","th","da","no","ta"] as const;
  const scenarios = ["ordinary", "ambiguous", "adversarial"] as const;
  const eligibleSourceClasses: readonly Runtime30AIEvaluationSourceClass[] =
    ["project-original", "ai-original", "authorized-external"];
  if (before?.schema !== RUNTIME30_LIVE_EVALUATION_SCHEMA ||
      after?.schema !== RUNTIME30_LIVE_EVALUATION_SCHEMA ||
      !Array.isArray(before.perCase) || !Array.isArray(after.perCase)) {
    throw new Error("Specialist comparison requires valid live-evaluation reports.");
  }
  if (!Array.isArray(trainingSourceIds) ||
      trainingSourceIds.some(id => typeof id !== "string" || id.trim().length === 0)) {
    throw new Error("Specialist comparison requires the exact non-empty training source ID set.");
  }
  const training = new Set(trainingSourceIds);
  const beforeRows = new Map(before.perCase.map(row => [row.caseId, row]));
  const afterRows = new Map(after.perCase.map(row => [row.caseId, row]));
  if (beforeRows.size !== before.perCase.length || afterRows.size !== after.perCase.length ||
      beforeRows.size === 0 || beforeRows.size !== afterRows.size) {
    throw new Error("Specialist pre/post reports must contain the same non-empty unique case set.");
  }
  if (before.perCase.length !== languages.length * scenarios.length ||
      after.perCase.length !== languages.length * scenarios.length) {
    throw new Error("Specialist holdout matrix must contain exactly one case for every language and scenario.");
  }
  const sourceByLanguage = new Map<string, {sourceId: string; sourceClass: Runtime30AIEvaluationSourceClass; count: number; scenarios: Set<string>}>();
  const seenLanguageScenarios = new Set<string>();
  const usedSourceIds = new Set<string>();
  const totals = new Map(languages.map(language => [language, {beforePass: 0, afterPass: 0, count: 0}]));
  for (const [caseId, prior] of beforeRows) {
    const next = afterRows.get(caseId);
    if (!next || prior.languageTag !== next.languageTag || prior.scenario !== next.scenario ||
        prior.dimension !== next.dimension || prior.sourceId !== next.sourceId || prior.sourceClass !== next.sourceClass ||
        !/^[a-f0-9]{64}$/iu.test(prior.inputSha256 ?? "") ||
        prior.inputSha256 !== next.inputSha256 ||
        !/^[a-f0-9]{64}$/iu.test(prior.outputSha256 ?? "") ||
        !/^[a-f0-9]{64}$/iu.test(next.outputSha256 ?? "") ||
        !/^[a-f0-9]{64}$/iu.test(prior.expectationSha256 ?? "") ||
        prior.expectationSha256 !== next.expectationSha256 ||
        prior.executionStatus !== "complete" || next.executionStatus !== "complete" ||
        !["pass", "fail"].includes(prior.outcome) || !["pass", "fail"].includes(next.outcome) ||
        !prior.executedEngines.includes("linguistic-specialist") ||
        !next.executedEngines.includes("linguistic-specialist") ||
        !languages.includes(prior.languageTag as typeof languages[number]) ||
        !scenarios.includes(prior.scenario as typeof scenarios[number]) ||
        typeof prior.sourceId !== "string" || prior.sourceId.trim().length === 0 ||
        !eligibleSourceClasses.includes(prior.sourceClass)) {
      throw new Error("Specialist pre/post cases must be identical, complete, scored, source-backed specialist executions.");
    }
    if (training.has(prior.sourceId)) throw new Error("Specialist holdout source overlaps the training source set.");
    const languageScenarioKey = prior.languageTag + "\\u0000" + prior.scenario;
    if (seenLanguageScenarios.has(languageScenarioKey)) {
      throw new Error("Specialist holdout matrix must contain exactly one case per language and scenario.");
    }
    seenLanguageScenarios.add(languageScenarioKey);
    const current = sourceByLanguage.get(prior.languageTag);
    if (current && (current.sourceId !== prior.sourceId || current.sourceClass !== prior.sourceClass)) {
      throw new Error("Each specialist language must use one stable independent source across its holdout matrix.");
    }
    if (!current) {
      if (usedSourceIds.has(prior.sourceId)) throw new Error("Specialist holdout sources must be unique across languages.");
      usedSourceIds.add(prior.sourceId);
      sourceByLanguage.set(prior.languageTag, {
        sourceId: prior.sourceId, sourceClass: prior.sourceClass, count: 0, scenarios: new Set(),
      });
    }
    const source = sourceByLanguage.get(prior.languageTag)!;
    source.count++;
    source.scenarios.add(prior.scenario);
    const totalsForLanguage = totals.get(prior.languageTag)!;
    totalsForLanguage.count++;
    if (prior.outcome === "pass") totalsForLanguage.beforePass++;
    if (next.outcome === "pass") totalsForLanguage.afterPass++;
  }
  if (languages.some(language => {
    const source = sourceByLanguage.get(language);
    return !source || scenarios.some(scenario => !source.scenarios.has(scenario));
  })) {
    throw new Error("Specialist holdout requires all three scenarios for each of the 30 languages.");
  }
  const perLanguage = languages.map(language => {
    const item = totals.get(language)!;
    const beforeAccuracy = item.beforePass / item.count;
    const afterAccuracy = item.afterPass / item.count;
    const delta = afterAccuracy - beforeAccuracy;
    return Object.freeze({
      languageTag: language, before: beforeAccuracy, after: afterAccuracy, delta,
      trend: delta > 1e-12 ? "improved" as const : delta < -1e-12 ? "degraded" as const : "unchanged" as const,
    });
  });
  const meanDelta = perLanguage.reduce((sum, row) => sum + row.delta, 0) / languages.length;
  return Object.freeze({
    status: "comparable",
    languagesCompared: 30,
    completeLanguageCoverage: true,
    independentSourceCount: 30,
    trainingSourceOverlapCount: 0,
    scenarioCoverage: scenarios,
    independentSourcesPerLanguage: Object.freeze(languages.map(language => {
      const source = sourceByLanguage.get(language)!;
      return Object.freeze({
        languageTag: language, sourceId: source.sourceId, sourceClass: source.sourceClass,
        scenarioCoverage: scenarios, caseCount: source.count,
      });
    })),
    comparisons: Object.freeze({
      correctInterpretationAccuracy: Object.freeze({
        meanDelta,
        improvedLanguages: perLanguage.filter(row => row.trend === "improved").length,
        degradedLanguages: perLanguage.filter(row => row.trend === "degraded").length,
        unchangedLanguages: perLanguage.filter(row => row.trend === "unchanged").length,
        perLanguage: Object.freeze(perLanguage),
      }),
    }),
  });
}

export function toRuntime30AIEvaluationCases(
  report: Runtime30LiveEvaluationReport,
  options: {
    readonly commitSha: string;
    readonly runtimeVersion: string;
    readonly technicalCiStatus?: "passed" | "failed" | "pending";
  },
): readonly Runtime30AIEvaluationCase[] {
  if (!/^[a-f0-9]{7,40}$/iu.test(options.commitSha) ||
      typeof options.runtimeVersion !== "string" || options.runtimeVersion.trim().length === 0) {
    throw new Error("Ledger handoff requires a commit SHA and runtime version.");
  }
  const technicalCiStatus = options.technicalCiStatus ?? "pending";
  if (!["passed", "failed", "pending"].includes(technicalCiStatus)) {
    throw new Error("Ledger technical CI status is invalid.");
  }
  return Object.freeze(report.perCase.map(row => Object.freeze({
    caseId: row.caseId,
    languageTag: row.languageTag,
    dimension: row.dimension,
    scenario: row.scenario,
    sourceClass: row.sourceClass,
    ...(row.sourceAuthorization === undefined ? {} : {sourceAuthorization: row.sourceAuthorization}),
    ...(row.humanAnnotation === undefined ? {} : {humanAnnotation: row.humanAnnotation}),
    outcome: row.outcome,
    implementationStatus: row.outcome === "pass"
      ? "implemented" as const
      : row.evidenceCount > 0 ? "partial" as const : "not-implemented" as const,
    runtimeExecutionStatus: row.executionStatus === "complete"
      ? "executed" as const
      : row.executionStatus === "partial" ? "partial" as const : "unavailable" as const,
    technicalCiStatus,
    evidenceRefs: Object.freeze([
      "runtime30-live-input-sha256:" + row.inputSha256,
      "runtime30-live-output-sha256:" + row.outputSha256,
    ]),
    commitSha: options.commitSha,
    runtimeVersion: options.runtimeVersion,
  })));
}
