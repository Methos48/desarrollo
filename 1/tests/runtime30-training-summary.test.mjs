import test from "node:test";
import assert from "node:assert/strict";
import {
  renderRuntime30TrainingSummary,
  RUNTIME30_SUMMARY_LANGUAGES
} from "../scripts/write-runtime30-training-summary.mjs";

const base = () => {
  const sourcesPerLanguage = Object.fromEntries(RUNTIME30_SUMMARY_LANGUAGES.map(language=>[language,2]));
  const trainingSourcesPerLanguage = Object.fromEntries(RUNTIME30_SUMMARY_LANGUAGES.map(language=>[language,1]));
  const trainingCodePointsByLanguage = Object.fromEntries(RUNTIME30_SUMMARY_LANGUAGES.map(language=>[language,1000]));
  const neuralTrainingByLanguage = RUNTIME30_SUMMARY_LANGUAGES.map((language,index)=>({
    languageTag:language,
    sourceCount:index===0?1:0,
    documentCount:index===0?4:0,
    codePoints:index===0?120:0,
    letterCodePoints:index===0?100:0,
    expectedScripts:["Latin"],
    expectedScriptCodePoints:index===0?100:0,
    expectedScriptRatio:index===0?1:0,
    observedScripts:index===0?{Latin:100}:{}
  }));
  return {
    status:"trained-and-runtime-verified",
    languagesTrained:30,
    authorizedSourceCount:60,
    worksAcquiredAndValidated:60,
    trainingSourceCount:30,
    worksTrainedThisCycle:1,
    totalSampledCodePoints:60000,
    recordsUsedForTraining:300,
    sourcesPerLanguage,
    trainingSourcesPerLanguage,
    trainingCodePointsByLanguage,
    neuralTrainingCodePointsUsed:120,
    neuralTrainingExamplesAddedThisCycle:800,
    neuralTrainingLanguageCount:1,
    neuralTrainingLanguagesWithNewData:["en"],
    neuralTrainingByLanguage,
    engineTrainingExecuted:{statistical:true,neural:true,specialist:false},
    statisticalTrainingMode:"incremental-delta-merged",
    statisticalNewSourceCount:1,
    statisticalRecordsAddedThisCycle:20,
    neuralTrainingMode:"incremental-checkpoint-resume",
    neuralEmbeddingSize:16,
    variantNeuralEmbeddingSize:8,
    neuralIncrementalUpdateScope:"language-adapters-only",
    neuralFullCorpusRebuild:false,
    neuralTrainingCheckpointResumed:true,
    neuralBaselinePreservedForEvaluation:false,
    neuralNewSourceCount:1,
    specialistTrainingMode:"reused-unchanged-checkpoint",
    specialistTrainingDocumentsUsedThisCycle:0,
    specialistDocumentsTrained:1000,
    statisticalIndependentHoldoutTop1Accuracy:0.7,
    statisticalIndependentHoldoutTop3Recall:0.9,
    statisticalIndependentHoldoutLanguagesEvaluated:30,
    neuralIndependentHoldoutMeanNegativeLogLikelihood:1.2345,
    neuralIndependentHoldoutLanguagesEvaluated:30,
    independentGoldValidation:false,
    checkpointPersistence:{
      encrypted:true,
      encryption:"AES-256-GCM",
      persisted:true,
      roundTripVerified:true,
      plaintextCheckpointPersisted:false,
      publicArtifactsCreated:false
    }
  };
};

test("renders 30 language rows and distinguishes available training data from neural delta",()=>{
  const result=base();
  const markdown=renderRuntime30TrainingSummary(result);
  assert.equal((markdown.match(/^\| (?:en|zh|es|fr|de|ru|ja|pt|it|ar|ko|nl|hi|bn|ur|tr|pl|sv|fa|id|vi|el|he|uk|ro|cs|th|da|no|ta) \|/gmu)||[]).length,30);
  assert.match(markdown,/Puntos neuronales nuevos/);
  assert.match(markdown,/Reconstrucción neuronal de todos los parámetros \| no/u);
  assert.match(markdown,/Checkpoint neuronal anterior reutilizado para entrenar \| sí/u);
  assert.match(markdown,/Alcance de actualización neuronal \| language-adapters-only/u);
  assert.match(markdown,/\| en \| 2 \| 1 \| 1,000 \| 120 \| 4 \| 100\.0% \|/u);
  assert.match(markdown,/\| zh \| 2 \| 1 \| 1,000 \| 0 \| 0 \| — \|/u);
  assert.match(markdown,/Validación Gold independiente: \*\*no acreditada\*\*/u);
  assert.match(markdown,/NLL de siguiente carácter/u);
  assert.ok(markdown.includes("| Dimensión del modelo neuronal base | 16 |"));
  assert.ok(markdown.includes("| Dimensión del modelo neuronal regional | 8 |"));
});

test("rejects an omitted language instead of hiding a zero-coverage language",()=>{
  const result=base();
  result.neuralTrainingByLanguage.pop();
  assert.throws(()=>renderRuntime30TrainingSummary(result),/30 filas/u);
});

test("rejects inconsistent neural point totals and language-delta counts",()=>{
  const result=base();
  result.neuralTrainingCodePointsUsed=121;
  assert.throws(()=>renderRuntime30TrainingSummary(result),/no coincide/u);
  const second=base();
  second.neuralTrainingLanguageCount=2;
  assert.throws(()=>renderRuntime30TrainingSummary(second),/no coincide/u);
});

test("refuses unencrypted, unverified or plaintext checkpoints",()=>{
  const result=base();
  result.checkpointPersistence.encrypted=false;
  assert.throws(()=>renderRuntime30TrainingSummary(result),/cifrado/u);
  const second=base();
  second.checkpointPersistence.plaintextCheckpointPersisted=true;
  assert.throws(()=>renderRuntime30TrainingSummary(second),/cifrado/u);
});

test("never renders source text or arbitrary source identifiers",()=>{
  const result=base();
  result.secretText="PRIVATE MANUSCRIPT SHOULD NEVER APPEAR";
  result.sources=[{sourceId:"private-source-id",text:"PRIVATE SOURCE CONTENT"}];
  const markdown=renderRuntime30TrainingSummary(result);
  assert.doesNotMatch(markdown,/PRIVATE MANUSCRIPT|PRIVATE SOURCE CONTENT|private-source-id/u);
});
