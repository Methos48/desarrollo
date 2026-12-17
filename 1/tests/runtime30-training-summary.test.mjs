import test from "node:test";
import assert from "node:assert/strict";
import {
  renderRuntime30TrainingSummary,
  RUNTIME30_SUMMARY_LANGUAGES
} from "../scripts/write-runtime30-training-summary.mjs";

const base = () => {
  const sourcesPerLanguage = Object.fromEntries(RUNTIME30_SUMMARY_LANGUAGES.map(language=>[language,2]));
  const trainingSourcesPerLanguage = Object.fromEntries(RUNTIME30_SUMMARY_LANGUAGES.map(language=>[language,2]));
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
    trainingSourceCount:60,
    trainingSourceDiversityCount:60,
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


test("renders diagnostic corpus quality without treating editorial warnings as authorization failures",()=>{
  const result=base();
  result.sourceRegistryQualityDiagnostics={
    sourceCount:106,wordCountMetadataSourceCount:75,missingWordCountMetadataSourceCount:31,
    below500WordCount:11,below1500WordCount:15,
    qualityMarkerCounts:{
      unspecified:62,
      "manifest-length-candidate":11,
      "machine-ocr-two-engine-97-percent-unproofread":1,
      "mixed-hanja-hangul-source-review-required":1
    },
    thresholdsAreDiagnosticOnly:true,changesAuthorization:false
  };
  const markdown=renderRuntime30TrainingSummary(result);
  assert.match(markdown,/Calidad editorial y trazabilidad del corpus/u);
  assert.match(markdown,/Obras MCM autorizadas: 106; con recuento de palabras: 75; sin recuento: 31/u);
  assert.match(markdown,/Obras por debajo de 500 palabras: 11; por debajo de 1\.500: 15/u);
  assert.match(markdown,/machine-ocr-two-engine-97-percent-unproofread=1/u);
  assert.match(markdown,/ni implican revisión humana o calidad Gold/u);
});

test("renders 30 language rows and distinguishes available training data from neural delta",()=>{
  const result=base();
  const markdown=renderRuntime30TrainingSummary(result);
  assert.equal((markdown.match(/^\| (?:en|zh|es|fr|de|ru|ja|pt|it|ar|ko|nl|hi|bn|ur|tr|pl|sv|fa|id|vi|el|he|uk|ro|cs|th|da|no|ta) \| 2 \| 2 \| 1,000 \|/gmu)||[]).length,30);
  assert.match(markdown,/Puntos neuronales nuevos/);
  assert.match(markdown,/Reconstrucción neuronal de todos los parámetros \| no/u);
  assert.match(markdown,/Checkpoint neuronal anterior reutilizado para entrenar \| sí/u);
  assert.match(markdown,/Alcance de actualización neuronal \| language-adapters-only/u);
  assert.match(markdown,/\| en \| 2 \| 2 \| 1,000 \| 120 \| 4 \| 100\.0% \|/u);
  assert.match(markdown,/\| zh \| 2 \| 2 \| 1,000 \| 0 \| 0 \| — \|/u);
  assert.match(markdown,/Validación Gold independiente: \*\*no acreditada\*\*/u);
  assert.match(markdown,/NLL de siguiente carácter/u);
  assert.ok(markdown.includes("| Dimensión del modelo neuronal base | 16 |"));
  assert.ok(markdown.includes("| Dimensión del modelo neuronal regional | 8 |"));
});

test("renders the independent before-after metrics and parameter deltas for all 30 languages",()=>{
  const result=base();
  const statTop1=RUNTIME30_SUMMARY_LANGUAGES.map(language=>({languageTag:language,before:0.4,after:0.45,delta:0.05,trend:"improved"}));
  const statTop3=RUNTIME30_SUMMARY_LANGUAGES.map(language=>({languageTag:language,before:0.6,after:0.7,delta:0.1,trend:"improved"}));
  const statExpectedScore=RUNTIME30_SUMMARY_LANGUAGES.map(language=>({languageTag:language,before:-4,after:-3.9,delta:0.1,trend:"improved"}));
  const statExpectedGap=RUNTIME30_SUMMARY_LANGUAGES.map(language=>({languageTag:language,before:-0.5,after:-0.4,delta:0.1,trend:"improved"}));
  const neuralNll=RUNTIME30_SUMMARY_LANGUAGES.map(language=>({languageTag:language,before:2,after:1.8,delta:-0.2,trend:"improved"}));
  const neuralTop1=RUNTIME30_SUMMARY_LANGUAGES.map(language=>({languageTag:language,before:0.2,after:0.25,delta:0.05,trend:"improved"}));
  const parameterRows=RUNTIME30_SUMMARY_LANGUAGES.map((language,index)=>({
    languageTag:language,changedParameterCount:index+1
  }));
  const comparisons=(perLanguage,meanBefore,meanAfter)=>({
    languagesCompared:30,meanBefore,meanAfter,meanDelta:meanAfter-meanBefore,
    improvedLanguages:30,degradedLanguages:0,unchangedLanguages:0,perLanguage
  });
  result.prePostHoldoutEvaluation={
    statistical:{
      status:"comparable",completeLanguageCoverage:true,languagesCompared:30,
      scope:"same current complete-work holdout; orthographic ranking of 30 language profiles only",
      comparisons:{
        correctTop1:comparisons(statTop1,0.4,0.45),
        correctTop3:comparisons(statTop3,0.6,0.7),
        expectedLanguageScore:comparisons(statExpectedScore,-4,-3.9),
        expectedLanguageScoreGap:comparisons(statExpectedGap,-0.5,-0.4)
      }
    },
    neural:{
      status:"comparable",completeLanguageCoverage:true,languagesCompared:30,
      scope:"same independent works and exact shared output-vocabulary intersection; next-codepoint prediction only",
      baselineKind:"same-cycle-untrained-initialization",
      comparisons:{
        meanNegativeLogLikelihood:comparisons(neuralNll,2,1.8),
        nextCodePointTop1Accuracy:comparisons(neuralTop1,0.2,0.25)
      }
    },
    specialist:{
      status:"comparable",
      evaluationKind:"independent-source-distributional-generalization",
      languagesCompared:30,
      comparisons:{
        independentFeatureCoverage:comparisons(
          RUNTIME30_SUMMARY_LANGUAGES.map(language=>({languageTag:language,before:0.1,after:0.15,delta:0.05,trend:"improved"})),
          0.1,0.15
        ),
        independentCrossSourceFeatureCoverage:comparisons(
          RUNTIME30_SUMMARY_LANGUAGES.map(language=>({languageTag:language,before:0.02,after:0.06,delta:0.04,trend:"improved"})),
          0.02,0.06
        )
      }
    }
  };
  result.statisticalParameterDelta={perLanguage:parameterRows};
  result.neuralParameterDelta={perLanguage:parameterRows};
  result.specialistParameterDelta={perLanguage:parameterRows};
  result.neuralBaselineEvaluationKind="same-cycle-untrained-initialization";
  result.learningAcceptanceSummary={
    evaluationScope:"independent-complete-source-pre-post-holdout",
    acceptedLanguageCount:30,targetLanguageCount:30,acceptedCoveragePercent:100,
    acceptedLanguageTags:[...RUNTIME30_SUMMARY_LANGUAGES]
  };
  const markdown=renderRuntime30TrainingSummary(result);
  assert.match(markdown,/Progreso verificable por idiomas con ganancia independiente \| 100\.0% \(30\/30\)/u);
  assert.match(markdown,/Baseline neuronal usado \| same-cycle-untrained-initialization/u);
  assert.match(markdown,/\| en \| 40\.0% → 45\.0% \(\+5\.0 pp\) \| 60\.0% → 70\.0% \(\+10\.0 pp\) \| -4\.000 → -3\.900 \(\+0\.100\) \| -0\.500 → -0\.400 \(\+0\.100\) \| 2\.000 → 1\.800 \(-0\.200\) \| 20\.0% → 25\.0% \(\+5\.0 pp\) \| 1 \| 1 \| 1 \| 10\.0% → 15\.0% \(\+5\.0 pp\) \| 2\.0% → 6\.0% \(\+4\.0 pp\) \| ganancia independiente \|/u);
  assert.match(markdown,/cobertura de rasgos independientes 10\.0% → 15\.0%; cobertura de rasgos entre fuentes 2\.0% → 6\.0%/u);
  assert.equal((markdown.match(/^\| (?:en|zh|es|fr|de|ru|ja|pt|it|ar|ko|nl|hi|bn|ur|tr|pl|sv|fa|id|vi|el|he|uk|ro|cs|th|da|no|ta) \| 40\.0% → 45\.0%/gmu)||[]).length,30);
  assert.equal((markdown.match(/^\| (?:en|zh|es|fr|de|ru|ja|pt|it|ar|ko|nl|hi|bn|ur|tr|pl|sv|fa|id|vi|el|he|uk|ro|cs|th|da|no|ta) \| 40\.0% → 45\.0%/gmu)||[]).length,30);

  const wrongVocabulary=structuredClone(result);
  wrongVocabulary.statisticalParameterDelta={perLanguage:parameterRows.map(row=>({...row,changedParameterCount:0}))};
  wrongVocabulary.prePostHoldoutEvaluation.neural.scope="same independent works; checkpoint-specific vocabulary (not directly comparable)";
  assert.throws(()=>renderRuntime30TrainingSummary(wrongVocabulary),/no coincide con los deltas numéricos y las métricas independientes/u);

  const insufficientTrainingDiversity=structuredClone(result);
  insufficientTrainingDiversity.trainingSourcesPerLanguage.en=1;
  insufficientTrainingDiversity.trainingSourceDiversityCount=59;
  assert.throws(()=>renderRuntime30TrainingSummary(insufficientTrainingDiversity),/no coincide con los deltas numéricos y las métricas independientes/u);
});



test("requires a complete-source independent holdout scope before reporting accepted progress",()=>{
  const result=base();
  result.learningAcceptanceSummary={
    acceptedLanguageCount:30,targetLanguageCount:30,acceptedCoveragePercent:100,
    acceptedLanguageTags:[...RUNTIME30_SUMMARY_LANGUAGES]
  };
  assert.throws(()=>renderRuntime30TrainingSummary(result),/requiere evaluación pre\/post independiente/u);
});

test("does not accept specialist-only distributional changes or forged aggregate acceptance",()=>{
  const result=base();
  const rows=RUNTIME30_SUMMARY_LANGUAGES.map(languageTag=>({languageTag,changedParameterCount:0}));
  result.statisticalParameterDelta={perLanguage:rows};
  result.neuralParameterDelta={perLanguage:rows};
  result.specialistParameterDelta={perLanguage:rows.map(row=>({...row,changedParameterCount:9}))};
  result.learningAcceptanceSummary={
    evaluationScope:"independent-complete-source-pre-post-holdout",
    acceptedLanguageCount:30,targetLanguageCount:30,acceptedCoveragePercent:100,
    acceptedLanguageTags:[...RUNTIME30_SUMMARY_LANGUAGES]
  };
  assert.throws(()=>renderRuntime30TrainingSummary(result),/no coincide con los deltas numéricos y las métricas independientes/u);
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


test("reports independently accepted ephemeral gains without claiming durable model progress",()=>{
  const result=base();
  const languages=RUNTIME30_SUMMARY_LANGUAGES;
  const metricRows=(before,after)=>languages.map(languageTag=>({
    languageTag,before,after:languageTag==="en"?after:before,
    delta:languageTag==="en"?after-before:0,
    trend:languageTag==="en"?"improved":"unchanged"
  }));
  const comparison=(perLanguage,meanBefore,meanAfter)=>({
    languagesCompared:30,meanBefore,meanAfter,meanDelta:meanAfter-meanBefore,
    improvedLanguages:1,degradedLanguages:0,unchangedLanguages:29,perLanguage
  });
  const parameterRows=languages.map(languageTag=>({
    languageTag,changedParameterCount:languageTag==="en"?1:0
  }));
  result.engineTrainingExecuted={statistical:true,neural:true,specialist:true};
  result.specialistTrainingMode="full-corpus-rebuild-after-source-expansion";
  result.specialistTrainingDocumentsUsedThisCycle=300;
  result.specialistDocumentsTrained=300;
  result.statisticalParameterDelta={status:"changed",parameterCount:100,changedParameterCount:1,perLanguage:parameterRows};
  result.neuralParameterDelta={status:"changed",parameterCount:200,changedParameterCount:1,perLanguage:parameterRows};
  result.specialistParameterDelta={status:"changed",parameterCount:300,changedParameterCount:1,perLanguage:parameterRows};
  result.neuralBaselineEvaluationKind="same-cycle-untrained-initialization";
  result.prePostHoldoutEvaluation={
    statistical:{
      status:"comparable",completeLanguageCoverage:true,languagesCompared:30,
      scope:"same current complete-work holdout; orthographic ranking of 30 language profiles only",
      comparisons:{
        correctTop1:comparison(metricRows(0.4,0.45),0.4,0.40166666666666667),
        correctTop3:comparison(metricRows(0.6,0.7),0.6,0.6033333333333334),
        expectedLanguageScore:comparison(metricRows(-4,-3.9),-4,-3.9966666666666666),
        expectedLanguageScoreGap:comparison(metricRows(-0.5,-0.4),-0.5,-0.49666666666666665)
      }
    },
    neural:{
      status:"comparable",completeLanguageCoverage:true,languagesCompared:30,
      scope:"same independent works and exact shared output-vocabulary intersection; next-codepoint prediction only",
      comparisons:{
        meanNegativeLogLikelihood:comparison(metricRows(2,2),2,2),
        nextCodePointTop1Accuracy:comparison(metricRows(0.2,0.25),0.2,0.20166666666666666)
      }
    },
    specialist:{status:"not-comparable",baselineUnavailableReason:"specialist diagnostic only"}
  };
  result.learningAcceptanceSummary={
    evaluationScope:"independent-complete-source-pre-post-holdout",
    acceptedLanguageCount:1,targetLanguageCount:30,acceptedCoveragePercent:100/30,
    acceptedLanguageTags:["en"]
  };
  result.checkpointPersistence={
    mode:"ephemeral-encrypted",encrypted:true,encryption:"AES-256-GCM",
    keyLifetime:"single-run-only",persisted:false,remoteStoreRequired:false,
    plaintextCheckpointPersisted:false,publicArtifactsCreated:false,
    stagingDeletedBeforeExit:true
  };
  const markdown=renderRuntime30TrainingSummary(result);
  assert.match(markdown,/3\.3% \(ganancia temporal; checkpoint descartado\) \(1\/30\)/u);
  assert.match(markdown,/Durabilidad del aprendizaje \| no persistido; el modelo se elimina al finalizar/u);
  assert.match(markdown,/clave aleatoria de un solo uso; clave y directorio temporal eliminados/u);
});

test("rejects ephemeral checkpoints unless encryption and complete staging cleanup are proven",()=>{
  const result=base();
  result.checkpointPersistence={
    mode:"ephemeral-encrypted",encrypted:true,encryption:"AES-256-GCM",
    keyLifetime:"single-run-only",persisted:false,remoteStoreRequired:false,
    plaintextCheckpointPersisted:false,publicArtifactsCreated:false,
    stagingDeletedBeforeExit:false
  };
  assert.throws(()=>renderRuntime30TrainingSummary(result),/checkpoint debe estar cifrado/u);
});
