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
      if (!row || typeof row.languageBase !== "string" ||
          row.languageBase.length === 0 || map.has(row.languageBase)) {
        invalid(label + " contains missing or duplicate language identifiers.");
      }
      map.set(row.languageBase, row);
    }
    return map;
  };
  const before = toMap(beforeRows, "Baseline internal holdout");
  const after = toMap(afterRows, "Candidate internal holdout");
  if (before.size !== after.size || [...before.keys()].some(tag => !after.has(tag))) {
    invalid("Baseline and candidate internal holdouts must cover the exact same languages.");
  }
  const regressions = [];
  const improvements = [];
  for (const [metric, direction] of METRICS) {
    for (const [languageBase, prior] of before) {
      const next = after.get(languageBase);
      const priorValue = prior[metric];
      const nextValue = next[metric];
      if (metric === "correctTop1" || metric === "correctTop3") {
        if (typeof priorValue !== "boolean" || typeof nextValue !== "boolean") {
          invalid("Classification holdout metrics must be boolean.");
        }
        const delta = Number(nextValue) - Number(priorValue);
        const row = Object.freeze({ languageBase, metric, before: priorValue, after: nextValue, delta });
        if (delta < 0) regressions.push(row);
        else if (delta > 0) improvements.push(row);
        continue;
      }
      if (!Number.isFinite(priorValue) || !Number.isFinite(nextValue)) {
        invalid("Numeric holdout metric " + metric + " must be finite.");
      }
      const delta = nextValue - priorValue;
      const row = Object.freeze({ languageBase, metric, before: priorValue, after: nextValue, delta });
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
    languagesCompared: before.size,
    improvedMetrics: improvements.length,
    regressions: Object.freeze(regressions),
    improvements: Object.freeze(improvements),
    selectionScope: "new-source-within-work-holdout-only",
  });
}
