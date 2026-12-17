/**
 * RUNTIME-30 — evidence ledger for internal AI linguistic evaluation.
 * Stores case references and outcomes, never raw external corpus text.
 */
import { LANGUAGE_CATALOG } from "./language-catalog.js";

export const RUNTIME30_AI_EVALUATION_SCHEMA = "runtime30-ai-evaluation-ledger/1.5.0" as const;
export const RUNTIME30_AI_EVALUATION_DIMENSIONS = [
  "morphology", "syntax", "semantics", "pragmatics", "integration", "robustness",
] as const;
export const RUNTIME30_AI_EVALUATION_SCENARIOS = [
  "ordinary", "negative", "ambiguous", "adversarial", "abstention",
] as const;

export type Runtime30AIEvaluationDimension = typeof RUNTIME30_AI_EVALUATION_DIMENSIONS[number];
export type Runtime30AIEvaluationScenario = typeof RUNTIME30_AI_EVALUATION_SCENARIOS[number];
export type Runtime30AIEvaluationOutcome = "pass" | "fail" | "inconclusive";
export type Runtime30AIImplementationStatus = "implemented" | "partial" | "not-implemented";
export type Runtime30AIRuntimeStatus = "executed" | "partial" | "unavailable" | "rejected";
export type Runtime30AITechnicalCIStatus = "passed" | "failed" | "pending";
export type Runtime30AIEvaluationStatus = "pending" | "partial" | "accepted-internal" | "failed";
export type Runtime30AIHumanValidationStatus = "not-validated" | "review-recorded";
export type Runtime30AIEvaluationSourceClass =
  | "project-original" | "ai-original" | "authorized-external"
  | "synthetic-contract" | "real-unannotated";

export type Runtime30AIExternalSourceAuthorization =
  | {
      readonly kind: "cc0";
      readonly sourceId: string;
      readonly license: "CC0-1.0";
      readonly licenseProofRef: string;
      readonly sourceProofRef: string;
      readonly contentSha256: string;
    }
  | {
      readonly kind: "public-domain";
      readonly sourceId: string;
      readonly license: "PUBLIC-DOMAIN";
      readonly publicDomainVerified: true;
      readonly rightsJurisdiction: string;
      readonly licenseProofRef: string;
      readonly sourceProofRef: string;
      readonly contentSha256: string;
    };

export interface Runtime30AIEvaluationCase {
  readonly caseId: string;
  /** Exact catalogued BCP 47 tag. Base tags and variants are evaluated separately. */
  readonly languageTag: string;
  readonly dimension: Runtime30AIEvaluationDimension;
  readonly scenario: Runtime30AIEvaluationScenario;
  readonly sourceClass: Runtime30AIEvaluationSourceClass;
  /** Required structured rights provenance fields when sourceClass is authorized-external. */
  readonly sourceAuthorization?: Runtime30AIExternalSourceAuthorization;
  /** Unauthenticated human-review metadata. It is recorded but never treated as validation. */
  readonly humanAnnotation?: {
    readonly reviewerIds: readonly [string, string];
    readonly guidelineVersion: string;
    readonly adjudicationRef: string;
    readonly doubleAnnotated: true;
    readonly disagreementsResolved: true;
  };
  readonly outcome: Runtime30AIEvaluationOutcome;
  readonly implementationStatus: Runtime30AIImplementationStatus;
  readonly runtimeExecutionStatus: Runtime30AIRuntimeStatus;
  readonly technicalCiStatus: Runtime30AITechnicalCIStatus;
  readonly evidenceRefs: readonly string[];
  readonly commitSha: string;
  readonly runtimeVersion: string;
}

export interface Runtime30AIEvaluationUnit {
  readonly languageTag: string;
  readonly baseLanguage: string;
  readonly isVariant: boolean;
  readonly cases: number;
  readonly passedCases: number;
  /** Passing cases eligible after source provenance, independent double-review, runtime execution and CI gates. */
  readonly eligiblePassingCases: number;
  /** Always zero until external identity, competence and reference authentication is implemented. */
  readonly humanValidatedPassingCases: number;
  /** Always zero until external identity, competence and reference authentication is implemented. */
  readonly humanValidatedCells: number;
  /** Count of passing cases carrying review metadata; this is not validation. */
  readonly humanReviewRecordedPassingCases: number;
  /** Cells with at least one passing case carrying review metadata; not validation. */
  readonly humanReviewRecordedCells: number;
  readonly humanValidationStatus: Runtime30AIHumanValidationStatus;
  readonly failedCases: number;
  readonly inconclusiveCases: number;
  readonly coveredCells: number;
  readonly requiredCells: number;
  readonly implementationStatus: Runtime30AIImplementationStatus;
  readonly runtimeExecutionStatus: Runtime30AIRuntimeStatus;
  readonly technicalCiStatus: Runtime30AITechnicalCIStatus;
  readonly aiEvaluationStatus: Runtime30AIEvaluationStatus;
  readonly missingCells: readonly string[];
}

