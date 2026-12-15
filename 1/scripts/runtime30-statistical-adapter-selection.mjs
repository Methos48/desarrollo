/** Select incremental statistical profile updates using only withheld new-work segments. */
const METRICS = Object.freeze([
  ["correctTop1", "higher"],
  ["correctTop3", "higher"],
  ["top1ScoreMargin", "higher"],
  ["expectedLanguageScore", "higher"],
  ["expectedLanguageScoreGap", "higher"],
]);

export function selectRuntime30StatisticalLanguageUpdateWithoutHoldoutRegression(
  baselineEvaluation,
  candidateEvaluation,
  options = {},
) {
  const tolerance = options.tolerance ?? 1e-10;
  const invalid = (message) => {
    throw Object.assign(new Error(message), { code: "STATISTICAL_ADAPTER_SELECTION_INVALID" });
  };
  if (!Number.isFinite(tolerance) || tolerance < 0 || tolerance > 1e-3) {
    invalid("Statistical selection tolerance is invalid.");
  }
  const beforeRows = baselineEvaluation?.perLanguage;
  const afterRows = candidateEvaluation?.perLanguage;
  if (!Array.isArray(beforeRows) || !Array.isArray(afterRows) ||
      beforeRows.length === 0 || beforeRows.length !== afterRows.length) {
    invalid("Statistical selection requires the same non-empty internal holdout language set.");
  }
  const toMap = (rows, label) => {
    const map = new Map();
    for (const row of rows) {
      if (!row || typeof row.languageBase !== "string" || row.languageBase.length === 0 ||
          (row.sourceId !== undefined && row.sourceId !== null &&
           (typeof row.sourceId !== "string" || row.sourceId.length === 0))) {
        invalid(label + " contains missing language or source identifiers.");
      }
      const key = typeof row.sourceId === "string" ? row.sourceId : row.languageBase;
      if (map.has(key)) invalid(label + " contains duplicate source/language evaluation identifiers.");
      map.set(key, row);
    }
    return map;
  };
  const before = toMap(beforeRows, "Baseline internal holdout");
  const after = toMap(afterRows, "Candidate internal holdout");
  if (before.size !== after.size || [...before.keys()].some(key => !after.has(key)) ||
      [...before.entries()].some(([key, row]) => row.languageBase !== after.get(key)?.languageBase)) {
    invalid("Baseline and candidate internal holdouts must cover the exact same source/language evaluations.");
  }
  const regressions = [];
  const improvements = [];
  for (const [metric, direction] of METRICS) {
    for (const [evaluationId, prior] of before) {
      const next = after.get(evaluationId);
      const languageBase = prior.languageBase;
      const priorValue = prior[metric];
      const nextValue = next[metric];
      if (metric === "correctTop1" || metric === "correctTop3") {
        if (typeof priorValue !== "boolean" || typeof nextValue !== "boolean") {
          invalid("Classification holdout metrics must be boolean.");
        }
        const delta = Number(nextValue) - Number(priorValue);
        const row = Object.freeze({ languageBase, sourceId: prior.sourceId ?? null, metric, before: priorValue, after: nextValue, delta });
        if (delta < 0) regressions.push(row);
        else if (delta > 0) improvements.push(row);
        continue;
      }
      if (!Number.isFinite(priorValue) || !Number.isFinite(nextValue)) {
        invalid("Numeric holdout metric " + metric + " must be finite.");
      }
      const delta = nextValue - priorValue;
      const row = Object.freeze({ languageBase, sourceId: prior.sourceId ?? null, metric, before: priorValue, after: nextValue, delta });
      const degraded = direction === "higher" ? delta < -tolerance : delta > tolerance;
      const improved = direction === "higher" ? delta > tolerance : delta < -tolerance;
      if (degraded) regressions.push(row);
      else if (improved) improvements.push(row);
    }
  }
  const accepted = regressions.length === 0 && improvements.length > 0;
  return Object.freeze({
    accepted,
    reason: regressions.length > 0 ? "internal-holdout-regression" :
      improvements.length === 0 ? "no-measurable-internal-holdout-improvement" : "internal-holdout-improved-without-regression",
    languagesCompared: new Set([...before.values()].map(row => row.languageBase)).size,
    sourceHoldoutsCompared: before.size,
    improvedMetrics: improvements.length,
    regressions: Object.freeze(regressions),
    improvements: Object.freeze(improvements),
    selectionScope: "new-source-within-work-holdout-only",
  });
}


/**
 * Validate an incremental update by leaving out one entire new source work per fold.
 * Each fold's candidate is fitted only on the other new works. The final independent
 * whole-work holdout remains untouched for release acceptance.
 */
