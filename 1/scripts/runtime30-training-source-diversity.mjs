/**
 * Shared source-diversity rules for RUNTIME-30 training preflight and promotion.
 * A source is counted once by immutable sourceId within its base language;
 * multiple file versions or sampled blocks from the same source do not increase
 * diversity.
 */
export const RUNTIME30_MINIMUM_DISTINCT_TRAINING_SOURCES_PER_LANGUAGE = 2;
/**
 * This threshold controls only diversity eligibility: smaller documents may
 * still contribute useful training text and remain included in trainingSourceCount,
 * but they are excluded from trainingSourceDiversityCount and cannot satisfy
 * the two-independent-work requirement.
 *
 * A source contributes to independent-work diversity only when at least 1,000
 * code points survive the training/holdout split and remain in the training
 * partition. Tiny snippets and near-empty documents cannot satisfy diversity.
 */
export const RUNTIME30_MINIMUM_TRAINING_CODE_POINTS_PER_SOURCE = 1_000;

function fail(message, code = "TRAINING_SOURCE_DIVERSITY_INSUFFICIENT") {
  throw Object.assign(new Error(message), { code });
}

export function countRuntime30TrainingSourcesPerLanguage(sourceRows, languageTags) {
  if (!Array.isArray(sourceRows) || !Array.isArray(languageTags) ||
      languageTags.length === 0 ||
      languageTags.some(tag => typeof tag !== "string" || tag.trim().length === 0) ||
      new Set(languageTags).size !== languageTags.length) {
    fail("Training-source diversity requires source rows and unique canonical language tags.", "TRAINING_SOURCE_DIVERSITY_INVALID");
  }

  const expected = new Set(languageTags);
  const sourcesByLanguage = new Map(languageTags.map(tag => [tag, new Set()]));
  const sourceLanguage = new Map();

  for (const row of sourceRows) {
    if (!row || typeof row !== "object" ||
        typeof row.sourceId !== "string" || row.sourceId.trim().length === 0 ||
        typeof row.languageBase !== "string" || !expected.has(row.languageBase) ||
        !Number.isSafeInteger(row.trainingCodePoints) || row.trainingCodePoints < 0) {
      fail("Training-source diversity encountered a missing source ID or unexpected base language.", "TRAINING_SOURCE_DIVERSITY_INVALID");
    }
    const sourceId = row.sourceId.trim();
    const previousLanguage = sourceLanguage.get(sourceId);
    if (previousLanguage && previousLanguage !== row.languageBase) {
      fail("A training source ID is assigned to more than one base language: " + sourceId, "TRAINING_SOURCE_DIVERSITY_INVALID");
    }
    sourceLanguage.set(sourceId, row.languageBase);
    if (row.trainingCodePoints >= RUNTIME30_MINIMUM_TRAINING_CODE_POINTS_PER_SOURCE) {
      sourcesByLanguage.get(row.languageBase).add(sourceId);
    }
  }

  return Object.freeze(Object.fromEntries(
    languageTags.map(tag => [tag, sourcesByLanguage.get(tag).size])
  ));
}

/**
 * Hard pre-SGD gate for incremental and full-corpus rebuilds alike. A language
 * that lacks two independently identified works above the text threshold is
 * rejected before any engine changes; the remedy is more authorized source
 * material, never lowering the diversity requirement.
 */
export function assertRuntime30TrainingSourceCountsPerLanguage(
  trainingSourcesPerLanguage,
  languageTags
) {
  if (!trainingSourcesPerLanguage || typeof trainingSourcesPerLanguage !== "object" ||
      Array.isArray(trainingSourcesPerLanguage) ||
      !Array.isArray(languageTags) || languageTags.length === 0) {
    fail("A new checkpoint requires an auditable source count for every base language.");
  }

  const expected = new Set(languageTags);
  const keys = Object.keys(trainingSourcesPerLanguage);
  const missingOrInsufficient = languageTags.filter(tag =>
    !Number.isSafeInteger(trainingSourcesPerLanguage[tag]) ||
    trainingSourcesPerLanguage[tag] < RUNTIME30_MINIMUM_DISTINCT_TRAINING_SOURCES_PER_LANGUAGE
  );
  const unexpected = keys.filter(tag => !expected.has(tag));

  if (keys.length !== languageTags.length || missingOrInsufficient.length > 0 || unexpected.length > 0) {
    fail(
      "A new checkpoint requires at least " +
      RUNTIME30_MINIMUM_DISTINCT_TRAINING_SOURCES_PER_LANGUAGE +
      " distinct non-holdout training works for every base language, each contributing at least " +
      RUNTIME30_MINIMUM_TRAINING_CODE_POINTS_PER_SOURCE +
      " code points to the training partition; insufficient coverage: " +
      [
        ...missingOrInsufficient.map(tag => tag + "=" + String(trainingSourcesPerLanguage[tag] ?? "missing")),
        ...unexpected.map(tag => tag + "=unexpected")
      ].join(", ") + "."
    );
  }
  return true;
}