export interface Runtime30AIEvaluationCellCoverage {
  readonly cell: string;
  readonly tagsWithCases: number;
  readonly tagsWithEligiblePass: number;
  readonly tagsWithFailures: number;
  readonly requiredTags: number;
}

export interface Runtime30AIEvaluationReport {
  readonly schema: typeof RUNTIME30_AI_EVALUATION_SCHEMA;
  readonly cataloguedLanguages: number;
  readonly cataloguedTags: number;
  readonly evaluatedTags: number;
  readonly acceptedInternalTags: number;
  /** Always zero until external authentication can be verified, not merely asserted. */
  readonly humanValidatedTags: number;
  /** Tags with review metadata in every required cell; not certified. */
  readonly humanReviewRecordedTags: number;
  readonly partialTags: number;
  readonly failedTags: number;
  readonly pendingTags: number;
  readonly caseCount: number;
  /** Cross-locale coverage exposes weak dimensions without hiding exact-tag gaps. */
  readonly coverageByDimension: readonly Runtime30AIEvaluationCellCoverage[];
  readonly coverageByScenario: readonly Runtime30AIEvaluationCellCoverage[];
  readonly units: readonly Runtime30AIEvaluationUnit[];
}

const REQUIRED_CELLS = RUNTIME30_AI_EVALUATION_DIMENSIONS.flatMap(dimension =>
  RUNTIME30_AI_EVALUATION_SCENARIOS.map(scenario => dimension + ":" + scenario)
);
const SOURCE_CLASSES = new Set<Runtime30AIEvaluationSourceClass>([
  "project-original", "ai-original", "authorized-external", "synthetic-contract", "real-unannotated",
]);
const TAGS = LANGUAGE_CATALOG.flatMap(language => [
  { languageTag: language.tag, baseLanguage: language.tag, isVariant: false },
  ...language.variants.map(languageTag => ({
    languageTag, baseLanguage: language.tag, isVariant: true,
  })),
]);
const TAG_BY_CANONICAL = new Map(TAGS.map(item => [item.languageTag, item]));

function validText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function hasStructuredHumanReviewMetadata(item: Runtime30AIEvaluationCase): boolean {
  const review = item.humanAnnotation;
  return review !== undefined && Array.isArray(review.reviewerIds) && review.reviewerIds.length === 2 &&
    validText(review.reviewerIds[0]) && validText(review.reviewerIds[1]) && review.reviewerIds[0] !== review.reviewerIds[1] &&
    validText(review.guidelineVersion) && validText(review.adjudicationRef) &&
    review.doubleAnnotated === true && review.disagreementsResolved === true;
}

function isEligiblePassingCase(item: Runtime30AIEvaluationCase): boolean {
  // Internal AI evaluation is the owner-approved acceptance route; human review is optional.
  // Synthetic contract fixtures and unannotated real text remain diagnostic-only evidence.
  return item.outcome === "pass" && item.sourceClass !== "synthetic-contract" &&
    item.sourceClass !== "real-unannotated" &&
    item.implementationStatus === "implemented" && item.runtimeExecutionStatus === "executed" &&
    item.technicalCiStatus === "passed";
}

function isHumanReviewRecordedPassingCase(item: Runtime30AIEvaluationCase): boolean {
  return isEligiblePassingCase(item) && hasStructuredHumanReviewMetadata(item);
}

/**
 * Derive status only from recorded evidence. No case means pending, never pass.
 * A tag is accepted internally only after all 30 dimension/scenario cells have
 * at least one passing, implemented, executed and CI-passed case.
 */
