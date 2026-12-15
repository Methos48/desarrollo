import {createHash} from "node:crypto";
import {
  RUNTIME30_SPECIALIST_CORPUS_SCHEMA,
  RUNTIME30_SPECIALIST_TRAINING_LAYERS,
  trainRuntime30SpecialistCorpusProfiles
} from "../dist/index.js";

export const RUNTIME30_SPECIALIST_DISTRIBUTIONAL_EVALUATION_KIND =
  "independent-source-distributional-generalization";

const BASE_LANGUAGES = Object.freeze([
  "en","zh","es","fr","de","ru","ja","pt","it","ar",
  "ko","nl","hi","bn","ur","tr","pl","sv","fa","id",
  "vi","el","he","uk","ro","cs","th","da","no","ta"
]);
const LAYERS = Object.freeze([...RUNTIME30_SPECIALIST_TRAINING_LAYERS]);
const HASH = /^[a-f0-9]{64}$/u;
const TOLERANCE = 1e-12;

function fail(message) {
  throw Object.assign(new Error(message), {code:"SPECIALIST_DISTRIBUTIONAL_EVALUATION_INVALID"});
}

function sha256(value) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function validateSourceRows(rows, label) {
  if (!Array.isArray(rows) || rows.length === 0) fail(label + " must contain source identities.");
  const byLanguage = new Map(BASE_LANGUAGES.map(tag => [tag, new Set()]));
  const globallySeen = new Set();
  for (const row of rows) {
    if (!row || !byLanguage.has(row.languageTag) ||
        typeof row.sourceId !== "string" || row.sourceId.trim().length === 0 ||
        globallySeen.has(row.sourceId)) {
      fail(label + " contains an invalid, duplicate or cross-language source identity.");
    }
    globallySeen.add(row.sourceId);
    byLanguage.get(row.languageTag).add(row.sourceId);
  }
  for (const tag of BASE_LANGUAGES) {
    if (byLanguage.get(tag).size === 0) fail(label + " does not cover " + tag + ".");
  }
  return byLanguage;
}

function validateCheckpoint(checkpoint, label) {
  if (!checkpoint || checkpoint.schema !== RUNTIME30_SPECIALIST_CORPUS_SCHEMA ||
      !Array.isArray(checkpoint.languages) || checkpoint.languages.length !== BASE_LANGUAGES.length) {
    fail(label + " does not contain the current 30-language specialist schema.");
  }
  const byTag = new Map();
  for (const profile of checkpoint.languages) {
    if (!profile || !BASE_LANGUAGES.includes(profile.languageTag) || byTag.has(profile.languageTag)) {
      fail(label + " contains an unexpected or duplicate language profile.");
    }
    for (const layer of LAYERS) {
      const features = profile.layers?.[layer]?.features;
      if (!Array.isArray(features)) fail(label + " is missing layer " + layer + " for " + profile.languageTag + ".");
      const hashes = new Set();
      for (const feature of features) {
        if (!feature || typeof feature.keyHash !== "string" || !HASH.test(feature.keyHash) ||
            hashes.has(feature.keyHash) || !Number.isSafeInteger(feature.sourceSupport) || feature.sourceSupport < 1) {
          fail(label + " contains invalid or duplicate hashed feature evidence.");
        }
        hashes.add(feature.keyHash);
      }
    }
    byTag.set(profile.languageTag, profile);
  }
  if (BASE_LANGUAGES.some(tag => !byTag.has(tag))) fail(label + " is missing a base-language profile.");
  return byTag;
}