export function selectRuntime30StatisticalCrossWorkUpdateWithoutHoldoutRegression({
  languageBase,
  sourceIds,
  baselineProfile,
  buildCandidateProfile,
  evaluateHoldout,
  minimumTrainingSources = 1,
  minimumSourceFamilies = 1,
  sourceFamilyKeys = null,
  tolerance = 1e-10,
} = {}) {
  const invalid = (message) => {
    throw Object.assign(new Error(message), { code: "STATISTICAL_CROSS_WORK_SELECTION_INVALID" });
  };
  if (typeof languageBase !== "string" || languageBase.length === 0 ||
      !Array.isArray(sourceIds) || sourceIds.some(id => typeof id !== "string" || id.length === 0) ||
      new Set(sourceIds).size !== sourceIds.length ||
      !baselineProfile || typeof buildCandidateProfile !== "function" ||
      typeof evaluateHoldout !== "function" ||
      !Number.isSafeInteger(minimumTrainingSources) || minimumTrainingSources < 1 ||
      minimumTrainingSources > 100 ||
      !Number.isSafeInteger(minimumSourceFamilies) || minimumSourceFamilies < 1 ||
      minimumSourceFamilies > 100 ||
      !Number.isFinite(tolerance) || tolerance < 0 || tolerance > 1e-3) {
    invalid("Cross-work statistical selection requires unique source works, compatible callbacks and bounded thresholds.");
  }
  const orderedSourceIds = [...sourceIds].sort();
  const selectionScope = "leave-one-source-work-out-cross-validation";
  let sourceFamilyCount = 0;
  if (minimumSourceFamilies > 1) {
    if (!Array.isArray(sourceFamilyKeys) || sourceFamilyKeys.length !== orderedSourceIds.length ||
        sourceFamilyKeys.some(key => typeof key !== "string" || key.trim().length === 0)) {
      invalid("A source-family diversity floor requires one non-empty family key per work.");
    }
    sourceFamilyCount = new Set(sourceFamilyKeys).size;
  } else if (Array.isArray(sourceFamilyKeys)) {
    if (sourceFamilyKeys.length !== orderedSourceIds.length ||
        sourceFamilyKeys.some(key => typeof key !== "string" || key.trim().length === 0)) {
      invalid("Optional source-family keys must align with every work.");
    }
    sourceFamilyCount = new Set(sourceFamilyKeys).size;
  }
  const insufficient = (reason) => Object.freeze({
    accepted: false,reason,languagesCompared:0,sourceHoldoutsCompared:0,improvedMetrics:0,
    regressions:Object.freeze([]),improvements:Object.freeze([]),selectionScope,
    minimumTrainingSources,sourceFamilyCount,minimumSourceFamilies,
  });
  if (minimumSourceFamilies > 1 && sourceFamilyCount < minimumSourceFamilies) {
    return insufficient("insufficient-cross-source-family-diversity");
  }
  if (orderedSourceIds.length < minimumTrainingSources + 1) {
    return insufficient("insufficient-cross-work-training-source-diversity");
  }
  const baselineRows = [];
  const candidateRows = [];
  const readSingleRow = (rows, sourceId, label) => {
    if (!Array.isArray(rows) || rows.length !== 1) {
      invalid(label + " must return exactly one held-out language/source row.");
    }
    const row = rows[0];
    if (!row || row.languageBase !== languageBase || row.sourceId !== sourceId) {
      invalid(label + " must preserve the exact held-out language and source identity.");
    }
    return row;
  };
  for (const heldOutSourceId of orderedSourceIds) {
    const foldTrainingSourceIds = orderedSourceIds.filter(id => id !== heldOutSourceId);
    if (foldTrainingSourceIds.length < minimumTrainingSources) {
      return insufficient("insufficient-cross-work-training-source-diversity");
    }
    const candidateProfile = buildCandidateProfile(Object.freeze(foldTrainingSourceIds), heldOutSourceId);
    if (!candidateProfile) {
      return insufficient("cross-work-candidate-profile-empty");
    }
    const baselineRow = readSingleRow(
      evaluateHoldout(baselineProfile, heldOutSourceId),
      heldOutSourceId,
      "Baseline cross-work holdout",
    );
    const candidateRow = readSingleRow(
      evaluateHoldout(candidateProfile, heldOutSourceId),
      heldOutSourceId,
      "Candidate cross-work holdout",
    );
    baselineRows.push(baselineRow);
    candidateRows.push(candidateRow);
  }
  const selection = selectRuntime30StatisticalLanguageUpdateWithoutHoldoutRegression(
    { perLanguage: baselineRows },
    { perLanguage: candidateRows },
    { tolerance },
  );
  return Object.freeze({
    ...selection,
    selectionScope,
    sourceHoldoutsCompared: orderedSourceIds.length,
    minimumTrainingSources,
    sourceFamilyCount,
    minimumSourceFamilies,
  });
}


/**
 * Resolve the evidence floor for a new-work cross-validation batch.
 *
 * Two independent source families remain the default. A narrowly bounded
 * fallback is available only for at least five complete public-domain works
 * by at least five named authors from one family. In that case, each fold
 * must train on at least four other works. The caller still runs every
 * leave-one-work-out comparison and rejects any metric regression.
 */