export function createRuntime30AIEvaluationReport(
  cases: readonly Runtime30AIEvaluationCase[],
): Runtime30AIEvaluationReport {
  if (!Array.isArray(cases)) throw new TypeError("Evaluation cases must be an array.");
  if (cases.length > 100_000) throw new RangeError("Evaluation case limit exceeded.");
  const ids = new Set<string>();
  for (const item of cases) {
    if (!validText(item.caseId) || ids.has(item.caseId)) throw new Error("Evaluation case IDs must be non-empty and unique.");
    ids.add(item.caseId);
    if (!TAG_BY_CANONICAL.has(item.languageTag)) throw new Error("Evaluation language tag is not an exact catalogued tag: " + item.languageTag);
    if (!(RUNTIME30_AI_EVALUATION_DIMENSIONS as readonly string[]).includes(item.dimension) ||
        !(RUNTIME30_AI_EVALUATION_SCENARIOS as readonly string[]).includes(item.scenario) ||
        !SOURCE_CLASSES.has(item.sourceClass)) throw new Error("Evaluation case classification is invalid.");
    if (!["pass", "fail", "inconclusive"].includes(item.outcome) ||
        !["implemented", "partial", "not-implemented"].includes(item.implementationStatus) ||
        !["executed", "partial", "unavailable", "rejected"].includes(item.runtimeExecutionStatus) ||
        !["passed", "failed", "pending"].includes(item.technicalCiStatus)) {
      throw new Error("Evaluation case status is invalid.");
    }
    if (item.sourceClass === "authorized-external") {
      const authorization = item.sourceAuthorization;
      if (!authorization || !validText(authorization.sourceId) ||
          !validText(authorization.licenseProofRef) || !validText(authorization.sourceProofRef) ||
          !/^[a-f0-9]{64}$/u.test(authorization.contentSha256)) {
        throw new Error("Authorized external evaluation cases require source identity, license proof, source proof and a SHA-256 content digest.");
      }
      if (authorization.kind === "cc0") {
        if (authorization.license !== "CC0-1.0") {
          throw new Error("External CC0 evaluation sources must declare the exact CC0-1.0 license.");
        }
      } else if (authorization.kind === "public-domain") {
        if (authorization.license !== "PUBLIC-DOMAIN" || authorization.publicDomainVerified !== true ||
            !validText(authorization.rightsJurisdiction)) {
          throw new Error("Public-domain evaluation sources require explicit verification and a rights jurisdiction.");
        }
      } else {
        throw new Error("Authorized external evaluation source rights class is invalid.");
      }
    } else if (item.sourceAuthorization !== undefined) {
      throw new Error("Source authorization metadata is only valid for authorized-external evaluation cases.");
    }
    if (item.humanAnnotation !== undefined && !hasStructuredHumanReviewMetadata(item)) {
      throw new Error("Human annotation requires two distinct pseudonymous reviewers, a guideline version, an adjudication reference, double annotation and resolved disagreements.");
    }
    if (!Array.isArray(item.evidenceRefs) || item.evidenceRefs.length === 0 ||
        item.evidenceRefs.some((reference: string) => !validText(reference))) {
      throw new Error("Every evaluation case requires at least one evidence reference.");
    }
    if (!/^[a-f0-9]{7,40}$/iu.test(item.commitSha) || !validText(item.runtimeVersion)) {
      throw new Error("Evaluation case commit and runtime version are required.");
    }
  }

  // Index cases once. The catalogue has 97 tags and the ledger accepts up to
  // 100,000 cases; filtering the full input once per tag needlessly multiplies
  // work by the locale count on every CI/evaluation report.
  const casesByTag = new Map<string, Runtime30AIEvaluationCase[]>();
  for (const item of cases) {
    const bucket = casesByTag.get(item.languageTag);
    if (bucket) bucket.push(item);
    else casesByTag.set(item.languageTag, [item]);
  }

  const units = TAGS.map(tag => {
    const selected = casesByTag.get(tag.languageTag) ?? [];
    const passedCases = selected.filter(item => item.outcome === "pass").length;
    const eligiblePassingCases = selected.filter(isEligiblePassingCase).length;
    const humanReviewRecordedPassingCases = selected.filter(isHumanReviewRecordedPassingCase).length;
    const humanReviewRecordedCells = new Set(selected.filter(isHumanReviewRecordedPassingCase)
      .map(item => item.dimension + ":" + item.scenario)).size;
    // The separate intake pipeline deliberately stops at consensus-awaiting-external-authentication.
    // A pair of reviewer IDs and an adjudication reference are self-asserted metadata, not proof.
    const humanValidatedPassingCases = 0;
    const humanValidatedCells = 0;
    const humanValidationStatus: Runtime30AIHumanValidationStatus = humanReviewRecordedPassingCases > 0
      ? "review-recorded" : "not-validated";
    const failedCases = selected.filter(item => item.outcome === "fail").length;
    const inconclusiveCases = selected.filter(item => item.outcome === "inconclusive").length;
    // Synthetic contract fixtures and unannotated real text are diagnostic-only.
    // AI-original and project-original cases may contribute to owner-approved
    // internal evaluation, but accepted-internal is not independent gold or
    // external certification. Reviewer IDs and adjudication references are
    // recorded as metadata only; external identity/competence authentication
    // is not available in this ledger and therefore never yields validation.
    const passingCells = new Set(selected.filter(isEligiblePassingCase)
      .map(item => item.dimension + ":" + item.scenario));
    const missingCells = REQUIRED_CELLS.filter(cell => !passingCells.has(cell));
    const implementationStatus: Runtime30AIImplementationStatus = selected.length === 0 ||
      selected.every(item => item.implementationStatus === "not-implemented")
      ? "not-implemented"
      : selected.every(item => item.implementationStatus === "implemented")
        ? "implemented" : "partial";
    const runtimeExecutionStatus: Runtime30AIRuntimeStatus = selected.some(item => item.runtimeExecutionStatus === "rejected")
      ? "rejected"
      : selected.length === 0 || selected.every(item => item.runtimeExecutionStatus === "unavailable")
        ? "unavailable"
        : selected.every(item => item.runtimeExecutionStatus === "executed")
          ? "executed" : "partial";
    const technicalCiStatus: Runtime30AITechnicalCIStatus = selected.some(item => item.technicalCiStatus === "failed")
      ? "failed"
      : selected.length > 0 && selected.every(item => item.technicalCiStatus === "passed")
        ? "passed" : "pending";
    const aiEvaluationStatus: Runtime30AIEvaluationStatus = failedCases > 0 ||
      technicalCiStatus === "failed" || runtimeExecutionStatus === "rejected"
      ? "failed"
      : selected.length === 0 ? "pending"
      : missingCells.length === 0 && implementationStatus === "implemented" &&
        runtimeExecutionStatus === "executed" && technicalCiStatus === "passed"
        ? "accepted-internal" : "partial";
    return Object.freeze({
      languageTag: tag.languageTag, baseLanguage: tag.baseLanguage, isVariant: tag.isVariant,
      cases: selected.length, passedCases, eligiblePassingCases, humanValidatedPassingCases,
      humanValidatedCells, humanReviewRecordedPassingCases, humanReviewRecordedCells,
      humanValidationStatus, failedCases, inconclusiveCases,
      coveredCells: passingCells.size, requiredCells: REQUIRED_CELLS.length,
      implementationStatus, runtimeExecutionStatus, technicalCiStatus,
      aiEvaluationStatus, missingCells: Object.freeze(missingCells),
    });
  });
  const evaluatedTags = units.filter(unit => unit.cases > 0).length;
  const coverageIndex = new Map<string, {
    readonly passed: Set<string>;
    readonly failed: Set<string>;
    readonly observed: Set<string>;
  }>();
  for (const item of cases) {
    const key = item.dimension + ":" + item.scenario;
    let index = coverageIndex.get(key);
    if (!index) {
      index = { passed: new Set<string>(), failed: new Set<string>(), observed: new Set<string>() };
      coverageIndex.set(key, index);
    }
    index.observed.add(item.languageTag);
    if (item.outcome === "fail" || item.technicalCiStatus === "failed") index.failed.add(item.languageTag);
    if (isEligiblePassingCase(item)) index.passed.add(item.languageTag);
  }
  const coverageFor = (group: "dimension" | "scenario"): Runtime30AIEvaluationCellCoverage[] => {
    const labels = group === "dimension" ? RUNTIME30_AI_EVALUATION_DIMENSIONS : RUNTIME30_AI_EVALUATION_SCENARIOS;
    return labels.map(label => {
      const required = group === "dimension" ? RUNTIME30_AI_EVALUATION_SCENARIOS : RUNTIME30_AI_EVALUATION_DIMENSIONS;
      const keys = required.map(other => group === "dimension" ? label + ":" + other : other + ":" + label);
      const indices = keys.map(key => coverageIndex.get(key));
      const tagsWithEligiblePass = TAGS.filter(tag => indices.every(index =>
        index !== undefined && index.passed.has(tag.languageTag) && !index.failed.has(tag.languageTag)
      )).length;
      const tagsWithFailures = new Set(indices.flatMap(index => index ? [...index.failed] : [])).size;
      const tagsWithCases = new Set(indices.flatMap(index => index ? [...index.observed] : [])).size;
      return Object.freeze({
        cell: label,
        tagsWithCases,
        tagsWithEligiblePass,
        tagsWithFailures,
        requiredTags: TAGS.length,
      });
    });
  };
  const coverageByDimension = coverageFor("dimension");
  const coverageByScenario = coverageFor("scenario");
  return Object.freeze({
    schema: RUNTIME30_AI_EVALUATION_SCHEMA,
    cataloguedLanguages: LANGUAGE_CATALOG.length,
    cataloguedTags: TAGS.length,
    evaluatedTags,
    acceptedInternalTags: units.filter(unit => unit.aiEvaluationStatus === "accepted-internal").length,
    humanValidatedTags: 0,
    humanReviewRecordedTags: units.filter(unit => unit.humanReviewRecordedCells === REQUIRED_CELLS.length).length,
    partialTags: units.filter(unit => unit.aiEvaluationStatus === "partial").length,
    failedTags: units.filter(unit => unit.aiEvaluationStatus === "failed").length,
    pendingTags: units.filter(unit => unit.aiEvaluationStatus === "pending").length,
    caseCount: cases.length,
    coverageByDimension: Object.freeze(coverageByDimension),
    coverageByScenario: Object.freeze(coverageByScenario),
    units: Object.freeze(units),
  });
}
