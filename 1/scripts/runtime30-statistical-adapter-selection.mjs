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
 * Select a full statistical candidate against a training-only internal holdout.
 * Languages whose own target score regresses are restored to the baseline profile.
 * If another language's profile becomes an over-strong competitor, that competitor
 * is restored instead. The final whole-work holdout is deliberately not consumed
 * by this selector; it remains untouched for release acceptance.
 */
export function selectRuntime30StatisticalProfileUsingInternalHoldout({
  candidateProfile,
  baselineProfile,
  baselineEvaluation,
  candidateEvaluation,
  evaluateProfile,
  manifestSha256For,
  tolerance = 1e-10,
} = {}) {
  const invalid = (message) => {
    throw Object.assign(new Error(message), { code: "STATISTICAL_PROFILE_SELECTION_INVALID" });
  };
  if (!candidateProfile || !baselineProfile ||
      candidateProfile.schemaVersion !== baselineProfile.schemaVersion ||
      candidateProfile.modelType !== baselineProfile.modelType ||
      candidateProfile.normalization !== baselineProfile.normalization ||
      candidateProfile.tokenization !== baselineProfile.tokenization ||
      candidateProfile.smoothing?.method !== baselineProfile.smoothing?.method ||
      candidateProfile.smoothing?.alpha !== baselineProfile.smoothing?.alpha ||
      !Array.isArray(candidateProfile.languages) ||
      !Array.isArray(baselineProfile.languages) ||
      typeof evaluateProfile !== "function" ||
      typeof manifestSha256For !== "function" ||
      !Number.isFinite(tolerance) || tolerance < 0 || tolerance > 1e-3) {
    invalid("Internal-holdout profile selection requires compatible baseline/candidate profiles and bounded callbacks.");
  }
  const readProfiles = (profile, label) => {
    const map = new Map();
    for (const language of profile.languages) {
      if (!language || typeof language.languageBase !== "string" ||
          !Number.isSafeInteger(language.recordCount) || language.recordCount < 1 ||
          map.has(language.languageBase)) {
        invalid(label + " contains an invalid or duplicate language profile.");
      }
      map.set(language.languageBase, language);
    }
    return map;
  };
  const candidateLanguages = readProfiles(candidateProfile, "Candidate profile");
  const baselineLanguages = readProfiles(baselineProfile, "Baseline profile");
  if (candidateLanguages.size === 0 ||
      candidateLanguages.size !== baselineLanguages.size ||
      [...candidateLanguages.keys()].some(tag => !baselineLanguages.has(tag))) {
    invalid("Baseline and candidate profiles must contain exactly the same language set.");
  }
  if (typeof baselineProfile.manifestSha256 !== "string" ||
      !/^[a-f0-9]{64}$/u.test(baselineProfile.manifestSha256) ||
      typeof candidateProfile.manifestSha256 !== "string" ||
      !/^[a-f0-9]{64}$/u.test(candidateProfile.manifestSha256)) {
    invalid("Baseline and candidate profiles require verified manifest SHA-256 values.");
  }
  const readEvaluation = (evaluation, label) => {
    const rows = evaluation?.perLanguage;
    if (!Array.isArray(rows) || rows.length !== candidateLanguages.size) {
      invalid(label + " must evaluate every profiled language exactly once.");
    }
    const map = new Map();
    for (const row of rows) {
      if (!row || typeof row.languageBase !== "string" ||
          !candidateLanguages.has(row.languageBase) || map.has(row.languageBase) ||
          typeof row.correctTop1 !== "boolean" || typeof row.correctTop3 !== "boolean" ||
          !Number.isFinite(row.top1ScoreMargin) ||
          !Number.isFinite(row.expectedLanguageScore) ||
          !Number.isFinite(row.expectedLanguageScoreGap) ||
          (row.predictedTop1 !== undefined && !candidateLanguages.has(row.predictedTop1))) {
        invalid(label + " contains a missing, duplicate or malformed language evaluation.");
      }
      map.set(row.languageBase, row);
    }
    return map;
  };
  const baselineRows = readEvaluation(baselineEvaluation, "Baseline internal holdout");
  let selectedProfile = candidateProfile;
  let selectedEvaluation = candidateEvaluation;
  let selectedRows = readEvaluation(candidateEvaluation, "Candidate internal holdout");
  const rolledBack = new Set();
  const rollbackHistory = [];
  const metricKeys = ["correctTop1", "correctTop3", "top1ScoreMargin", "expectedLanguageScore", "expectedLanguageScoreGap"];
  const findRegressions = () => {
    const regressions = [];
    for (const languageBase of candidateLanguages.keys()) {
      const before = baselineRows.get(languageBase);
      const after = selectedRows.get(languageBase);
      for (const metric of metricKeys) {
        const beforeValue = before[metric];
        const afterValue = after[metric];
        const delta = Number(afterValue) - Number(beforeValue);
        const degraded = metric === "correctTop1" || metric === "correctTop3"
          ? delta < 0
          : delta < -tolerance;
        if (degraded) {
          regressions.push(Object.freeze({
            languageBase,
            predictedTop1:after.predictedTop1 ?? languageBase,
            metric,
            before:beforeValue,
            after:afterValue,
            delta,
          }));
        }
      }
    }
    return regressions;
  };
  let regressions = findRegressions();
  let iterations = 0;
  while (regressions.length > 0 && iterations < candidateLanguages.size) {
    const proposed = new Set();
    for (const regression of regressions) {
      if (regression.metric === "expectedLanguageScore") {
        proposed.add(regression.languageBase);
      } else {
        proposed.add(regression.predictedTop1);
      }
    }
    let added = [...proposed].filter(tag => !rolledBack.has(tag));
    if (added.length === 0) {
      added = [...candidateLanguages.keys()].filter(tag => !rolledBack.has(tag));
    }
    if (added.length === 0) break;
    for (const tag of added) rolledBack.add(tag);
    const languages = [...candidateLanguages.keys()]
      .sort((a,b)=>a<b?-1:a>b?1:0)
      .map(tag => rolledBack.has(tag) ? baselineLanguages.get(tag) : candidateLanguages.get(tag));
    const totalRecords = languages.reduce((sum, language) => sum + language.recordCount, 0);
    const manifestSha256 = manifestSha256For(Object.freeze([...rolledBack].sort()));
    if (typeof manifestSha256 !== "string" || !/^[a-f0-9]{64}$/u.test(manifestSha256)) {
      invalid("Selected statistical profile manifest must be a SHA-256 digest.");
    }
    selectedProfile = {
      ...candidateProfile,
      totalRecords,
      languageCount:languages.length,
      manifestSha256,
      languages,
    };
    selectedEvaluation = evaluateProfile(selectedProfile);
    selectedRows = readEvaluation(selectedEvaluation, "Selected internal holdout");
    rollbackHistory.push(Object.freeze({
      iteration:iterations+1,
      rolledBackLanguageTags:Object.freeze([...added].sort()),
      regressionCountBeforeSelection:regressions.length,
    }));
    iterations++;
    regressions = findRegressions();
  }
  if (regressions.length > 0) {
    invalid("Per-language rollback could not remove every internal holdout regression: " +
      JSON.stringify(regressions));
  }
  const rolledBackLanguageTags = Object.freeze([...rolledBack].sort());
  return Object.freeze({
    profile:selectedProfile,
    evaluation:selectedEvaluation,
    accepted:true,
    status:rolledBack.size===0 ? "full-candidate-retained" : "candidate-selected-with-language-rollback",
    selectionScope:"same-source-interleaved-internal-holdout-only",
    independentWholeWorkHoldoutUsedForSelection:false,
    languagesCompared:candidateLanguages.size,
    iterations,
    rolledBackLanguageTags,
    retainedCandidateLanguageTags:Object.freeze([...candidateLanguages.keys()].filter(tag=>!rolledBack.has(tag)).sort()),
    rollbackHistory:Object.freeze(rollbackHistory),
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
 * Select a first-build statistical profile using source-disjoint folds from the
 * training partition. Each fold rebuilds BOTH baseline and candidate without
 * the held-out work; the independent release holdout is never consumed.
 */
export function selectRuntime30StatisticalBootstrapProfileUsingCrossWorkHoldout({
  languageBase,
  sourceIds,
  holdoutSourceIds,
  sourceFamilyKeys,
  sourceMetadata,
  buildBaselineProfile,
  buildCandidateProfile,
  evaluateHoldout,
  tolerance = 1e-10,
  minimumSourceFamilies = 2,
  minimumCrossFamilyTrainingSources = 1,
  minimumSingleFamilyWorks = 5,
  minimumSingleFamilyAuthors = 5,
  minimumSingleFamilyTrainingSources = 4,
} = {}) {
  const invalid = (message) => {
    throw Object.assign(new Error(message), { code: "STATISTICAL_BOOTSTRAP_CROSS_WORK_SELECTION_INVALID" });
  };
  if (typeof languageBase !== "string" || languageBase.length === 0 ||
      !Array.isArray(sourceIds) || sourceIds.length === 0 ||
      sourceIds.some(id => typeof id !== "string" || id.length === 0) ||
      new Set(sourceIds).size !== sourceIds.length ||
      !Array.isArray(holdoutSourceIds) || holdoutSourceIds.length === 0 ||
      holdoutSourceIds.some(id => typeof id !== "string" || !sourceIds.includes(id)) ||
      new Set(holdoutSourceIds).size !== holdoutSourceIds.length ||
      !Array.isArray(sourceFamilyKeys) || sourceFamilyKeys.length !== sourceIds.length ||
      sourceFamilyKeys.some(key => typeof key !== "string" || key.trim().length === 0) ||
      !Array.isArray(sourceMetadata) || sourceMetadata.length !== sourceIds.length ||
      typeof buildBaselineProfile !== "function" ||
      typeof buildCandidateProfile !== "function" ||
      typeof evaluateHoldout !== "function" ||
      !Number.isFinite(tolerance) || tolerance < 0 || tolerance > 1e-3) {
    invalid("Bootstrap cross-work selection requires aligned source metadata, explicit folds and bounded callbacks.");
  }

  const diversity = resolveRuntime30StatisticalSourceDiversityPolicy({
    sourceIds,
    sourceFamilyKeys,
    sourceMetadata,
    minimumSourceFamilies,
    minimumCrossFamilyTrainingSources,
    minimumSingleFamilyWorks,
    minimumSingleFamilyAuthors,
    minimumSingleFamilyTrainingSources,
  });
  const selectionScope = "bootstrap-language-mean-leave-one-source-work-out-training-only";
  const insufficient = (reason) => Object.freeze({
    accepted: false,
    reason,
    languageBase,
    languagesCompared: 0,
    sourceHoldoutsCompared: 0,
    improvedMetrics: 0,
    regressions: Object.freeze([]),
    improvements: Object.freeze([]),
    selectionScope,
    sourceFamilyCount: diversity.sourceFamilyCount,
    sourceFamilyPolicy: diversity.policy,
    minimumTrainingSources: diversity.minimumTrainingSources,
    minimumSourceFamilies: diversity.minimumSourceFamilies,
    holdoutSourceIds: Object.freeze([]),
    independentWholeWorkHoldoutUsedForSelection: false,
  });
  if (!diversity.accepted) return insufficient(diversity.reason);
  if (sourceIds.length < diversity.minimumTrainingSources + 1 ||
      holdoutSourceIds.some(id => sourceIds.filter(item => item !== id).length < diversity.minimumTrainingSources)) {
    return insufficient("insufficient-bootstrap-cross-work-training-sources");
  }

  const baselineRows = [];
  const candidateRows = [];
  const assertFoldProfile = (profile, heldOutSourceId, label) => {
    if (!profile || !Array.isArray(profile.languages)) {
      invalid(label + " did not return a language profile.");
    }
    const language = profile.languages.find(row => row?.languageBase === languageBase);
    if (!language || !Array.isArray(language.sources) ||
        language.sources.includes(heldOutSourceId)) {
      invalid(label + " is missing the target language or contains the held-out work.");
    }
    return profile;
  };
  const readHoldoutRow = (rows, sourceId, label) => {
    if (!Array.isArray(rows) || rows.length !== 1) {
      invalid(label + " must return exactly one held-out source row.");
    }
    const row = rows[0];
    if (!row || row.languageBase !== languageBase || row.sourceId !== sourceId) {
      invalid(label + " must preserve the exact held-out language and work identity.");
    }
    return row;
  };

  for (const heldOutSourceId of [...holdoutSourceIds].sort()) {
    const foldTrainingSourceIds = Object.freeze(sourceIds.filter(id => id !== heldOutSourceId).sort());
    const baselineProfile = assertFoldProfile(
      buildBaselineProfile(foldTrainingSourceIds, heldOutSourceId),
      heldOutSourceId,
      "Bootstrap baseline fold",
    );
    const candidateProfile = assertFoldProfile(
      buildCandidateProfile(foldTrainingSourceIds, heldOutSourceId),
      heldOutSourceId,
      "Bootstrap candidate fold",
    );
    baselineRows.push(readHoldoutRow(
      evaluateHoldout(baselineProfile, heldOutSourceId),
      heldOutSourceId,
      "Bootstrap baseline evaluation",
    ));
    candidateRows.push(readHoldoutRow(
      evaluateHoldout(candidateProfile, heldOutSourceId),
      heldOutSourceId,
      "Bootstrap candidate evaluation",
    ));
  }

  // Cross-work folds estimate a language's generalization over several
  // independent works. A single work-specific regression must not veto an
  // otherwise consistent language-level gain; however, every aggregate
  // metric must remain non-worse and at least one must improve. The final
  // complete-work independent holdout remains untouched and still gates
  // checkpoint promotion.
  const aggregate = (rows, label) => {
    const metrics = [
      "correctTop1",
      "correctTop3",
      "top1ScoreMargin",
      "expectedLanguageScore",
      "expectedLanguageScoreGap",
    ];
    const values = Object.fromEntries(metrics.map(metric => [metric, []]));
    for (const row of rows) {
      for (const metric of metrics) {
        const value = row[metric];
        if (metric === "correctTop1" || metric === "correctTop3") {
          if (typeof value !== "boolean") {
            invalid(label + " classification metrics must be boolean.");
          }
          values[metric].push(Number(value));
        } else {
          if (!Number.isFinite(value)) {
            invalid(label + " numeric metric " + metric + " must be finite.");
          }
          values[metric].push(value);
        }
      }
    }
    return Object.freeze(Object.fromEntries(metrics.map(metric => [
      metric,
      values[metric].reduce((sum, value) => sum + value, 0) / values[metric].length,
    ])));
  };
  const baselineMean = aggregate(baselineRows, "Bootstrap baseline");
  const candidateMean = aggregate(candidateRows, "Bootstrap candidate");
  const regressions = [];
  const improvements = [];
  for (const metric of [
    "correctTop1",
    "correctTop3",
    "top1ScoreMargin",
    "expectedLanguageScore",
    "expectedLanguageScoreGap",
  ]) {
    const before = baselineMean[metric];
    const after = candidateMean[metric];
    const delta = after - before;
    const row = Object.freeze({ languageBase, metric, before, after, delta });
    if (delta < -tolerance) regressions.push(row);
    else if (delta > tolerance) improvements.push(row);
  }
  const accepted = regressions.length === 0 && improvements.length > 0;
  const selection = Object.freeze({
    accepted,
    reason: regressions.length > 0
      ? "language-mean-internal-holdout-regression"
      : improvements.length === 0
        ? "no-measurable-language-mean-internal-holdout-improvement"
        : "language-mean-improved-without-regression",
    languageBase,
    languagesCompared: 1,
    sourceHoldoutsCompared: holdoutSourceIds.length,
    improvedMetrics: improvements.length,
    regressions: Object.freeze(regressions),
    improvements: Object.freeze(improvements),
    baselineMean,
    candidateMean,
    perLanguage: Object.freeze([Object.freeze({
      languageBase,
      sourceHoldoutsCompared: holdoutSourceIds.length,
      baseline: baselineMean,
      candidate: candidateMean,
    })]),
    selectionScope: "bootstrap-language-mean-cross-work-holdout-training-only",
  });
  return Object.freeze({
    ...selection,
    selectionScope,
    sourceHoldoutsCompared: holdoutSourceIds.length,
    sourceFamilyCount: diversity.sourceFamilyCount,
    sourceFamilyPolicy: diversity.policy,
    minimumTrainingSources: diversity.minimumTrainingSources,
    minimumSourceFamilies: diversity.minimumSourceFamilies,
    holdoutSourceIds: Object.freeze([...holdoutSourceIds].sort()),
    independentWholeWorkHoldoutUsedForSelection: false,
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
  minimumCrossFamilyTrainingSources = 1,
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
      !Number.isSafeInteger(minimumCrossFamilyTrainingSources) || minimumCrossFamilyTrainingSources < 1 ||
      minimumCrossFamilyTrainingSources > 100 ||
      !Number.isSafeInteger(minimumSingleFamilyWorks) || minimumSingleFamilyWorks < 5 ||
      !Number.isSafeInteger(minimumSingleFamilyAuthors) || minimumSingleFamilyAuthors < 5 ||
      !Number.isSafeInteger(minimumSingleFamilyTrainingSources) ||
      minimumSingleFamilyTrainingSources < 4 ||
      minimumSingleFamilyTrainingSources >= minimumSingleFamilyWorks) {
    invalid("Source-family policy requires unique source works, aligned family keys and strict minimums.");
  }
  const sourceFamilyCount = new Set(sourceFamilyKeys).size;
  if (sourceFamilyCount >= minimumSourceFamilies) {
    const enoughIndependentWorks = sourceIds.length >= minimumCrossFamilyTrainingSources + 1;
    return Object.freeze({
      accepted: enoughIndependentWorks,
      reason: enoughIndependentWorks
        ? "independent-source-family-diversity"
        : "insufficient-independent-family-training-source-count",
      policy: enoughIndependentWorks
        ? "independent-source-families"
        : "rejected-insufficient-independent-family-training-works",
      sourceFamilyCount,
      minimumSourceFamilies,
      minimumTrainingSources: minimumCrossFamilyTrainingSources,
      distinctAuthorCount: null,
      minimumDistinctAuthors: null,
      sourceCount: sourceIds.length,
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
    "cc0-thai-oldbooks-work",
    "project-gutenberg",
    "soranoha-public-domain-plaintext",
    "commons-public-domain-scan",
    "commons-hindi-public-domain-scan",
    "commons-urdu-public-domain-scan",
    "commons-vietnamese-public-domain-scan",
    "commons-tamil-public-domain-scan",
    "commons-arabic-public-domain-scan",
    "commons-thai-public-domain-scan",
    "commons-ukrainian-public-domain-scan",
    "commons-farsi-public-domain-scan",
    "cc0-thai-oldbooks-work",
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