export function resolveRuntime30StatisticalSourceDiversityPolicy({
  sourceIds,
  sourceFamilyKeys,
  sourceMetadata,
  minimumSourceFamilies = 2,
  minimumSingleFamilyWorks = 5,
  minimumSingleFamilyAuthors = 5,
  minimumSingleFamilyTrainingSources = 4,
} = {}) {
  const invalid = (message) => {
    throw Object.assign(new Error(message), { code: "STATISTICAL_SOURCE_DIVERSITY_POLICY_INVALID" });
  };
  if (!Array.isArray(sourceIds) || sourceIds.length === 0 ||
      sourceIds.some(id => typeof id !== "string" || id.length === 0) ||
      new Set(sourceIds).size !== sourceIds.length ||
      !Array.isArray(sourceFamilyKeys) || sourceFamilyKeys.length !== sourceIds.length ||
      sourceFamilyKeys.some(key => typeof key !== "string" || key.trim().length === 0) ||
      !Number.isSafeInteger(minimumSourceFamilies) || minimumSourceFamilies < 2 ||
      !Number.isSafeInteger(minimumSingleFamilyWorks) || minimumSingleFamilyWorks < 5 ||
      !Number.isSafeInteger(minimumSingleFamilyAuthors) || minimumSingleFamilyAuthors < 5 ||
      !Number.isSafeInteger(minimumSingleFamilyTrainingSources) ||
      minimumSingleFamilyTrainingSources < 4 ||
      minimumSingleFamilyTrainingSources >= minimumSingleFamilyWorks) {
    invalid("Source-family policy requires unique source works, aligned family keys and strict minimums.");
  }
  const sourceFamilyCount = new Set(sourceFamilyKeys).size;
  if (sourceFamilyCount >= minimumSourceFamilies) {
    return Object.freeze({
      accepted: true,
      reason: "independent-source-family-diversity",
      policy: "independent-source-families",
      sourceFamilyCount,
      minimumSourceFamilies,
      minimumTrainingSources: 1,
      distinctAuthorCount: null,
      minimumDistinctAuthors: null,
    });
  }

  if (sourceFamilyCount !== 1 || sourceIds.length < minimumSingleFamilyWorks ||
      !Array.isArray(sourceMetadata) || sourceMetadata.length !== sourceIds.length) {
    return Object.freeze({
      accepted: false,
      reason: "insufficient-cross-source-family-diversity",
      policy: "rejected-insufficient-source-family-diversity",
      sourceFamilyCount,
      minimumSourceFamilies,
      minimumTrainingSources: 1,
      distinctAuthorCount: 0,
      minimumDistinctAuthors: minimumSingleFamilyAuthors,
    });
  }

  const metadataById = new Map();
  for (const source of sourceMetadata) {
    if (!source || typeof source.sourceId !== "string" || source.sourceId.length === 0 ||
        metadataById.has(source.sourceId)) {
      invalid("Single-family evidence must provide one unique metadata record for every source work.");
    }
    metadataById.set(source.sourceId, source);
  }
  const works = sourceIds.map(sourceVersionId => {
    const separator = sourceVersionId.indexOf("@");
    const sourceId = separator > 0 ? sourceVersionId.slice(0, separator) : sourceVersionId;
    return metadataById.get(sourceId);
  });
  if (works.some(source => !source)) {
    invalid("Single-family evidence is missing metadata for a source work.");
  }

  const wholeWorkTypes = new Set([
    "cc0-repository-file",
    "project-gutenberg",
    "soranoha-public-domain-plaintext",
    "commons-public-domain-scan",
  ]);
  const namedAuthors = new Set();
  const completePublicDomainWorks = works.every(source => {
    const author = typeof source.author === "string" ? source.author.trim() : "";
    const authorKey = author.normalize("NFKC").toLocaleLowerCase("en");
    const anonymous = !author || /^(?:anonymous|anon\.?|unknown|various(?: authors)?|community contributors?)$/u.test(authorKey);
    const publicDomain = typeof source.workLicense === "string" &&
      /^public domain in /iu.test(source.workLicense.trim());
    const rightsProof = [source.rightsProofUrl, source.licenseProofUrl, source.sourceProofUrl]
      .some(value => typeof value === "string" && /^https:\/\//u.test(value));
    if (!anonymous) namedAuthors.add(authorKey);
    return !anonymous && publicDomain && rightsProof && wholeWorkTypes.has(source.sourceType);
  });
  const distinctAuthorCount = namedAuthors.size;
  const accepted = completePublicDomainWorks &&
    distinctAuthorCount >= minimumSingleFamilyAuthors &&
    sourceIds.length >= minimumSingleFamilyTrainingSources + 1;
  return Object.freeze({
    accepted,
    reason: accepted
      ? "single-family-independent-work-and-author-diversity"
      : "insufficient-single-family-author-and-work-diversity",
    policy: accepted
      ? "single-family-multi-author-whole-work-cross-validation"
      : "rejected-insufficient-single-family-author-and-work-diversity",
    sourceFamilyCount,
    minimumSourceFamilies,
    minimumTrainingSources: accepted ? minimumSingleFamilyTrainingSources : 1,
    distinctAuthorCount,
    minimumDistinctAuthors: minimumSingleFamilyAuthors,
    sourceCount: sourceIds.length,
  });
}