function validateHoldoutDocuments(documents) {
  if (!Array.isArray(documents) || documents.length !== BASE_LANGUAGES.length) {
    fail("The independent specialist holdout must contain exactly one document per base language.");
  }
  const seenLanguages = new Set();
  const seenSources = new Set();
  const rows = [];
  for (const document of documents) {
    if (!document || !BASE_LANGUAGES.includes(document.languageTag) ||
        seenLanguages.has(document.languageTag) ||
        typeof document.sourceId !== "string" || document.sourceId.trim().length === 0 ||
        seenSources.has(document.sourceId) ||
        typeof document.text !== "string" || document.text.trim().length === 0) {
      fail("The specialist holdout has missing, repeated or invalid language/source documents.");
    }
    seenLanguages.add(document.languageTag);
    seenSources.add(document.sourceId);
    rows.push(Object.freeze({...document}));
  }
  if (BASE_LANGUAGES.some(tag => !seenLanguages.has(tag))) fail("The specialist holdout is missing a base language.");
  return rows;
}

function compareMetric(rows, metricKey) {
  const deltaSum = rows.reduce((sum, row) => sum + row.delta, 0);
  const improvedLanguages = rows.filter(row => row.delta > TOLERANCE).length;
  const degradedLanguages = rows.filter(row => row.delta < -TOLERANCE).length;
  return Object.freeze({
    metricKey,
    direction: "higher",
    languagesCompared: rows.length,
    meanBefore: rows.reduce((sum, row) => sum + row.before, 0) / rows.length,
    meanAfter: rows.reduce((sum, row) => sum + row.after, 0) / rows.length,
    meanDelta: deltaSum / rows.length,
    improvedLanguages,
    degradedLanguages,
    unchangedLanguages: rows.length - improvedLanguages - degradedLanguages,
    perLanguage: Object.freeze(rows.map(row => Object.freeze({...row})))
  });
}

export function selectRuntime30SpecialistSingleSourceBaselineDocuments(documents) {
  if (!Array.isArray(documents) || documents.length === 0) fail("Specialist bootstrap baseline needs training documents.");
  const byLanguage = new Map(BASE_LANGUAGES.map(tag => [tag, new Map()]));
  for (const document of documents) {
    if (!document || !byLanguage.has(document.languageTag) ||
        typeof document.sourceId !== "string" || !document.sourceId.trim() ||
        typeof document.text !== "string" || !document.text.trim()) {
      fail("Specialist bootstrap baseline received an invalid training document.");
    }
    const works = byLanguage.get(document.languageTag);
    const segments = works.get(document.sourceId) ?? [];
    segments.push(document);
    works.set(document.sourceId, segments);
  }
  const selected = [];
  for (const tag of BASE_LANGUAGES) {
    const works = byLanguage.get(tag);
    if (works.size === 0) fail("Specialist bootstrap baseline has no training work for " + tag + ".");
    const firstSourceId = [...works.keys()].sort()[0];
    selected.push(...works.get(firstSourceId));
  }
  return Object.freeze(selected);
}

/**
 * Measures transfer of unlabelled specialist feature patterns to one complete,
 * source-disjoint work per language. This is explicitly NOT a Gold or correctness test.
 */

/**
 * Select incremental specialist profiles with per-work, same-source internal
 * holdouts. This selector is training-only: the independent complete-work
 * holdout remains untouched and is still the final checkpoint promotion gate.
 */
