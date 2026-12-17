#!/usr/bin/env node
import { appendFile, readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { RUNTIME30_MINIMUM_DISTINCT_TRAINING_SOURCES_PER_LANGUAGE } from "./runtime30-training-source-diversity.mjs";

export const RUNTIME30_SUMMARY_LANGUAGES = Object.freeze([
  "en","zh","es","fr","de","ru","ja","pt","it","ar","ko","nl","hi","bn","ur",
  "tr","pl","sv","fa","id","vi","el","he","uk","ro","cs","th","da","no","ta"
]);

const isRecord = value => typeof value === "object" && value !== null && !Array.isArray(value);
const nonNegativeInteger = value => Number.isSafeInteger(value) && value >= 0;
const ratio = value => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
const fmt = value => Number(value).toLocaleString("en-US");
const percent = value => (value * 100).toFixed(1) + "%";
const engineLabel = value => value ? "entrenamiento ejecutado" : "checkpoint reutilizado (sin delta)";
const modes = value => typeof value === "string" && value.trim() ? value : "no informado";

function requireLanguageCountMap(value, label, requirePositive) {
  if (!isRecord(value)) throw new Error(label + " debe ser un objeto por idioma.");
  const keys = Object.keys(value).sort();
  if (JSON.stringify(keys) !== JSON.stringify([...RUNTIME30_SUMMARY_LANGUAGES].sort())) {
    throw new Error(label + " debe contener exactamente los 30 idiomas base.");
  }
  for (const language of RUNTIME30_SUMMARY_LANGUAGES) {
    if (!nonNegativeInteger(value[language]) || (requirePositive && value[language] < 1)) {
      throw new Error(label + " contiene un valor inválido para " + language + ".");
    }
  }
  return value;
}

/** Render only aggregate counts and diagnostics; never emits source text, paths, IDs or checkpoint bytes. */
export function renderRuntime30TrainingSummary(result) {
  if (!isRecord(result)) throw new TypeError("El resultado de entrenamiento debe ser un objeto JSON.");
  for (const key of ["authorizedSourceCount","worksAcquiredAndValidated","worksTrainedThisCycle",
    "trainingSourceCount","trainingSourceDiversityCount",
    "totalSampledCodePoints","recordsUsedForTraining","neuralTrainingCodePointsUsed",
    "neuralTrainingExamplesAddedThisCycle","neuralTrainingLanguageCount","languagesTrained"]) {
    if (!nonNegativeInteger(result[key])) throw new Error("Falta una métrica entera válida: " + key + ".");
  }
  if (result.languagesTrained !== 30) throw new Error("El bundle no acredita cobertura técnica de los 30 idiomas.");
  const sources = requireLanguageCountMap(result.sourcesPerLanguage, "sourcesPerLanguage", true);
  const trainingSources = requireLanguageCountMap(result.trainingSourcesPerLanguage, "trainingSourcesPerLanguage", false);
  const trainingPoints = requireLanguageCountMap(result.trainingCodePointsByLanguage, "trainingCodePointsByLanguage", true);
  const sourceTotal = Object.values(sources).reduce((sum,value)=>sum+value,0);
  const trainingSourceTotal = Object.values(trainingSources).reduce((sum,value)=>sum+value,0);
  if (sourceTotal !== result.worksAcquiredAndValidated) throw new Error("La suma de fuentes por idioma no coincide con las fuentes adquiridas.");
  if (trainingSourceTotal !== result.trainingSourceDiversityCount) throw new Error("La suma de obras sustanciales por idioma no coincide con trainingSourceDiversityCount.");
  if (trainingSourceTotal > result.trainingSourceCount) throw new Error("Las obras que cuentan para diversidad no pueden superar las fuentes con datos de entrenamiento.");

  if (!Array.isArray(result.neuralTrainingByLanguage) || result.neuralTrainingByLanguage.length !== 30) {
    throw new Error("El desglose neuronal incremental debe contener 30 filas, incluidos los idiomas con delta cero.");
  }
  const neuralByLanguage = new Map();
  for (const row of result.neuralTrainingByLanguage) {
    if (!isRecord(row) || !RUNTIME30_SUMMARY_LANGUAGES.includes(row.languageTag) ||
        neuralByLanguage.has(row.languageTag) ||
        !nonNegativeInteger(row.sourceCount) || !nonNegativeInteger(row.documentCount) ||
        !nonNegativeInteger(row.codePoints) || !nonNegativeInteger(row.letterCodePoints) ||
        !ratio(row.expectedScriptRatio)) {
      throw new Error("El desglose neuronal contiene una fila inválida o duplicada.");
    }
    neuralByLanguage.set(row.languageTag,row);
  }
  if (RUNTIME30_SUMMARY_LANGUAGES.some(language=>!neuralByLanguage.has(language))) {
    throw new Error("El desglose neuronal omite uno o más idiomas.");
  }
  const neuralPointTotal = [...neuralByLanguage.values()].reduce((sum,row)=>sum+row.codePoints,0);
  const neuralLanguagesWithData = [...neuralByLanguage.values()].filter(row=>row.codePoints>0).map(row=>row.languageTag).sort();
  if (neuralPointTotal !== result.neuralTrainingCodePointsUsed) throw new Error("La suma de puntos neuronales por idioma no coincide con el total usado.");
  if (neuralLanguagesWithData.length !== result.neuralTrainingLanguageCount) throw new Error("El contador de idiomas con delta neuronal no coincide con las filas.");
  if (!Array.isArray(result.neuralTrainingLanguagesWithNewData) ||
      JSON.stringify([...result.neuralTrainingLanguagesWithNewData].sort()) !== JSON.stringify(neuralLanguagesWithData)) {
    throw new Error("La lista de idiomas con delta neuronal no coincide con las métricas.");
  }

  const engines = result.engineTrainingExecuted;
  if (!isRecord(engines) || ["statistical","neural","specialist"].some(key=>typeof engines[key] !== "boolean")) {
    throw new Error("No se recibió el estado de los tres motores.");
  }
  const checkpoint = result.checkpointPersistence;
  const durableCheckpoint = isRecord(checkpoint) && checkpoint.encrypted === true &&
    checkpoint.persisted === true && checkpoint.roundTripVerified === true &&
    checkpoint.plaintextCheckpointPersisted === false && checkpoint.publicArtifactsCreated === false;
  const ephemeralCheckpoint = isRecord(checkpoint) &&
    checkpoint.mode === "ephemeral-encrypted" && checkpoint.encrypted === true &&
    checkpoint.encryption === "AES-256-GCM" && checkpoint.keyLifetime === "single-run-only" &&
    checkpoint.persisted === false && checkpoint.remoteStoreRequired === false &&
    checkpoint.plaintextCheckpointPersisted === false && checkpoint.publicArtifactsCreated === false &&
    checkpoint.stagingDeletedBeforeExit === true;
  if (!durableCheckpoint && !ephemeralCheckpoint) {
    throw new Error("El checkpoint debe estar cifrado y ser privado: persistencia durable verificada o descarte efímero íntegro.");
  }
  if (result.independentGoldValidation !== false) {
    throw new Error("El reporte no puede declarar una validación Gold independiente que no esté demostrada.");
  }

  const qualityDiagnostics = isRecord(result.sourceRegistryQualityDiagnostics)
    ? result.sourceRegistryQualityDiagnostics : null;
  const qualitySummaryLines = qualityDiagnostics &&
      ["sourceCount","wordCountMetadataSourceCount","missingWordCountMetadataSourceCount","below500WordCount","below1500WordCount"].every(key=>nonNegativeInteger(qualityDiagnostics[key])) &&
      isRecord(qualityDiagnostics.qualityMarkerCounts) && qualityDiagnostics.thresholdsAreDiagnosticOnly === true &&
      qualityDiagnostics.changesAuthorization === false
    ? [
        "### Calidad editorial y trazabilidad del corpus",
        "",
        "- Obras MCM autorizadas: "+fmt(qualityDiagnostics.sourceCount)+"; con recuento de palabras: "+fmt(qualityDiagnostics.wordCountMetadataSourceCount)+"; sin recuento: "+fmt(qualityDiagnostics.missingWordCountMetadataSourceCount)+".",
        "- Obras por debajo de 500 palabras: "+fmt(qualityDiagnostics.below500WordCount)+"; por debajo de 1.500: "+fmt(qualityDiagnostics.below1500WordCount)+".",
        "- Marcadores editoriales: "+Object.entries(qualityDiagnostics.qualityMarkerCounts).sort(([a],[b])=>a.localeCompare(b)).map(([key,value])=>key+"="+fmt(value)).join(", ")+".",
        "- Diagnóstico descriptivo: estos recuentos no revocan licencias ni implican revisión humana o calidad Gold.",
        ""
      ]
    : [];

  const languageRows = RUNTIME30_SUMMARY_LANGUAGES.map(language=>{
    const neural = neuralByLanguage.get(language);
    return "| " + language +
      " | " + fmt(sources[language]) +
      " | " + fmt(trainingSources[language]) +
      " | " + fmt(trainingPoints[language]) +
      " | " + fmt(neural.codePoints) +
      " | " + fmt(neural.documentCount) +
      " | " + (neural.codePoints>0 ? percent(neural.expectedScriptRatio) : "—") + " |";
  }).join("\n");

  const engineRows = [
    ["Estadístico",engines.statistical,result.statisticalTrainingMode,result.statisticalNewSourceCount ?? 0,result.statisticalRecordsAddedThisCycle ?? 0],
    ["Neuronal",engines.neural,result.neuralTrainingMode,result.neuralNewSourceCount ?? 0,result.neuralTrainingExamplesAddedThisCycle],
    ["Especialista",engines.specialist,result.specialistTrainingMode,result.specialistTrainingDocumentsUsedThisCycle ?? 0,result.specialistDocumentsTrained ?? 0]
  ].map(([name,executed,mode,sourcesAdded,unitsAdded])=>
    "| "+name+" | "+engineLabel(executed)+" | "+modes(mode)+" | "+fmt(sourcesAdded)+" | "+fmt(unitsAdded)+" |"
  ).join("\n");

  const statisticalHoldout = ratio(result.statisticalIndependentHoldoutTop1Accuracy)
    ? percent(result.statisticalIndependentHoldoutTop1Accuracy) + " top-1; " +
      (ratio(result.statisticalIndependentHoldoutTop3Recall) ? percent(result.statisticalIndependentHoldoutTop3Recall) : "no disponible") + " top-3"
    : "No disponible";
  const neuralHoldout = typeof result.neuralIndependentHoldoutMeanNegativeLogLikelihood === "number" &&
    Number.isFinite(result.neuralIndependentHoldoutMeanNegativeLogLikelihood)
    ? result.neuralIndependentHoldoutMeanNegativeLogLikelihood.toFixed(4) : "No disponible";
  const prePost = isRecord(result.prePostHoldoutEvaluation) ? result.prePostHoldoutEvaluation : null;
  const statDelta = prePost?.statistical?.comparisons?.correctTop1;
  const neuralDelta = prePost?.neural?.comparisons?.meanNegativeLogLikelihood;
  const statPrePostText = prePost?.statistical?.status === "comparable" && isRecord(statDelta) &&
      typeof statDelta.meanBefore === "number" && typeof statDelta.meanAfter === "number"
    ? percent(statDelta.meanBefore) + " → " + percent(statDelta.meanAfter) +
      " (macro Top-1; " + fmt(prePost.statistical.languagesCompared ?? statDelta.languagesCompared) + "/30 idiomas comparados; " +
      (prePost.statistical.completeLanguageCoverage === true ? "cobertura completa; " : "cobertura parcial; ") +
      fmt(statDelta.improvedLanguages) + " mejoran, " + fmt(statDelta.degradedLanguages) + " empeoran)"
    : "No comparable: " + String(prePost?.statistical?.baselineUnavailableReason ?? "línea base ausente");
  const neuralPrePostText = prePost?.neural?.status === "comparable" && isRecord(neuralDelta) &&
      typeof neuralDelta.meanBefore === "number" && typeof neuralDelta.meanAfter === "number"
    ? neuralDelta.meanBefore.toFixed(4) + " → " + neuralDelta.meanAfter.toFixed(4) +
      " (macro NLL; menor es mejor; " + fmt(prePost.neural.languagesCompared ?? neuralDelta.languagesCompared) + "/30 idiomas comparados; " +
      (prePost.neural.completeLanguageCoverage === true ? "cobertura completa; " : "cobertura parcial; ") +
      fmt(neuralDelta.improvedLanguages) + " mejoran, " + fmt(neuralDelta.degradedLanguages) + " empeoran)"
    : "No comparable: " + String(prePost?.neural?.baselineUnavailableReason ?? "línea base ausente");
  const specialistEvaluation = prePost?.specialist;
  const specialistFeatureMetric = specialistEvaluation?.comparisons?.independentFeatureCoverage;
  const specialistCrossSourceMetric = specialistEvaluation?.comparisons?.independentCrossSourceFeatureCoverage;
  const specialistPrePostText = specialistEvaluation?.status === "comparable" &&
      specialistEvaluation?.evaluationKind === "independent-source-distributional-generalization" &&
      isRecord(specialistFeatureMetric) && isRecord(specialistCrossSourceMetric)
    ? "cobertura de rasgos independientes " +
      (ratio(specialistFeatureMetric.meanBefore) && ratio(specialistFeatureMetric.meanAfter)
        ? percent(specialistFeatureMetric.meanBefore) + " → " + percent(specialistFeatureMetric.meanAfter) : "no disponible") +
      "; cobertura de rasgos entre fuentes " +
      (ratio(specialistCrossSourceMetric.meanBefore) && ratio(specialistCrossSourceMetric.meanAfter)
        ? percent(specialistCrossSourceMetric.meanBefore) + " → " + percent(specialistCrossSourceMetric.meanAfter) : "no disponible") +
      " (" + fmt(specialistEvaluation.languagesCompared ?? 0) + "/30 idiomas; preentrenamiento distribucional, no comprensión ni Gold)"
    : String(specialistEvaluation?.status ?? "sin evaluación pre/post") + "; checkpoint sin mejora especialista comparable aceptada";

  const metricRows = value => new Map((Array.isArray(value?.perLanguage) ? value.perLanguage : [])
    .filter(row => isRecord(row) && typeof (row.languageTag ?? row.languageBase) === "string")
    .map(row => [row.languageTag ?? row.languageBase, row]));
  const statTop1ByLanguage = metricRows(prePost?.statistical?.comparisons?.correctTop1);
  const statTop3ByLanguage = metricRows(prePost?.statistical?.comparisons?.correctTop3);
  const statExpectedScoreByLanguage = metricRows(prePost?.statistical?.comparisons?.expectedLanguageScore);
  const statExpectedGapByLanguage = metricRows(prePost?.statistical?.comparisons?.expectedLanguageScoreGap);
  const neuralNllByLanguage = metricRows(prePost?.neural?.comparisons?.meanNegativeLogLikelihood);
  const neuralTop1ByLanguage = metricRows(prePost?.neural?.comparisons?.nextCodePointTop1Accuracy);
  const specialistFeatureByLanguage = metricRows(prePost?.specialist?.comparisons?.independentFeatureCoverage);
  const specialistCrossSourceByLanguage = metricRows(prePost?.specialist?.comparisons?.independentCrossSourceFeatureCoverage);
  const statisticalParameters = metricRows(result.statisticalParameterDelta);
  const neuralParameters = metricRows(result.neuralParameterDelta);
  const specialistParameters = metricRows(result.specialistParameterDelta);
  // Never trust the aggregate acceptance counter as the source of truth.
  // Reconcile each accepted language against an actual numeric parameter delta
  // and paired independent pre/post metrics; specialist distributional feature
  // changes are deliberately excluded until an independent correctness oracle exists.
  const acceptedLanguages = new Set();
  const neuralEvaluationComparable = prePost?.neural?.status === "comparable" &&
    prePost.neural.completeLanguageCoverage === true &&
    prePost.neural.languagesCompared === 30 &&
    prePost.neural.scope === "same independent works and exact shared output-vocabulary intersection; next-codepoint prediction only" &&
    neuralNllByLanguage.size === 30 && neuralTop1ByLanguage.size === 30;
  const statisticalEvaluationComparable = prePost?.statistical?.status === "comparable" &&
    prePost.statistical.completeLanguageCoverage === true &&
    prePost.statistical.languagesCompared === 30 &&
    prePost.statistical.scope === "same current complete-work holdout; orthographic ranking of 30 language profiles only" &&
    statTop1ByLanguage.size === 30 && statTop3ByLanguage.size === 30 &&
    statExpectedScoreByLanguage.size === 30 && statExpectedGapByLanguage.size === 30;
  for (const language of RUNTIME30_SUMMARY_LANGUAGES) {
    const neuralParameterRow = neuralParameters.get(language);
    const neuralNllRow = neuralNllByLanguage.get(language);
    const neuralTop1Row = neuralTop1ByLanguage.get(language);
    const hasIndependentTrainingDiversity =
      nonNegativeInteger(trainingSources[language]) &&
      trainingSources[language] >= RUNTIME30_MINIMUM_DISTINCT_TRAINING_SOURCES_PER_LANGUAGE;
    const neuralChanged = neuralEvaluationComparable && hasIndependentTrainingDiversity &&
      nonNegativeInteger(neuralParameterRow?.changedParameterCount) &&
      neuralParameterRow.changedParameterCount > 0;
    const neuralComparable = neuralNllRow && neuralTop1Row &&
      Number.isFinite(neuralNllRow.delta) && Number.isFinite(neuralTop1Row.delta);
    const neuralAccepted = neuralChanged && neuralComparable &&
      neuralNllRow.delta <= 0 && neuralTop1Row.delta >= 0 &&
      (neuralNllRow.delta < 0 || neuralTop1Row.delta > 0);

    const statisticalParameterRow = statisticalParameters.get(language);
    const statisticalTop1Row = statTop1ByLanguage.get(language);
    const statisticalTop3Row = statTop3ByLanguage.get(language);
    const statisticalExpectedScoreRow = statExpectedScoreByLanguage.get(language);
    const statisticalExpectedGapRow = statExpectedGapByLanguage.get(language);
    const statisticalChanged = statisticalEvaluationComparable && hasIndependentTrainingDiversity &&
      nonNegativeInteger(statisticalParameterRow?.changedParameterCount) &&
      statisticalParameterRow.changedParameterCount > 0;
    const statisticalComparable = statisticalTop1Row && statisticalTop3Row &&
      statisticalExpectedScoreRow && statisticalExpectedGapRow &&
      [statisticalTop1Row,statisticalTop3Row,statisticalExpectedScoreRow,statisticalExpectedGapRow]
        .every(row=>Number.isFinite(row.delta));
    const statisticalTolerance = 1e-12;
    const statisticalNoRegression = statisticalComparable &&
      statisticalTop1Row.delta >= 0 && statisticalTop3Row.delta >= 0 &&
      statisticalExpectedScoreRow.delta >= -statisticalTolerance &&
      statisticalExpectedGapRow.delta >= -statisticalTolerance;
    const statisticalAccepted = statisticalChanged && statisticalNoRegression &&
      (statisticalExpectedScoreRow.delta > statisticalTolerance ||
       statisticalExpectedGapRow.delta > statisticalTolerance);

    if (neuralAccepted || statisticalAccepted) acceptedLanguages.add(language);
  }
  const declaredAccepted = Array.isArray(result.learningAcceptanceSummary?.acceptedLanguageTags)
    ? [...new Set(result.learningAcceptanceSummary.acceptedLanguageTags)].sort()
    : [];
  if (declaredAccepted.length > 0 &&
      result.learningAcceptanceSummary?.evaluationScope !== "independent-complete-source-pre-post-holdout") {
    throw new Error("El progreso aceptado requiere evaluación pre/post independiente sobre obras completas reservadas.");
  }
  const evidenceAccepted = [...acceptedLanguages].sort();
  if (JSON.stringify(declaredAccepted) !== JSON.stringify(evidenceAccepted)) {
    throw new Error("El resumen de aceptación no coincide con los deltas numéricos y las métricas independientes por idioma.");
  }
  const ratioCell = row => row && ratio(row.before) && ratio(row.after) && Number.isFinite(row.delta)
    ? percent(row.before) + " → " + percent(row.after) + " (" +
      (row.delta > 0 ? "+" : "") + (row.delta * 100).toFixed(1) + " pp)"
    : "—";
  const nllCell = row => row && Number.isFinite(row.before) && Number.isFinite(row.after) &&
      Number.isFinite(row.delta)
    ? row.before.toFixed(3) + " → " + row.after.toFixed(3) + " (" +
      (row.delta > 0 ? "+" : "") + row.delta.toFixed(3) + ")"
    : "—";
  const scoreCell = row => row && Number.isFinite(row.before) && Number.isFinite(row.after) &&
      Number.isFinite(row.delta)
    ? row.before.toFixed(3) + " → " + row.after.toFixed(3) + " (" +
      (row.delta > 0 ? "+" : "") + row.delta.toFixed(3) + ")"
    : "—";
  const parameterCell = row => row && nonNegativeInteger(row.changedParameterCount)
    ? fmt(row.changedParameterCount) : "—";
  const perLanguageQualityRows = RUNTIME30_SUMMARY_LANGUAGES.map(language => {
    const accepted = acceptedLanguages.has(language) ? "ganancia independiente" : "sin aceptación";
    return "| " + language +
      " | " + ratioCell(statTop1ByLanguage.get(language)) +
      " | " + ratioCell(statTop3ByLanguage.get(language)) +
      " | " + scoreCell(statExpectedScoreByLanguage.get(language)) +
      " | " + scoreCell(statExpectedGapByLanguage.get(language)) +
      " | " + nllCell(neuralNllByLanguage.get(language)) +
      " | " + ratioCell(neuralTop1ByLanguage.get(language)) +
      " | " + parameterCell(statisticalParameters.get(language)) +
      " | " + parameterCell(neuralParameters.get(language)) +
      " | " + parameterCell(specialistParameters.get(language)) +
      " | " + ratioCell(specialistFeatureByLanguage.get(language)) +
      " | " + ratioCell(specialistCrossSourceByLanguage.get(language)) +
      " | " + accepted + " |";
  }).join("\n");
  const acceptedCount = acceptedLanguages.size;
  const acceptedCoverage = acceptedCount / 30;
  const verifiableProgress = durableCheckpoint
    ? percent(acceptedCoverage)
    : ephemeralCheckpoint
      ? percent(acceptedCoverage) + " (ganancia temporal; checkpoint descartado)"
      : "0.0% (ciclo no aceptado)";
  const neuralBaselineKind = modes(result.neuralBaselineEvaluationKind);
  

  return [
    "## RUNTIME-30 — resultado agregado del ciclo de entrenamiento",
    "",
    "**Estado:** " + String(result.status ?? "no informado"),
    "",
    "| Indicador | Resultado |",
    "|---|---:|",
    "| Idiomas del bundle | "+fmt(result.languagesTrained)+"/30 |",
    "| Progreso verificable por idiomas con ganancia independiente | "+verifiableProgress+" ("+fmt(acceptedCount)+"/30) |",
    "| Durabilidad del aprendizaje | "+(durableCheckpoint ? "checkpoint privado persistido y verificado" : "no persistido; el modelo se elimina al finalizar")+" |",
    "| Idiomas con mejora independiente y delta real | "+fmt(acceptedCount)+"/30 |",
    "| Baseline neuronal usado | "+neuralBaselineKind+" |",
    "| Fuentes autorizadas | "+fmt(result.authorizedSourceCount)+" |",
    "| Fuentes adquiridas y validadas | "+fmt(result.worksAcquiredAndValidated)+" |",
    "| Fuentes con cualquier aporte a entrenamiento | "+fmt(result.trainingSourceCount)+" |",
    "| Obras que cuentan para diversidad (≥1.000 puntos de código) | "+fmt(result.trainingSourceDiversityCount)+" |",
    "| Holdouts compatibles con baseline previo | "+fmt(result.independentHoldoutBaselineCompatibleLanguages ?? 0)+"/30 |",
    "| Holdouts que ya estaban en el baseline | "+fmt(result.independentHoldoutHoldoutAlreadyInBaselineLanguages ?? 0)+"/30 |",
    "| Obras con entrenamiento nuevo este ciclo | "+fmt(result.worksTrainedThisCycle)+" |",
    "| Puntos Unicode adquiridos/muestreados | "+fmt(result.totalSampledCodePoints)+" |",
    "| Registros estadísticos acumulados | "+fmt(result.recordsUsedForTraining)+" |",
    "| Puntos usados por el modelo neuronal en este ciclo | "+fmt(result.neuralTrainingCodePointsUsed)+" |",
    "| Ejemplos neuronales nuevos | "+fmt(result.neuralTrainingExamplesAddedThisCycle)+" |",
    "| Reconstrucción neuronal de todos los parámetros | "+(result.neuralFullCorpusRebuild===true?"sí":"no")+" |",
    "| Checkpoint neuronal anterior reutilizado para entrenar | "+(result.neuralTrainingCheckpointResumed===true?"sí":"no")+" |",
    "| Checkpoint neuronal anterior reservado para evaluación | "+(result.neuralBaselinePreservedForEvaluation===true?"sí":"no")+" |",
    "| Dimensión del modelo neuronal base | "+(nonNegativeInteger(result.neuralEmbeddingSize)?fmt(result.neuralEmbeddingSize):"no informada")+" |",
    "| Dimensión del modelo neuronal regional | "+(nonNegativeInteger(result.variantNeuralEmbeddingSize)&&result.variantNeuralEmbeddingSize>0?fmt(result.variantNeuralEmbeddingSize):"sin modelo regional")+" |",
    "| Alcance de actualización neuronal | "+String(result.neuralIncrementalUpdateScope??"no informado")+" |",
    "| Objetivo neuronal por época | "+(Array.isArray(result.neuralTrainingObjectiveByEpoch)?[...new Set(result.neuralTrainingObjectiveByEpoch)].join(", "):"no informado")+" |",
    "| Clases de salida calculadas por ejemplo | "+fmt(result.neuralOutputCandidatesPerExample)+" |",
    "| Reducción frente a softmax completa | "+(typeof result.neuralOutputCandidateReductionFactor==="number"?result.neuralOutputCandidateReductionFactor.toFixed(2)+"×":"no informada")+" |",
    "| Negativos por objetivo | "+fmt(result.neuralNegativeSamplesPerExample)+" |",
    "| Idiomas con delta neuronal | "+fmt(result.neuralTrainingLanguageCount)+"/30 |",
    "| Observaciones subléxicas en checkpoint especialista | "+fmt(result.specialistSubwordTrainingSummary?.totalObservations ?? 0)+" |",
    "| Rasgos subléxicos únicos guardados | "+fmt(result.specialistSubwordTrainingSummary?.totalStoredUniqueFeatures ?? 0)+" |",
    "| Rasgos subléxicos retenidos en checkpoint | "+fmt(result.specialistSubwordTrainingSummary?.totalRetainedCheckpointFeatures ?? 0)+" |",
    "| Idiomas con señales subléxicas | "+fmt(result.specialistSubwordTrainingSummary?.languagesWithSubwordData ?? 0)+"/30 |",
    "",
    "### Ejecución por motor",
    "",
    "| Motor | Ejecución | Modo | Fuentes/documentos nuevos | Unidades nuevas |",
    "|---|---|---|---:|---:|",
    engineRows,
    "",
    ...qualitySummaryLines,
    "### Desglose de datos por idioma",
    "",
    "Los puntos de entrenamiento representan los datos asignados a la partición de entrenamiento en esta adquisición. Los puntos neuronales representan solo el delta usado por la red en este ciclo; cero significa que ese idioma no recibió datos neuronales nuevos, no que se haya entrenado de nuevo.",
    "",
    "| Idioma | Fuentes adquiridas | Obras sustanciales de entrenamiento (≥1.000 puntos) | Puntos de entrenamiento disponibles | Puntos neuronales nuevos | Documentos neuronales nuevos | Cobertura de escritura observada |",
    "|---|---:|---:|---:|---:|---:|---:|",
    languageRows,
    "",
    "### Evaluaciones y límites",
    "",
    "- Holdout estadístico de obra completa: "+statisticalHoldout+" ("+fmt(result.statisticalIndependentHoldoutLanguagesEvaluated ?? 0)+"/30 idiomas).",
    "- Holdout neuronal de obra completa: NLL de siguiente carácter "+neuralHoldout+" ("+fmt(result.neuralIndependentHoldoutLanguagesEvaluated ?? 0)+"/30 idiomas). No es una métrica de comprensión semántica.",
    "- Comparación estadística antes/después sobre las mismas obras reservadas: "+statPrePostText+".",
    "- Comparación neuronal antes/después sobre la misma submuestra reservada: "+neuralPrePostText+".",
    "- Motor especialista: "+specialistPrePostText+". No se equipara preentrenamiento distribucional con comprensión.",
    "",
    "### Evidencia por idioma — antes/después y deltas de parámetros",
    "",
    "Top-1/Top-3 estadísticos y Top-1 neuronal se muestran como porcentajes. La log-verosimilitud y su brecha corresponden al perfil de la lengua esperada frente a la alternativa más fuerte en obras completas retenidas; no son probabilidades calibradas. NLL neuronal mide predicción del siguiente punto de código. Nada de esto certifica comprensión semántica.",
    "",
    "| Idioma | Estadístico Top-1 | Estadístico Top-3 | Log-verosimilitud del perfil esperado | Brecha del perfil esperado vs. mejor alternativa | Neuronal NLL | Neuronal Top-1 | Parámetros estadísticos cambiados | Parámetros neuronales cambiados | Parámetros especialistas cambiados | Cobertura especialista independiente | Cobertura especialista entre fuentes | Estado de ganancia |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|---|---|",
    perLanguageQualityRows,
    "- Validación Gold independiente: **no acreditada**.",
    "- Comprensión humana independiente: **no acreditada por este ciclo**.",
    "",
    "### Privacidad del checkpoint",
    "",
    ...(ephemeralCheckpoint ? [
      "- Modo: entrenamiento efímero; checkpoint no reutilizable.",
      "- Cifrado: AES-256-GCM con clave aleatoria de un solo uso; clave y directorio temporal eliminados al finalizar.",
      "- Persistencia durable: no; el modelo entrenado no estará disponible en la siguiente ejecución."
    ] : [
      "- Cifrado: "+String(checkpoint.encryption ?? "cifrado")+"; persistencia privada verificada: sí.",
      "- Persistencia durable: sí; checkpoint privado disponible para reanudar el siguiente ciclo."
    ]),
    "- Checkpoint en texto plano: no.",
    "- Artefactos públicos: no.",
    "",
    "El resumen excluye texto fuente, fragmentos, rutas locales, identificadores de obras y contenido de checkpoints."
  ].join("\n") + "\n";
}

function parseArgs(argv) {
  const values = new Map();
  for (const arg of argv) {
    const match = /^--(input|summary)=(.*)$/u.exec(arg);
    if (!match || !match[2] || values.has(match[1])) throw new Error("Argumento inválido: " + arg);
    values.set(match[1],match[2]);
  }
  if (!values.has("input") || !values.has("summary")) {
    throw new Error("Uso: node scripts/write-runtime30-training-summary.mjs --input=RESULT.json --summary=GITHUB_STEP_SUMMARY");
  }
  return values;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const input = path.resolve(args.get("input"));
  const summary = path.resolve(args.get("summary"));
  const result = JSON.parse(await readFile(input,"utf8"));
  const markdown = renderRuntime30TrainingSummary(result);
  await appendFile(summary,markdown,{encoding:"utf8",mode:0o600});
  process.stdout.write(JSON.stringify({
    summaryWritten:true,
    languageRows:30,
    neuralLanguagesWithNewData:result.neuralTrainingLanguageCount,
    trainingExecuted:result.trainingExecuted === true,
    independentGoldValidation:false
  })+"\n");
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch(error=>{
    process.stderr.write(String(error?.message ?? error)+"\n");
    process.exitCode=1;
  });
}