export function selectRuntime30SpecialistProfilesUsingInternalHoldout({
  baselineCheckpoint,
  candidateCheckpoint,
  internalHoldoutDocuments,
  baselineTrainingSources,
  candidateTrainingSourceVersions,
  minimumHoldoutSources = 2,
  tolerance = TOLERANCE
} = {}) {
  if (!Number.isSafeInteger(minimumHoldoutSources) || minimumHoldoutSources < 2 ||
      minimumHoldoutSources > 100 ||
      !Number.isFinite(tolerance) || tolerance < 0 || tolerance > 1e-3) {
    fail("Specialist internal selection requires bounded holdout-source and tolerance thresholds.");
  }
  const baselineByLanguage = validateCheckpoint(baselineCheckpoint, "Baseline specialist checkpoint");
  const candidateByLanguage = validateCheckpoint(candidateCheckpoint, "Candidate specialist checkpoint");
  const baselineSourcesByLanguage = validateSourceRows(baselineTrainingSources, "Baseline specialist training ledger");
  if (!Array.isArray(candidateTrainingSourceVersions) ||
      candidateTrainingSourceVersions.some(value => typeof value !== "string" || value.trim().length === 0) ||
      new Set(candidateTrainingSourceVersions).size !== candidateTrainingSourceVersions.length) {
    fail("Candidate specialist training versions must be unique, non-empty identifiers.");
  }
  if (!Array.isArray(internalHoldoutDocuments)) {
    fail("Specialist internal holdout documents must be an array.");
  }

  const sourceBase = value => {
    const separator = value.indexOf("@");
    return separator > 0 ? value.slice(0, separator) : value;
  };
  const candidateVersions = new Set(candidateTrainingSourceVersions);
  const baselineSourceBasesByLanguage = new Map(BASE_LANGUAGES.map(tag => [
    tag,
    new Set([...baselineSourcesByLanguage.get(tag)].map(sourceBase))
  ]));
  const grouped = new Map();
  const sourceLanguageById = new Map();
  for (const document of internalHoldoutDocuments) {
    if (!document || !BASE_LANGUAGES.includes(document.languageTag) ||
        typeof document.sourceId !== "string" || document.sourceId.trim().length === 0 ||
        typeof document.text !== "string" || document.text.trim().length === 0) {
      fail("Specialist internal holdout contains missing language, source or text metadata.");
    }
    if (!candidateVersions.has(document.sourceId)) {
      fail("Specialist internal holdout source is absent from the candidate training ledger.");
    }
    const sourceLanguage = sourceLanguageById.get(document.sourceId);
    if (sourceLanguage !== undefined && sourceLanguage !== document.languageTag) {
      fail("Specialist internal holdout source is assigned to more than one base language.");
    }
    sourceLanguageById.set(document.sourceId, document.languageTag);
    if (baselineSourceBasesByLanguage.get(document.languageTag).has(sourceBase(document.sourceId))) {
      fail("Specialist internal holdout source overlaps the baseline training ledger.");
    }
    const key = JSON.stringify([document.languageTag,document.sourceId]);
    const textSegments = grouped.get(key) ?? [];
    textSegments.push(document.text);
    grouped.set(key, textSegments);
  }

  const holdoutsByLanguage = new Map(BASE_LANGUAGES.map(tag => [tag, []]));
  for (const [key, textSegments] of grouped) {
    const [languageTag,sourceId] = JSON.parse(key);
    const extracted = trainRuntime30SpecialistCorpusProfiles([{
      sourceId,
      languageTag,
      text: textSegments.join("\\n")
    }]);
    const heldProfile = extracted.languages.find(profile => profile.languageTag === languageTag);
    if (!heldProfile) fail("Specialist internal holdout extraction omitted " + languageTag + ".");
    holdoutsByLanguage.get(languageTag).push({sourceId, profile:heldProfile});
  }

  const selectedProfiles = new Map();
  const retainedLanguageTags = [];
  const rejectedLanguageTags = [];
  const unchangedLanguageTags = [];
  const perLanguage = [];
  const profileChanged = (before, after) => LAYERS.some(layer =>
    JSON.stringify(before.layers[layer].features) !== JSON.stringify(after.layers[layer].features)
  );

  for (const tag of BASE_LANGUAGES) {
    const baselineProfile = baselineByLanguage.get(tag);
    const candidateProfile = candidateByLanguage.get(tag);
    const workHoldouts = holdoutsByLanguage.get(tag).sort((left,right) =>
      left.sourceId < right.sourceId ? -1 : left.sourceId > right.sourceId ? 1 : 0
    );
    if (!profileChanged(baselineProfile, candidateProfile)) {
      selectedProfiles.set(tag, candidateProfile);
      unchangedLanguageTags.push(tag);
      perLanguage.push(Object.freeze({
        languageTag:tag,decision:"unchanged",reason:"no-specialist-feature-change",
        holdoutSourceCount:workHoldouts.length,minimumHoldoutSources,
        beforeFeatureCoverage:null,afterFeatureCoverage:null,featureCoverageDelta:null,
        beforeCrossSourceFeatureCoverage:null,afterCrossSourceFeatureCoverage:null,
        crossSourceFeatureCoverageDelta:null,perWork:Object.freeze([])
      }));
      continue;
    }
    if (workHoldouts.length < minimumHoldoutSources) {
      selectedProfiles.set(tag, baselineProfile);
      rejectedLanguageTags.push(tag);
      perLanguage.push(Object.freeze({
        languageTag:tag,decision:"rejected",reason:"insufficient-new-work-internal-holdouts",
        holdoutSourceCount:workHoldouts.length,minimumHoldoutSources,
        beforeFeatureCoverage:null,afterFeatureCoverage:null,featureCoverageDelta:null,
        beforeCrossSourceFeatureCoverage:null,afterCrossSourceFeatureCoverage:null,
        crossSourceFeatureCoverageDelta:null,perWork:Object.freeze([])
      }));
      continue;
    }

    const perWork = [];
    let beforeFeatureCoverage = 0;
    let afterFeatureCoverage = 0;
    let beforeCrossSourceFeatureCoverage = 0;
    let afterCrossSourceFeatureCoverage = 0;
    let completeCoverage = true;
    for (const work of workHoldouts) {
      const layerRows = [];
      let workBefore = 0;
      let workAfter = 0;
      let workBeforeCross = 0;
      let workAfterCross = 0;
      for (const layer of LAYERS) {
        const observedFeatures = work.profile.layers?.[layer]?.features;
        if (!Array.isArray(observedFeatures) || observedFeatures.length === 0) {
          completeCoverage = false;
          break;
        }
        const baselineFeatures = new Map(baselineProfile.layers[layer].features.map(item => [item.keyHash,item]));
        const candidateFeatures = new Map(candidateProfile.layers[layer].features.map(item => [item.keyHash,item]));
        let beforeMatched = 0;
        let afterMatched = 0;
        let beforeCross = 0;
        let afterCross = 0;
        for (const observed of observedFeatures) {
          const before = baselineFeatures.get(observed.keyHash);
          const after = candidateFeatures.get(observed.keyHash);
          if (before) {
            beforeMatched++;
            if (before.sourceSupport >= 2) beforeCross++;
          }
          if (after) {
            afterMatched++;
            if (after.sourceSupport >= 2) afterCross++;
          }
        }
        const denominator = observedFeatures.length;
        const row = Object.freeze({
          layer,observedFeatureCount:denominator,
          beforeFeatureCoverage:beforeMatched/denominator,
          afterFeatureCoverage:afterMatched/denominator,
          beforeCrossSourceFeatureCoverage:beforeCross/denominator,
          afterCrossSourceFeatureCoverage:afterCross/denominator
        });
        layerRows.push(row);
        workBefore += row.beforeFeatureCoverage;
        workAfter += row.afterFeatureCoverage;
        workBeforeCross += row.beforeCrossSourceFeatureCoverage;
        workAfterCross += row.afterCrossSourceFeatureCoverage;
      }
      if (!completeCoverage || layerRows.length !== LAYERS.length) break;
      const workRow = Object.freeze({
        sourceId:work.sourceId,
        beforeFeatureCoverage:workBefore/LAYERS.length,
        afterFeatureCoverage:workAfter/LAYERS.length,
        featureCoverageDelta:(workAfter-workBefore)/LAYERS.length,
        beforeCrossSourceFeatureCoverage:workBeforeCross/LAYERS.length,
        afterCrossSourceFeatureCoverage:workAfterCross/LAYERS.length,
        crossSourceFeatureCoverageDelta:(workAfterCross-workBeforeCross)/LAYERS.length,
        layers:Object.freeze(layerRows)
      });
      perWork.push(workRow);
      beforeFeatureCoverage += workRow.beforeFeatureCoverage;
      afterFeatureCoverage += workRow.afterFeatureCoverage;
      beforeCrossSourceFeatureCoverage += workRow.beforeCrossSourceFeatureCoverage;
      afterCrossSourceFeatureCoverage += workRow.afterCrossSourceFeatureCoverage;
    }
    if (!completeCoverage || perWork.length !== workHoldouts.length) {
      selectedProfiles.set(tag, baselineProfile);
      rejectedLanguageTags.push(tag);
      perLanguage.push(Object.freeze({
        languageTag:tag,decision:"rejected",reason:"incomplete-internal-holdout-layer-coverage",
        holdoutSourceCount:workHoldouts.length,minimumHoldoutSources,
        beforeFeatureCoverage:null,afterFeatureCoverage:null,featureCoverageDelta:null,
        beforeCrossSourceFeatureCoverage:null,afterCrossSourceFeatureCoverage:null,
        crossSourceFeatureCoverageDelta:null,perWork:Object.freeze(perWork)
      }));
      continue;
    }

    const count = perWork.length;
    beforeFeatureCoverage /= count;
    afterFeatureCoverage /= count;
    beforeCrossSourceFeatureCoverage /= count;
    afterCrossSourceFeatureCoverage /= count;
    const featureCoverageDelta = afterFeatureCoverage-beforeFeatureCoverage;
    const crossSourceFeatureCoverageDelta =
      afterCrossSourceFeatureCoverage-beforeCrossSourceFeatureCoverage;
    const regressions = [];
    const improvements = [];
    for (const metric of [
      {name:"featureCoverage",delta:featureCoverageDelta},
      {name:"crossSourceFeatureCoverage",delta:crossSourceFeatureCoverageDelta}
    ]) {
      if (metric.delta < -tolerance) regressions.push(metric.name);
      else if (metric.delta > tolerance) improvements.push(metric.name);
    }
    const perWorkRegressions = perWork.flatMap(work => {
      const rows = [];
      if (work.featureCoverageDelta < -tolerance) {
        rows.push(Object.freeze({sourceId:work.sourceId,metric:"featureCoverage",delta:work.featureCoverageDelta}));
      }
      if (work.crossSourceFeatureCoverageDelta < -tolerance) {
        rows.push(Object.freeze({sourceId:work.sourceId,metric:"crossSourceFeatureCoverage",delta:work.crossSourceFeatureCoverageDelta}));
      }
      return rows;
    });
    const accepted = regressions.length===0 && perWorkRegressions.length===0 && improvements.length>0;
    if (accepted) {
      selectedProfiles.set(tag,candidateProfile);
      retainedLanguageTags.push(tag);
    } else {
      selectedProfiles.set(tag,baselineProfile);
      rejectedLanguageTags.push(tag);
    }
    perLanguage.push(Object.freeze({
      languageTag:tag,decision:accepted?"retained":"rejected",
      reason:regressions.length>0||perWorkRegressions.length>0?"internal-holdout-regression":
        improvements.length===0?"no-measurable-internal-holdout-improvement":
        "internal-holdout-improved-without-regression",
      holdoutSourceCount:count,minimumHoldoutSources,
      beforeFeatureCoverage,afterFeatureCoverage,featureCoverageDelta,
      beforeCrossSourceFeatureCoverage,afterCrossSourceFeatureCoverage,crossSourceFeatureCoverageDelta,
      regressions:Object.freeze(regressions),
      perWorkRegressions:Object.freeze(perWorkRegressions),
      improvements:Object.freeze(improvements),
      perWork:Object.freeze(perWork)
    }));
  }

  const languages = Object.freeze(candidateCheckpoint.languages.map(profile =>
    selectedProfiles.get(profile.languageTag)
  ));
  const checkpoint = Object.freeze({
    ...candidateCheckpoint,
    documentsTrained:languages.reduce((sum,profile)=>sum+profile.documentCount,0),
    languages
  });
  return Object.freeze({
    checkpoint,
    selectionKind:"runtime30-specialist-internal-holdout-selection/1.0.0",
    selectionScope:"per-work-new-source-internal-holdout",
    independentHoldoutUsedForSelection:false,
    promotionEligible:false,
    goldValidation:false,
    humanReviewed:false,
    internalHoldoutSourceCount:grouped.size,
    internalHoldoutLanguageCount:BASE_LANGUAGES.filter(tag=>holdoutsByLanguage.get(tag).length>0).length,
    minimumHoldoutSources,
    retainedLanguageTags:Object.freeze(retainedLanguageTags.sort()),
    rejectedLanguageTags:Object.freeze(rejectedLanguageTags.sort()),
    unchangedLanguageTags:Object.freeze(unchangedLanguageTags.sort()),
    perLanguage:Object.freeze(perLanguage)
  });
}

export function evaluateRuntime30SpecialistDistributionalHoldout({
  baselineCheckpoint,
  candidateCheckpoint,
  holdoutDocuments,
  baselineTrainingSources,
  candidateTrainingSources,
  baselineKind
}) {
  if (!["previous-compatible-checkpoint","bootstrap-one-source-per-language"].includes(baselineKind)) {
    fail("Specialist distributional evaluation requires an explicit compatible or bootstrap baseline.");
  }
  const baselineByLanguage = validateCheckpoint(baselineCheckpoint, "Baseline specialist checkpoint");
  const candidateByLanguage = validateCheckpoint(candidateCheckpoint, "Candidate specialist checkpoint");
  const baselineSourcesByLanguage = validateSourceRows(baselineTrainingSources, "Baseline training ledger");
  const candidateSourcesByLanguage = validateSourceRows(candidateTrainingSources, "Candidate training ledger");
  const holdouts = validateHoldoutDocuments(holdoutDocuments);
  for (const document of holdouts) {
    if (baselineSourcesByLanguage.get(document.languageTag).has(document.sourceId) ||
        candidateSourcesByLanguage.get(document.languageTag).has(document.sourceId)) {
      fail("An independent specialist holdout source overlaps a baseline or candidate training source.");
    }
  }

  const holdoutCheckpoint = trainRuntime30SpecialistCorpusProfiles(holdouts);
  const holdoutByLanguage = validateCheckpoint(holdoutCheckpoint, "Independent holdout feature extraction");
  const independentSourcesPerLanguage = [];
  const featureCoverageRows = [];
  const crossSourceCoverageRows = [];

  for (const tag of BASE_LANGUAGES) {
    const holdoutDocument = holdouts.find(item => item.languageTag === tag);
    const heldProfile = holdoutByLanguage.get(tag);
    const baselineProfile = baselineByLanguage.get(tag);
    const candidateProfile = candidateByLanguage.get(tag);
    const layerRows = [];
    const featureCoverage = {before:0,after:0};
    const crossSourceCoverage = {before:0,after:0};

    for (const layer of LAYERS) {
      const observedFeatures = heldProfile.layers[layer].features;
      if (observedFeatures.length === 0) fail("Independent holdout produced no " + layer + " features for " + tag + ".");
      const baselineFeatures = new Map(baselineProfile.layers[layer].features.map(item => [item.keyHash,item]));
      const candidateFeatures = new Map(candidateProfile.layers[layer].features.map(item => [item.keyHash,item]));
      let beforeMatched = 0, afterMatched = 0, beforeCrossSource = 0, afterCrossSource = 0;
      for (const observed of observedFeatures) {
        const before = baselineFeatures.get(observed.keyHash);
        const after = candidateFeatures.get(observed.keyHash);
        if (before) {
          beforeMatched++;
          if (before.sourceSupport >= 2) beforeCrossSource++;
        }
        if (after) {
          afterMatched++;
          if (after.sourceSupport >= 2) afterCrossSource++;
        }
      }
      const denominator = observedFeatures.length;
      const layerRow = Object.freeze({
        layer,
        observedFeatureCount: denominator,
        beforeMatchedFeatureCount: beforeMatched,
        beforeFeatureCoverage: beforeMatched / denominator,
        beforeCrossSourceMatchedFeatureCount: beforeCrossSource,
        beforeCrossSourceFeatureCoverage: beforeCrossSource / denominator,
        afterMatchedFeatureCount: afterMatched,
        afterFeatureCoverage: afterMatched / denominator,
        afterCrossSourceMatchedFeatureCount: afterCrossSource,
        afterCrossSourceFeatureCoverage: afterCrossSource / denominator
      });
      layerRows.push(layerRow);
      featureCoverage.before += layerRow.beforeFeatureCoverage;
      featureCoverage.after += layerRow.afterFeatureCoverage;
      crossSourceCoverage.before += layerRow.beforeCrossSourceFeatureCoverage;
      crossSourceCoverage.after += layerRow.afterCrossSourceFeatureCoverage;
    }

    featureCoverage.before /= LAYERS.length;
    featureCoverage.after /= LAYERS.length;
    crossSourceCoverage.before /= LAYERS.length;
    crossSourceCoverage.after /= LAYERS.length;
    const inputSha256 = sha256(holdoutDocument.text);
    const codePoints = [...holdoutDocument.text].length;
    independentSourcesPerLanguage.push(Object.freeze({
      languageTag: tag,
      sourceId: holdoutDocument.sourceId,
      inputSha256,
      holdoutCodePoints: codePoints,
      layerCount: LAYERS.length,
      layers: Object.freeze(layerRows)
    }));
    featureCoverageRows.push(Object.freeze({
      languageTag:tag,
      before:featureCoverage.before,
      after:featureCoverage.after,
      delta:featureCoverage.after-featureCoverage.before,
      trend:featureCoverage.after-featureCoverage.before > TOLERANCE ? "improved" :
        featureCoverage.after-featureCoverage.before < -TOLERANCE ? "degraded" : "unchanged"
    }));
    crossSourceCoverageRows.push(Object.freeze({
      languageTag:tag,
      before:crossSourceCoverage.before,
      after:crossSourceCoverage.after,
      delta:crossSourceCoverage.after-crossSourceCoverage.before,
      trend:crossSourceCoverage.after-crossSourceCoverage.before > TOLERANCE ? "improved" :
        crossSourceCoverage.after-crossSourceCoverage.before < -TOLERANCE ? "degraded" : "unchanged"
    }));
  }

  return Object.freeze({
    schema:"runtime30-specialist-distributional-holdout/1.0.0",
    status:"comparable",
    evaluationKind:RUNTIME30_SPECIALIST_DISTRIBUTIONAL_EVALUATION_KIND,
    promotionScope:"private-self-supervised-distributional-pretraining-only",
    baselineKind,
    scope:"same 30 source-disjoint complete-work holdouts; identical deterministic feature extractor and nine specialist layers; not linguistic correctness",
    languagesCompared:BASE_LANGUAGES.length,
    completeLanguageCoverage:true,
    independentSourceCount:independentSourcesPerLanguage.length,
    trainingSourceOverlapCount:0,
    layerCount:LAYERS.length,
    independentSourcesPerLanguage:Object.freeze(independentSourcesPerLanguage),
    comparisons:Object.freeze({
      independentFeatureCoverage:compareMetric(featureCoverageRows,"independentFeatureCoverage"),
      independentCrossSourceFeatureCoverage:compareMetric(crossSourceCoverageRows,"independentCrossSourceFeatureCoverage")
    }),
    goldValidation:false,
    humanReviewed:false,
    correctnessAccuracy:null,
    correctInterpretationAccuracy:null,
    rawTextStored:false,
    rawTextPrinted:false
  });
}
