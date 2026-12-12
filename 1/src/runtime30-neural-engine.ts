/**
 * RUNTIME-30 — baseline neuronal propio de predicción de siguiente grafema.
 * Arquitectura: embedding -> proyección tanh -> salida de siguiente carácter.
 * El entrenamiento usa softmax exacta o sampled softmax con corrección de inclusión,
 * condicionado por las escrituras catalogadas de cada idioma y símbolos compartidos.
 * No es un LLM ni un parser. No escribe archivos ni conserva textos fuente.
 */
import { normalizeUnicodeCanonical } from "./unicode-canonical-normalization.js";
import { LANGUAGE_CATALOG, resolveLanguageTag } from "./language-catalog.js";
import { getUnicodeScriptForCodePoint, isUnicodeLetterCodePoint } from "./unicode-script-properties.js";
import type {
  Runtime30EngineRequest,
  Runtime30EngineResponse,
  Runtime30NeuralEngine as Runtime30NeuralEngineContract,
} from "./language-engine-contracts.js";

/**
 * v4 added relative-position vectors additively. Because addition is commutative,
 * it erased character order for equal-length contexts. v5 multiplies each token
 * embedding by its learned relative-position gate. v4 remains read-only/evaluable
 * with its original formula so old checkpoints remain valid baselines.
 */
export const RUNTIME30_NEURAL_LEGACY_SCHEMA_V4 = "runtime30-position-aware-char-context-v4";
export const RUNTIME30_NEURAL_SCHEMA = "runtime30-position-gated-char-context-v5";
export const RUNTIME30_NEURAL_VERSION = "0.7.0";
export const RUNTIME30_NEURAL_CONTEXT_WINDOW = 8;
export type Runtime30NeuralCheckpointSchema =
  | typeof RUNTIME30_NEURAL_LEGACY_SCHEMA_V4
  | typeof RUNTIME30_NEURAL_SCHEMA;

export interface Runtime30TrainingDocument {
  readonly sourceId: string;
  readonly languageTag: string;
  readonly text: string;
}
export type Runtime30NeuralIncrementalUpdateScope = "all-parameters" | "language-adapters-only";

export interface Runtime30NeuralTrainingOptions {
  readonly authorizedSourceIds: ReadonlySet<string>;
  readonly manifestSha256: string;
  readonly seed?: number;
  readonly embeddingSize?: number;
  readonly epochs?: number;
  /** Build a zero-step, weights-initialized checkpoint for honest same-cycle pre/post evaluation. */
  readonly initializationOnly?: boolean;
  readonly learningRate?: number;
  readonly maxVocabulary?: number;
  /** Uniform, deterministic negative code points per target for large-vocabulary training. */
  readonly negativeSamples?: number;
  /** Keep shared multilingual tensors frozen during incremental source updates to avoid cross-language forgetting. */
  readonly incrementalUpdateScope?: Runtime30NeuralIncrementalUpdateScope;
  /** Conservative multiplier for the epoch-decayed learning rate during adapter-only updates. */
  readonly adapterLearningRateScale?: number;
  /** Explicitly permit replay of already-checkpointed source versions for a language-adapter-only calibration pass. */
  readonly allowAuthorizedReplayForAdapterCalibration?: boolean;
  /** Permit exact complete-source replay for one additional full-parameter epoch during internal validation selection. */
  readonly allowAuthorizedReplayForFullParameterTraining?: boolean;
  /** Continue SGD from a compatible private checkpoint; vocabulary and language tags must match exactly. */
  readonly initialCheckpoint?: Runtime30NeuralCheckpoint;
  /** Optional cooperative cancellation for long training runs. */
  readonly signal?: AbortSignal;
}
export type Runtime30NeuralTrainingObjective =
  | "exact-softmax"
  | "importance-corrected-sampled-softmax";

export interface Runtime30NeuralTensorParameterUpdate {
  readonly tensor: string;
  readonly parameterCount: number;
  readonly changedParameterCount: number;
  readonly totalAbsoluteDelta: number;
  readonly l2Delta: number;
  readonly maxAbsoluteDelta: number;
}

export interface Runtime30NeuralLanguageParameterUpdate {
  readonly languageTag: string;
  readonly parameterCount: number;
  readonly changedParameterCount: number;
  readonly totalAbsoluteDelta: number;
  readonly l2Delta: number;
}

export interface Runtime30NeuralParameterUpdateSummary {
  readonly method: "pre-post-sgd-tensor-snapshot";
  readonly parameterCount: number;
  readonly changedParameterCount: number;
  readonly totalAbsoluteDelta: number;
  readonly l2Delta: number;
  readonly perTensor: readonly Runtime30NeuralTensorParameterUpdate[];
  readonly perLanguage: readonly Runtime30NeuralLanguageParameterUpdate[];
}

export interface Runtime30NeuralCheckpoint {
  readonly schema: Runtime30NeuralCheckpointSchema;
  readonly modelId: string;
  readonly modelVersion: string;
  readonly manifestSha256: string;
  readonly sourceIds: readonly string[];
  readonly languageTags: readonly string[];
  readonly seed: number;
  readonly epochs: number;
  readonly learningRate: number;
  readonly vocabulary: readonly string[];
  readonly contextWindowSize: number;
  readonly embeddingSize: number;
  readonly languageEmbeddings: readonly number[];
  /** Learned relative-position gates, indexed by distance from the target and embedding dimension. */
  readonly positionEmbeddings: readonly number[];
  readonly embeddings: readonly number[];
  readonly outputWeights: readonly number[];
  readonly outputBias: readonly number[];
  readonly training: {
    /** True only for an ephemeral zero-step initialization baseline; never an accepted trained checkpoint. */
    readonly initializedOnly?: boolean;
    readonly examples: number;
    readonly finalLoss: number;
    readonly lossByEpoch: readonly number[];
    /** Objective used for each epoch; absent only in legacy v4 checkpoints. */
    readonly objectiveByEpoch?: readonly Runtime30NeuralTrainingObjective[];
    /** Maximum negative classes sampled per target; small language inventories use exact softmax. */
    readonly negativeSamplesPerExample?: number;
    /** Maximum output classes scored per target; smaller language-script inventories use fewer. */
    readonly outputCandidatesPerExample?: number;
    /** Exact scalar parameter changes measured around the latest SGD call. */
    readonly parameterUpdateSummary?: Runtime30NeuralParameterUpdateSummary;
  };
}
export interface Runtime30NeuralPrediction {
  readonly codePoint: string;
  readonly score: number;
}
export interface Runtime30NeuralEngineOptions {
  readonly checkpoint: Runtime30NeuralCheckpoint;
  readonly topK?: number;
}

const DEFAULT_MAX_VOCABULARY = 512;
const MAX_TRAINING_EXAMPLES = 2_000_000;
const MAX_EPOCHS = 20;
const MAX_EMBEDDING_SIZE = 128;
const DEFAULT_NEGATIVE_SAMPLES = 256;
const MAX_NEGATIVE_SAMPLES = 4096;

function combineRuntime30TokenAndPositionEmbedding(
  schema: Runtime30NeuralCheckpointSchema,
  tokenEmbedding: number,
  positionEmbedding: number,
): number {
  // v4 checkpoints need their original additive semantics for a valid baseline;
  // v5 uses a multiplicative gate so token identity and relative position interact.
  return schema===RUNTIME30_NEURAL_LEGACY_SCHEMA_V4
    ? tokenEmbedding+positionEmbedding
    : tokenEmbedding*(1+positionEmbedding);
}

/**
 * Resolve output classes for a known language without pretending to identify it.
 * Letter code points must match one of the language's catalogued scripts;
 * punctuation, whitespace, digits and other non-letters remain shared. This is
 * an output constraint, not semantic understanding or language detection.
 */
export function resolveRuntime30NeuralOutputTokenIndices(
  vocabulary: readonly string[],
  languageTag: string,
): readonly number[] {
  if (!Array.isArray(vocabulary) || vocabulary.length < 2 ||
      vocabulary[vocabulary.length - 1] !== "<unk>" ||
      typeof languageTag !== "string") {
    throw new Error("Script-constrained neural output requires a checkpoint vocabulary and exact language tag.");
  }
  const language = resolveLanguageTag(languageTag);
  if (language.status !== "catalogued" || language.canonicalTag !== languageTag) {
    throw new Error("Script-constrained neural output requires an exact catalogued language tag.");
  }
  const allowedScripts = new Set(language.profile.scripts);
  const indices: number[] = [];
  for (let index = 0; index < vocabulary.length; index++) {
    const point = vocabulary[index];
    if (point === "<unk>") {
      indices.push(index);
      continue;
    }
    if (typeof point !== "string" || Array.from(point).length !== 1) {
      throw new Error("Script-constrained neural output vocabulary entries must be individual Unicode code points.");
    }
    const codePoint = point.codePointAt(0);
    if (codePoint === undefined) continue;
    if (!isUnicodeLetterCodePoint(codePoint)) {
      indices.push(index);
      continue;
    }
    const script = getUnicodeScriptForCodePoint(codePoint);
    if (script !== null && allowedScripts.has(script)) indices.push(index);
  }
  if (indices.length === 0 || indices[indices.length - 1] !== vocabulary.length - 1) {
    throw new Error("Script-constrained neural output must retain the unknown-token class.");
  }
  return Object.freeze(indices);
}

export function trainRuntime30NeuralModel(
  documents: readonly Runtime30TrainingDocument[],
  options: Runtime30NeuralTrainingOptions,
): Runtime30NeuralCheckpoint {
  const throwIfAborted = (): void => {
    if (options.signal?.aborted) throw Object.assign(new Error("Neural training was cancelled."), { code: "ENGINE_ABORTED" });
  };
  throwIfAborted();
  if (documents.length === 0) throw new Error("Training requires at least one document.");
  if (!/^[a-f0-9]{64}$/iu.test(options.manifestSha256)) throw new Error("A SHA-256 manifest hash is required.");
  const sourceIds = [...new Set(documents.map((document) => document.sourceId))].sort();
  if (sourceIds.some((id) => !options.authorizedSourceIds.has(id))) throw new Error("Training blocked: a source is not in the approved RUNTIME-30 allowlist.");
  const previousSourceIds = new Set(options.initialCheckpoint?.sourceIds ?? []);
  const adapterCalibrationReplay = options.allowAuthorizedReplayForAdapterCalibration === true;
  const fullParameterTrainingReplay = options.allowAuthorizedReplayForFullParameterTraining === true;
  if (options.allowAuthorizedReplayForAdapterCalibration !== undefined &&
      typeof options.allowAuthorizedReplayForAdapterCalibration !== "boolean") {
    throw new Error("allowAuthorizedReplayForAdapterCalibration must be a boolean.");
  }
  if (options.allowAuthorizedReplayForFullParameterTraining !== undefined &&
      typeof options.allowAuthorizedReplayForFullParameterTraining !== "boolean") {
    throw new Error("allowAuthorizedReplayForFullParameterTraining must be a boolean.");
  }
  if (adapterCalibrationReplay && fullParameterTrainingReplay) {
    throw new Error("Adapter calibration replay and full-parameter training replay are mutually exclusive.");
  }
  if (adapterCalibrationReplay &&
      (!options.initialCheckpoint || (options.incrementalUpdateScope ?? "all-parameters") !== "language-adapters-only")) {
    throw new Error("Authorized source replay is only permitted for adapter-only calibration from an existing checkpoint.");
  }
  if (fullParameterTrainingReplay) {
    const exactSourceSet = sourceIds.length === previousSourceIds.size &&
      sourceIds.every((id) => previousSourceIds.has(id));
    if (!options.initialCheckpoint ||
        (options.incrementalUpdateScope ?? "all-parameters") !== "all-parameters" ||
        !exactSourceSet ||
        options.initialCheckpoint.manifestSha256 !== options.manifestSha256) {
      throw new Error("Full-parameter replay requires the exact complete source set and manifest from an existing all-parameter checkpoint.");
    }
  }
  if (sourceIds.some((id) => previousSourceIds.has(id)) &&
      !adapterCalibrationReplay && !fullParameterTrainingReplay) {
    throw new Error("Incremental neural training cannot replay a source already recorded in the checkpoint; use a new versioned source ID.");
  }
  if (documents.some((document) => {
    if (typeof document.sourceId !== "string" || document.sourceId.trim().length === 0 ||
        typeof document.text !== "string" || document.text.length === 0 ||
        typeof document.languageTag !== "string") return true;
    const language = resolveLanguageTag(document.languageTag);
    return language.status !== "catalogued" || language.canonicalTag !== document.languageTag;
  })) {
    throw new Error("Training documents require non-empty source IDs/text and exact canonical RUNTIME-30 language tags.");
  }
  const seed=options.seed??30_120_626;
  const initializationOnly=options.initializationOnly===true;
  if(options.initializationOnly!==undefined&&typeof options.initializationOnly!=="boolean")
    throw new Error("initializationOnly must be a boolean.");
  const epochs=options.epochs??(initializationOnly?0:3), learningRate=options.learningRate??0.025;
  if(initializationOnly&&options.initialCheckpoint)
    throw new Error("An initialization-only baseline must be created from deterministic fresh weights, not a previous checkpoint.");
  if (!Number.isSafeInteger(seed)) throw new Error("seed must be a safe integer for reproducible neural training.");
  const embeddingSize=options.embeddingSize??24, maxVocabulary=options.maxVocabulary??DEFAULT_MAX_VOCABULARY;
  const negativeSamples=options.negativeSamples??DEFAULT_NEGATIVE_SAMPLES;
  if(!Number.isInteger(negativeSamples)||negativeSamples<1||negativeSamples>MAX_NEGATIVE_SAMPLES)
    throw new Error("negativeSamples must be an integer between 1 and 4096.");
  if(!Number.isInteger(epochs)||(initializationOnly?epochs!==0:epochs<1)||epochs>MAX_EPOCHS)
    throw new Error(initializationOnly?"An initialization-only baseline must use exactly zero epochs.":"epochs must be between 1 and 20.");
  if(!Number.isFinite(learningRate)||learningRate<=0||learningRate>1)throw new Error("learningRate must be in (0, 1].");
  if(!Number.isInteger(embeddingSize)||embeddingSize<2||embeddingSize>MAX_EMBEDDING_SIZE)throw new Error("embeddingSize must be between 2 and 128.");
  if(!Number.isInteger(maxVocabulary)||maxVocabulary<8||maxVocabulary>8192)throw new Error("maxVocabulary must be between 8 and 8192.");
  const previous=options.initialCheckpoint;
  const incrementalUpdateScope=options.incrementalUpdateScope??"all-parameters";
  const adapterLearningRateScale=options.adapterLearningRateScale??1;
  if(!Number.isFinite(adapterLearningRateScale)||adapterLearningRateScale<=0||adapterLearningRateScale>1){
    throw new Error("adapterLearningRateScale must be in (0, 1].");
  }
  if(incrementalUpdateScope!=="all-parameters"&&incrementalUpdateScope!=="language-adapters-only"){
    throw new Error("incrementalUpdateScope must be all-parameters or language-adapters-only.");
  }
  if(!previous&&incrementalUpdateScope==="language-adapters-only"){
    throw new Error("language-adapters-only updates require an initial checkpoint.");
  }
  // Incremental updates modify only the adapter vector for each language in
  // the new documents. Shared token/position/output tensors remain unchanged,
  // preventing one language's new corpus from perturbing the other 29.
  const languageAdapterOnly=Boolean(previous)&&incrementalUpdateScope==="language-adapters-only";
  if(adapterLearningRateScale!==1&&!languageAdapterOnly){
    throw new Error("adapterLearningRateScale can only scale language-adapters-only updates.");
  }
  const effectiveLearningRate=languageAdapterOnly
    ?learningRate/(1+Math.min(previous?.epochs??0,12))*adapterLearningRateScale
    :learningRate;
  const counts=new Map<string,number>();
  const countsByLanguage=new Map<string,Map<string,number>>();
  const observedLanguageTags=[...new Set(documents.map(document=>document.languageTag))].sort(compareOrdinal);
  const languageTags=previous?[...previous.languageTags]:observedLanguageTags;
  if(previous&&observedLanguageTags.some(tag=>!languageTags.includes(tag))){
    throw new Error("Incremental neural training cannot introduce a language absent from the existing 30-language checkpoint.");
  }
  for(const document of documents){
    throwIfAborted();
    const languageCounts=countsByLanguage.get(document.languageTag)??new Map<string,number>();
    let pointIndex=0;
    // Iterate normalized Unicode directly: avoid a second full code-point array
    // while preserving cooperative cancellation and per-language counts.
    for(const point of normalizeUnicodeCanonical(document.text)){
      if ((pointIndex & 1023) === 0) throwIfAborted();
      counts.set(point,(counts.get(point)??0)+1);
      languageCounts.set(point,(languageCounts.get(point)??0)+1);
      pointIndex++;
    }
    countsByLanguage.set(document.languageTag,languageCounts);
  }
  const usableVocabularySize=maxVocabulary-1;
  const vocabulary: string[] = previous
    ? [...previous.vocabulary]
    : (() => {
      if(usableVocabularySize<languageTags.length)throw new Error("maxVocabulary must reserve at least one code point for every training language plus <unk>.");
      // Allocate slots by each language's distinct inventory, then saturate
      // small alphabets and redistribute their unused capacity to larger scripts.
      const quotas=allocateRuntime30VocabularyQuotas(
        new Map(languageTags.map(tag=>[tag,countsByLanguage.get(tag)?.size??0])),
        usableVocabularySize,
      );
      const selected=new Set<string>();
      for(const languageTag of languageTags){
        const languageCounts=countsByLanguage.get(languageTag);
        if(!languageCounts)continue;
        const quota=quotas.get(languageTag)??0;
        const ranked=[...languageCounts.entries()].sort((a,b)=>b[1]-a[1]||compareOrdinal(a[0],b[0]));
        for(const [point] of ranked.slice(0,quota))selected.add(point);
      }
      const globalRanked=[...counts.entries()].sort((a,b)=>b[1]-a[1]||compareOrdinal(a[0],b[0]));
      for(const [point] of globalRanked){
        if(selected.size>=usableVocabularySize)break;
        selected.add(point);
      }
      const selectedVocabulary=[...selected].sort((a,b)=>(counts.get(b)??0)-(counts.get(a)??0)||compareOrdinal(a,b));
      selectedVocabulary.push("<unk>");
      return selectedVocabulary;
    })();
  const index=new Map(vocabulary.map((point,i)=>[point,i]));
  const languageIndex=new Map(languageTags.map((tag,i)=>[tag,i]));
  const outputTokenIdsByLanguage=languageTags.map(tag=>resolveRuntime30NeuralOutputTokenIndices(vocabulary,tag));
  const outputTokenSetsByLanguage=outputTokenIdsByLanguage.map(ids=>new Set(ids));
  const outputTokenPositionsByLanguage=outputTokenIdsByLanguage.map(ids=>{
    const positions=new Int32Array(vocabulary.length);
    positions.fill(-1);
    ids.forEach((tokenIndex,position)=>{positions[tokenIndex]=position;});
    return positions;
  });
  // Store token IDs in 16-bit typed arrays: the vocabulary is capped at 8192, so every
  // token fits safely while avoiding the much larger boxed-number arrays created by
  // Array.from for every training document. Each document remains a separate sequence.
  // An out-of-script letter is retained as context but mapped to <unk> as a target.
  const sequences=documents.map(document=>{
    const language=languageIndex.get(document.languageTag)??0;
    const allowedTokens=outputTokenSetsByLanguage[language]??new Set([vocabulary.length-1]);
    return {
      sourceId:document.sourceId,
      language,
      points:Uint16Array.from(normalizeUnicodeCanonical(document.text),point=>{
        const token=index.get(point);
        return token!==undefined&&allowedTokens.has(token)?token:vocabulary.length-1;
      })
    };
  });
  const exampleCount=sequences.reduce((sum,sequence)=>sum+Math.max(0,sequence.points.length-1),0);
  // Count only examples from source IDs not already recorded in the baseline.
  // Full-parameter and adapter-calibration replays may process approved text
  // again, but replay does not create new unique source examples.
  const newSourceExampleCount=sequences.reduce((sum,sequence)=>sum+
    (previousSourceIds.has(sequence.sourceId)?0:Math.max(0,sequence.points.length-1)),0);
  // The zero-step initialization baseline records source provenance but no learned examples.
  // Its first SGD update counts the selected source examples exactly once even though
  // the deterministic initialization already carries the same source IDs.
  const cumulativeExampleCount=initializationOnly?0:
    previous?.training.initializedOnly===true?exampleCount:
    (previous?.training.examples??0)+newSourceExampleCount;
  if(exampleCount<1||cumulativeExampleCount>MAX_TRAINING_EXAMPLES)throw new Error("Cumulative training examples must be between 1 and "+MAX_TRAINING_EXAMPLES+".");
  const vocabSize=vocabulary.length;
  if(previous){
    validateCheckpoint(previous);
    const incompatibilityFields:string[]=[];
    if(previous.schema!==RUNTIME30_NEURAL_SCHEMA)incompatibilityFields.push("schema");
    if(previous.embeddingSize!==embeddingSize)incompatibilityFields.push("embedding size");
    if(previous.contextWindowSize!==RUNTIME30_NEURAL_CONTEXT_WINDOW)incompatibilityFields.push("context window");
    if(JSON.stringify(previous.vocabulary)!==JSON.stringify(vocabulary))incompatibilityFields.push("vocabulary");
    if(JSON.stringify(previous.languageTags)!==JSON.stringify(languageTags))incompatibilityFields.push("language tags");
    if(previous.seed!==seed)incompatibilityFields.push("seed");
    if(previous.learningRate!==learningRate)incompatibilityFields.push("learning rate");
    if(previous.embeddings.length!==vocabSize*embeddingSize||
       previous.languageEmbeddings.length!==languageTags.length*embeddingSize||
       previous.positionEmbeddings.length!==RUNTIME30_NEURAL_CONTEXT_WINDOW*embeddingSize||
       previous.outputWeights.length!==vocabSize*embeddingSize||
       previous.outputBias.length!==vocabSize)incompatibilityFields.push("tensor shapes");
    if(incompatibilityFields.length>0){
      throw Object.assign(
        new Error("Incremental neural training requires an exactly compatible checkpoint; mismatched fields: "+incompatibilityFields.join(", ")+"."),
        {code:"NEURAL_CHECKPOINT_INCOMPATIBLE",incompatibilityFields:Object.freeze([...incompatibilityFields])}
      );
    }
  }
  const embeddings=previous?Float64Array.from(previous.embeddings):new Float64Array(vocabSize*embeddingSize);
  const languageEmbeddings=previous?Float64Array.from(previous.languageEmbeddings):new Float64Array(languageTags.length*embeddingSize);
  const positionEmbeddings=previous?Float64Array.from(previous.positionEmbeddings):new Float64Array(RUNTIME30_NEURAL_CONTEXT_WINDOW*embeddingSize);
  const outputWeights=previous?Float64Array.from(previous.outputWeights):new Float64Array(vocabSize*embeddingSize);
  const outputBias=previous?Float64Array.from(previous.outputBias):new Float64Array(vocabSize);
  if(!previous){
    let randomState=seed>>>0;
    const random=()=>{randomState^=randomState<<13;randomState^=randomState>>>17;randomState^=randomState<<5;return(randomState>>>0)/0x1_0000_0000;};
    const scale=Math.sqrt(2/embeddingSize);
    for(let i=0;i<embeddings.length;i++)embeddings[i]=(random()*2-1)*scale;
    for(let i=0;i<languageEmbeddings.length;i++)languageEmbeddings[i]=(random()*2-1)*scale;
    for(let i=0;i<positionEmbeddings.length;i++)positionEmbeddings[i]=(random()*2-1)*scale;
    for(let i=0;i<outputWeights.length;i++)outputWeights[i]=(random()*2-1)*scale;
  }
  // Snapshot initialized/resumed tensors immediately before SGD. This records
  // actual scalar changes and is also valid when there is no compatible prior
  // checkpoint to compare at the outer training-cycle boundary.
  const parameterSnapshots = {
    embeddings: Float64Array.from(embeddings),
    languageEmbeddings: Float64Array.from(languageEmbeddings),
    positionEmbeddings: Float64Array.from(positionEmbeddings),
    outputWeights: Float64Array.from(outputWeights),
    outputBias: Float64Array.from(outputBias)
  };
  const lossByEpoch:number[]=[...(previous?.training.lossByEpoch??[])];
  // Old v4 checkpoints predate the objective ledger and used exact full softmax.
  const objectiveByEpoch:Runtime30NeuralTrainingObjective[]=[
    ...(previous?.training.objectiveByEpoch??Array.from(
      {length:previous?.epochs??0},()=> "exact-softmax" as const
    ))
  ];
  // candidateCount is the maximum candidate budget. Smaller language-specific
  // script inventories use their exact complete softmax without padding classes.
  const candidateCount=Math.min(vocabSize,negativeSamples+1);
  const trainingObjective:Runtime30NeuralTrainingObjective=outputTokenIdsByLanguage.every(ids=>ids.length<=candidateCount)
    ? "exact-softmax" : "importance-corrected-sampled-softmax";
  // Independent seeded RNG keeps negative candidates reproducible without coupling
  // them to parameter initialization or the sequence shuffle.
  let negativeState=(seed^0x85ebca6b^(previous?.epochs??0))>>>0;
  if(negativeState===0)negativeState=0x27d4eb2d;
  const negativeRandom=()=>{
    negativeState^=negativeState<<13;
    negativeState^=negativeState>>>17;
    negativeState^=negativeState<<5;
    return(negativeState>>>0)/0x1_0000_0000;
  };
  // Seeded Fisher-Yates ordering gives SGD broader source/language exposure
  // each epoch while keeping every contiguous document sequence intact.
  // A separate PRNG prevents the shuffle from changing initialization weights.
  let shuffleState=(seed^0x9e3779b9^(previous?.epochs??0))>>>0;
  if(shuffleState===0)shuffleState=0x6d2b79f5;
  const shuffleRandom=()=>{
    shuffleState^=shuffleState<<13;
    shuffleState^=shuffleState>>>17;
    shuffleState^=shuffleState<<5;
    return(shuffleState>>>0)/0x1_0000_0000;
  };
  // Reuse typed scratch buffers. Large language-specific inventories score only
  // the target plus bounded negatives; smaller inventories use exact softmax.
  const hidden=new Float64Array(embeddingSize);
  const logits=new Float64Array(candidateCount);
  const candidateTokens=new Int32Array(candidateCount);
  const selectedCandidates=new Uint8Array(vocabSize);
  const hiddenGradient=new Float64Array(embeddingSize);
  const activationGradient=new Float64Array(embeddingSize);
  // Repeated characters share one token-embedding row. Accumulate every
  // position's contribution and apply one mathematically consistent update.
  const tokenEmbeddingGradient=new Float64Array(vocabSize*embeddingSize);
  const contextTokenIds=new Int32Array(RUNTIME30_NEURAL_CONTEXT_WINDOW);
  // Negative sampling is uniform without replacement inside the selected
  // language's permitted output inventory, never across unrelated scripts.
  for(let epoch=0;epoch<epochs;epoch++){
    throwIfAborted();
    let loss=0,seen=0;
    const sequenceOrder=Array.from({length:sequences.length},(_,index)=>index);
    for(let index=sequenceOrder.length-1;index>0;index--){
      const swapIndex=Math.floor(shuffleRandom()*(index+1));
      const current=sequenceOrder[index]??index;
      sequenceOrder[index]=sequenceOrder[swapIndex]??current;
      sequenceOrder[swapIndex]=current;
    }
    for(const sequenceIndex of sequenceOrder){
      if ((seen & 63) === 0) throwIfAborted();
      const sequence=sequences[sequenceIndex];
      if(!sequence)continue;
      for(let position=1;position<sequence.points.length;position++){
        if ((seen & 255) === 0) throwIfAborted();
        const target=sequence.points[position]??vocabSize-1;
        const languageOutputTokens=outputTokenIdsByLanguage[sequence.language]??outputTokenIdsByLanguage[0];
        const languageOutputPositions=outputTokenPositionsByLanguage[sequence.language]??outputTokenPositionsByLanguage[0];
        if(!languageOutputTokens||!languageOutputPositions)throw new Error("Neural training has no language-specific output inventory.");
        const languageCandidateCount=Math.min(candidateCount,languageOutputTokens.length);
        const targetPosition=languageOutputPositions[target]??-1;
        if(targetPosition<0)throw new Error("A training target is outside its language-specific output inventory.");
        let targetCandidateIndex=0;
        const sampledLanguageOutput=languageCandidateCount<languageOutputTokens.length;
        if(!sampledLanguageOutput){
          for(let candidate=0;candidate<languageCandidateCount;candidate++){
            candidateTokens[candidate]=languageOutputTokens[candidate]??vocabSize-1;
          }
          targetCandidateIndex=targetPosition;
        }else{
          // Positive target first; draw deterministic negatives only from this
          // language's allowed inventory, without replacement.
          candidateTokens[0]=target;
          selectedCandidates[target]=1;
          let candidateIndex=1;
          while(candidateIndex<languageCandidateCount){
            if((candidateIndex&63)===0)throwIfAborted();
            const sampledIndex=Math.floor(negativeRandom()*languageOutputTokens.length);
            const sampled=languageOutputTokens[sampledIndex]??vocabSize-1;
            if(selectedCandidates[sampled]===1)continue;
            selectedCandidates[sampled]=1;
            candidateTokens[candidateIndex++]=sampled;
          }
        }
        // Uniform sampling without replacement gives inclusion probability
        // (K-1)/(V_language-1) for each negative output class.
        const negativeLogitCorrection=sampledLanguageOutput
          ?Math.log((languageCandidateCount-1)/(languageOutputTokens.length-1))
          :0;
        const contextStart=Math.max(0,position-RUNTIME30_NEURAL_CONTEXT_WINDOW);
        const contextLength=position-contextStart;
        const contextScale=1/contextLength,languageOffset=sequence.language*embeddingSize;
        let maxLogit=Number.NEGATIVE_INFINITY;
        for(let d=0;d<embeddingSize;d++){
          let activation=languageEmbeddings[languageOffset+d]??0;
          for(let contextIndex=0;contextIndex<contextLength;contextIndex++){
            const input=sequence.points[contextStart+contextIndex]??vocabSize-1;
            const distance=contextLength-1-contextIndex;
            const tokenEmbedding=embeddings[input*embeddingSize+d]??0;
            const positionGate=positionEmbeddings[distance*embeddingSize+d]??0;
            // Multiplicative token-position interaction makes the representation
            // depend on which character occupies each relative position.
            activation+=tokenEmbedding*(1+positionGate)*contextScale;
          }
          hidden[d]=Math.tanh(activation);
        }
        for(let candidateIndex=0;candidateIndex<languageCandidateCount;candidateIndex++){
          const token=candidateTokens[candidateIndex]??vocabSize-1;
          let value=outputBias[token]??0;
          for(let d=0;d<embeddingSize;d++)value+=(outputWeights[token*embeddingSize+d]??0)*(hidden[d]??0);
          if(candidateIndex!==targetCandidateIndex)value-=negativeLogitCorrection;
          logits[candidateIndex]=value;
          if(value>maxLogit)maxLogit=value;
        }
        let denominator=0;
        for(let candidateIndex=0;candidateIndex<languageCandidateCount;candidateIndex++){
          const value=Math.exp((logits[candidateIndex]??0)-maxLogit);
          logits[candidateIndex]=value;
          denominator+=value;
        }
        loss-=Math.log(Math.max(Number.EPSILON,(logits[targetCandidateIndex]??0)/denominator));
        hiddenGradient.fill(0);
        for(let candidateIndex=0;candidateIndex<languageCandidateCount;candidateIndex++){
          const token=candidateTokens[candidateIndex]??vocabSize-1;
          const probability=(logits[candidateIndex]??0)/denominator;
          const gradient=probability-(candidateIndex===targetCandidateIndex?1:0);
          if(!languageAdapterOnly)outputBias[token]=(outputBias[token]??0)-effectiveLearningRate*gradient;
          for(let d=0;d<embeddingSize;d++){
            const wi=token*embeddingSize+d,oldWeight=outputWeights[wi]??0;
            hiddenGradient[d]=(hiddenGradient[d]??0)+gradient*oldWeight;
            if(!languageAdapterOnly)outputWeights[wi]=oldWeight-effectiveLearningRate*gradient*(hidden[d]??0);
          }
        }
        if(sampledLanguageOutput){
          for(let candidateIndex=0;candidateIndex<languageCandidateCount;candidateIndex++){
            selectedCandidates[candidateTokens[candidateIndex]??vocabSize-1]=0;
          }
        }
        for(let d=0;d<embeddingSize;d++){
          const value=hidden[d]??0,gradient=(hiddenGradient[d]??0)*(1-value*value);
          activationGradient[d]=gradient;
          languageEmbeddings[languageOffset+d]=(languageEmbeddings[languageOffset+d]??0)-effectiveLearningRate*gradient;
        }
        if(!languageAdapterOnly){
          let contextTokenCount=0;
          for(let contextIndex=0;contextIndex<contextLength;contextIndex++){
            if((contextIndex&7)===0)throwIfAborted();
            const input=sequence.points[contextStart+contextIndex]??vocabSize-1;
            const distance=contextLength-1-contextIndex;
            let tokenSeen=false;
            for(let slot=0;slot<contextTokenCount;slot++){
              if(contextTokenIds[slot]===input){tokenSeen=true;break;}
            }
            if(!tokenSeen)contextTokenIds[contextTokenCount++]=input;
            const tokenOffset=input*embeddingSize,positionOffset=distance*embeddingSize;
            for(let d=0;d<embeddingSize;d++){
              const ei=tokenOffset+d,pi=positionOffset+d;
              const tokenEmbedding=embeddings[ei]??0;
              const positionGate=positionEmbeddings[pi]??0;
              const gradient=activationGradient[d]??0;
              // d/d(token) = gradient * (1 + gate); sum occurrences before
              // changing the shared token row so every term uses the same
              // pre-update parameter value for this training example.
              tokenEmbeddingGradient[ei]=(tokenEmbeddingGradient[ei]??0)+
                gradient*(1+positionGate)*contextScale;
              // Each relative distance occurs once in this context, so its
              // gate receives its own gradient using the original token row.
              positionEmbeddings[pi]=positionGate-
                effectiveLearningRate*gradient*tokenEmbedding*contextScale;
            }
          }
          // One SGD update per distinct code point, after all of its context
          // positions have contributed to the shared embedding gradient.
          for(let slot=0;slot<contextTokenCount;slot++){
            const input=contextTokenIds[slot]??vocabSize-1;
            const tokenOffset=input*embeddingSize;
            for(let d=0;d<embeddingSize;d++){
              const index=tokenOffset+d;
              embeddings[index]=(embeddings[index]??0)-
                effectiveLearningRate*(tokenEmbeddingGradient[index]??0);
              tokenEmbeddingGradient[index]=0;
            }
          }
        }
        seen++;
      }
    }
    throwIfAborted();
    lossByEpoch.push(seen===0?0:loss/seen);
    objectiveByEpoch.push(trainingObjective);
  }
  const summarizeParameterRange = (
    before: Float64Array,
    after: Float64Array,
    tensor: string
  ): Runtime30NeuralTensorParameterUpdate => {
    let changedParameterCount = 0;
    let totalAbsoluteDelta = 0;
    let squaredDelta = 0;
    let maxAbsoluteDelta = 0;
    for (let index = 0; index < before.length; index++) {
      const delta = (after[index] ?? 0) - (before[index] ?? 0);
      const absolute = Math.abs(delta);
      if (delta !== 0) changedParameterCount++;
      totalAbsoluteDelta += absolute;
      squaredDelta += delta * delta;
      if (absolute > maxAbsoluteDelta) maxAbsoluteDelta = absolute;
    }
    return Object.freeze({
      tensor,
      parameterCount: before.length,
      changedParameterCount,
      totalAbsoluteDelta,
      l2Delta: Math.sqrt(squaredDelta),
      maxAbsoluteDelta
    });
  };
  const parameterPerTensor = [
    summarizeParameterRange(parameterSnapshots.embeddings, embeddings, "embeddings"),
    summarizeParameterRange(parameterSnapshots.languageEmbeddings, languageEmbeddings, "languageEmbeddings"),
    summarizeParameterRange(parameterSnapshots.positionEmbeddings, positionEmbeddings, "positionEmbeddings"),
    summarizeParameterRange(parameterSnapshots.outputWeights, outputWeights, "outputWeights"),
    summarizeParameterRange(parameterSnapshots.outputBias, outputBias, "outputBias")
  ];
  const parameterPerLanguage = languageTags.map((languageTag, languageIndex) => {
    const start = languageIndex * embeddingSize;
    const delta = summarizeParameterRange(
      parameterSnapshots.languageEmbeddings.slice(start, start + embeddingSize),
      languageEmbeddings.slice(start, start + embeddingSize),
      "languageEmbeddings:" + languageTag
    );
    return Object.freeze({
      languageTag,
      parameterCount: delta.parameterCount,
      changedParameterCount: delta.changedParameterCount,
      totalAbsoluteDelta: delta.totalAbsoluteDelta,
      l2Delta: delta.l2Delta
    });
  });
  const parameterUpdateSummary: Runtime30NeuralParameterUpdateSummary = Object.freeze({
    method: "pre-post-sgd-tensor-snapshot",
    parameterCount: parameterPerTensor.reduce((sum, row) => sum + row.parameterCount, 0),
    changedParameterCount: parameterPerTensor.reduce((sum, row) => sum + row.changedParameterCount, 0),
    totalAbsoluteDelta: parameterPerTensor.reduce((sum, row) => sum + row.totalAbsoluteDelta, 0),
    l2Delta: Math.sqrt(parameterPerTensor.reduce((sum, row) => sum + row.l2Delta * row.l2Delta, 0)),
    perTensor: Object.freeze(parameterPerTensor),
    perLanguage: Object.freeze(parameterPerLanguage)
  });
  return {
    schema:RUNTIME30_NEURAL_SCHEMA,modelId:"runtime30-multilingual-context-window",modelVersion:RUNTIME30_NEURAL_VERSION,
    manifestSha256:options.manifestSha256.toLowerCase(),sourceIds:[...new Set([...(previous?.sourceIds??[]),...sourceIds])].sort(compareOrdinal),languageTags,seed,epochs:(previous?.epochs??0)+epochs,learningRate,vocabulary,
    contextWindowSize:RUNTIME30_NEURAL_CONTEXT_WINDOW,embeddingSize,embeddings:Array.from(embeddings),
    languageEmbeddings:Array.from(languageEmbeddings),positionEmbeddings:Array.from(positionEmbeddings),outputWeights:Array.from(outputWeights),outputBias:Array.from(outputBias),
    training:{
      ...(initializationOnly?{initializedOnly:true}:{}),
      examples:cumulativeExampleCount,
      finalLoss:lossByEpoch[lossByEpoch.length-1]??0,
      lossByEpoch,
      objectiveByEpoch,
      negativeSamplesPerExample:Math.min(negativeSamples,vocabSize-1),
      outputCandidatesPerExample:candidateCount,
      parameterUpdateSummary
    },
  };
}

function predictRuntime30NextCodePointValidated(
  checkpoint: Runtime30NeuralCheckpoint,
  context: string,
  topK: number,
  languageTag: string | undefined,
  signal: AbortSignal | undefined,
  vocabularyIndex: ReadonlyMap<string, number>,
): readonly Runtime30NeuralPrediction[] {
  const throwIfAborted = (): void => {
    if (signal?.aborted) throw Object.assign(new Error("Neural prediction was cancelled."), { code: "ENGINE_ABORTED" });
  };
  throwIfAborted();
  if (!Number.isInteger(topK) || topK < 1 || topK > 32) throw new Error("topK must be between 1 and 32.");
  const points = Array.from(normalizeUnicodeCanonical(context));
  if (points.length === 0) return [];
  const selectedLanguage = languageTag ?? checkpoint.languageTags[0];
  if (selectedLanguage !== undefined) {
    const resolution = resolveLanguageTag(selectedLanguage);
    if (resolution.status !== "catalogued" || resolution.canonicalTag !== selectedLanguage) {
      throw new Error("Neural inference requires an exact canonical RUNTIME-30 language tag.");
    }
  }
  let languageIndex = checkpoint.languageTags.indexOf(selectedLanguage ?? "");
  if (languageIndex < 0 && selectedLanguage) {
    const requestedBase = selectedLanguage.split("-")[0]?.toLowerCase();
    languageIndex = checkpoint.languageTags.findIndex(tag => tag.split("-")[0]?.toLowerCase() === requestedBase);
  }
  if (languageIndex < 0) throw new Error("Neural checkpoint has no parameters for language " + selectedLanguage + ".");
  const { vocabulary, embeddingSize } = checkpoint;
  const outputTokenIndices=resolveRuntime30NeuralOutputTokenIndices(
    vocabulary,selectedLanguage??checkpoint.languageTags[0]??""
  );
  const outputTokenSet=new Set(outputTokenIndices);
  // Match training: known-language letters from another script remain usable
  // as text context only through the explicit unknown-token representation.
  const inputs=points.slice(-checkpoint.contextWindowSize).map(point=>{
    const token=vocabularyIndex.get(point);
    return token!==undefined&&outputTokenSet.has(token)?token:checkpoint.vocabulary.length-1;
  });
  const contextScale = 1 / inputs.length;
  const hidden = new Float64Array(embeddingSize);
  const languageOffset = languageIndex * embeddingSize;
  for (let d = 0; d < embeddingSize; d++) {
    if ((d & 7) === 0) throwIfAborted();
    let activation = checkpoint.languageEmbeddings[languageOffset + d] ?? 0;
    for (let contextIndex = 0; contextIndex < inputs.length; contextIndex++) {
      const input = inputs[contextIndex] ?? checkpoint.vocabulary.length - 1;
      const distance = inputs.length - 1 - contextIndex;
      activation += combineRuntime30TokenAndPositionEmbedding(
        checkpoint.schema,
        checkpoint.embeddings[input * embeddingSize + d] ?? 0,
        checkpoint.positionEmbeddings[distance * embeddingSize + d] ?? 0,
      ) * contextScale;
    }
    hidden[d] = Math.tanh(activation);
  }
  const logits=new Float64Array(outputTokenIndices.length);
  let maxLogit=Number.NEGATIVE_INFINITY;
  for(let candidate=0;candidate<outputTokenIndices.length;candidate++){
    if((candidate&63)===0)throwIfAborted();
    const token=outputTokenIndices[candidate]??vocabulary.length-1;
    let value=checkpoint.outputBias[token]??0;
    for(let d=0;d<embeddingSize;d++){
      value+=(checkpoint.outputWeights[token*embeddingSize+d]??0)*(hidden[d]??0);
    }
    logits[candidate]=value;
    if(value>maxLogit)maxLogit=value;
  }
  throwIfAborted();
  let denominator=0;
  for(let candidate=0;candidate<logits.length;candidate++){
    if((candidate&63)===0)throwIfAborted();
    const value=Math.exp((logits[candidate]??0)-maxLogit);
    logits[candidate]=value;
    denominator+=value;
  }
  const predictions=outputTokenIndices.map((token,index)=>({
    codePoint:vocabulary[token]==="<unk>"?"�":vocabulary[token]??"�",
    score:(logits[index]??0)/denominator
  })).sort((a,b)=>b.score-a.score||compareOrdinal(a.codePoint,b.codePoint)).slice(0,topK);
  throwIfAborted();
  return predictions;
}

export function predictRuntime30NextCodePoint(
  checkpoint: Runtime30NeuralCheckpoint, context: string, topK = 5, languageTag?: string,
  signal?: AbortSignal,
): readonly Runtime30NeuralPrediction[] {
  const throwIfAborted = (): void => {
    if (signal?.aborted) throw Object.assign(new Error("Neural prediction was cancelled."), { code: "ENGINE_ABORTED" });
  };
  throwIfAborted();
  validateCheckpoint(checkpoint);
  const vocabularyIndex = new Map(checkpoint.vocabulary.map((point, index) => [point, index]));
  return predictRuntime30NextCodePointValidated(checkpoint, context, topK, languageTag, signal, vocabularyIndex);
}

export function serializeRuntime30NeuralCheckpoint(checkpoint: Runtime30NeuralCheckpoint): string {
  validateCheckpoint(checkpoint);
  return JSON.stringify(checkpoint);
}
export function parseRuntime30NeuralCheckpoint(serialized: string): Runtime30NeuralCheckpoint {
  const parsed: unknown = JSON.parse(serialized);
  if (!isCheckpoint(parsed)) throw new Error("Invalid RUNTIME-30 neural checkpoint.");
  validateCheckpoint(parsed);
  return parsed;
}

/**
 * Validate once and detach inference from caller-owned mutable checkpoint
 * objects. A verified checkpoint must not become untrusted after construction
 * because another component mutates one of its arrays or nested ledgers.
 */
function snapshotRuntime30NeuralCheckpoint(
  checkpoint: Runtime30NeuralCheckpoint,
): Runtime30NeuralCheckpoint {
  validateCheckpoint(checkpoint);
  return Object.freeze({
    ...checkpoint,
    sourceIds: Object.freeze([...checkpoint.sourceIds]),
    languageTags: Object.freeze([...checkpoint.languageTags]),
    vocabulary: Object.freeze([...checkpoint.vocabulary]),
    languageEmbeddings: Object.freeze([...checkpoint.languageEmbeddings]),
    positionEmbeddings: Object.freeze([...checkpoint.positionEmbeddings]),
    embeddings: Object.freeze([...checkpoint.embeddings]),
    outputWeights: Object.freeze([...checkpoint.outputWeights]),
    outputBias: Object.freeze([...checkpoint.outputBias]),
    training: Object.freeze({
      ...checkpoint.training,
      lossByEpoch: Object.freeze([...checkpoint.training.lossByEpoch]),
      ...(checkpoint.training.objectiveByEpoch === undefined
        ? {}
        : {objectiveByEpoch:Object.freeze([...checkpoint.training.objectiveByEpoch])}),
      ...(checkpoint.training.parameterUpdateSummary === undefined
        ? {}
        : {parameterUpdateSummary:Object.freeze({
            ...checkpoint.training.parameterUpdateSummary,
            perTensor:Object.freeze(checkpoint.training.parameterUpdateSummary.perTensor.map(row=>Object.freeze({...row}))),
            perLanguage:Object.freeze(checkpoint.training.parameterUpdateSummary.perLanguage.map(row=>Object.freeze({...row})))
          })}),
    }),
  });
}

export class Runtime30NeuralEngine implements Runtime30NeuralEngineContract {
  readonly kind = "neural" as const;
  readonly modelId: string;
  readonly modelVersion: string;
  readonly languageTags: readonly string[];
  readonly #checkpoint: Runtime30NeuralCheckpoint;
  readonly #vocabularyIndex: ReadonlyMap<string, number>;
  readonly #topK: number;
  #requestSequence = 0;

  constructor(options: Runtime30NeuralEngineOptions) {
    const checkpoint = snapshotRuntime30NeuralCheckpoint(options.checkpoint);
    const topK = options.topK ?? 5;
    if (!Number.isInteger(topK) || topK < 1 || topK > 32) {
      throw new Error("topK must be an integer between 1 and 32.");
    }
    this.#checkpoint = checkpoint;
    // The checkpoint snapshot is immutable for this engine lifetime. Build its
    // token lookup once instead of reallocating and revalidating every live edit.
    this.#vocabularyIndex = new Map(checkpoint.vocabulary.map((point, index) => [point, index]));
    this.modelId = checkpoint.modelId;
    this.modelVersion = checkpoint.modelVersion;
    this.languageTags = checkpoint.languageTags;
    this.#topK = topK;
  }

  async analyze(request: Runtime30EngineRequest, signal?: AbortSignal): Promise<Runtime30EngineResponse> {
    if (signal?.aborted) throw Object.assign(new Error("Engine analysis was cancelled."), { code: "ENGINE_ABORTED" });
    if (!request.requestedLayers.includes("orthography")) {
      return {
        engine: "neural",
        engineVersion: this.modelVersion,
        evidence: [],
        diagnostics: ["Orthography was not requested; neural next-codepoint inference was skipped."],
      };
    }
    const requestSequence = ++this.#requestSequence;
    // Preceding document context may complete the eight-codepoint window;
    // future context is deliberately excluded to prevent prediction leakage.
    const contextualInput = (request.contextBefore ?? "") + request.text;
    const requestedTag = request.languageTag;
    const languageResolutionResult = resolveLanguageTag(requestedTag);
    const exactTrainingTag = languageResolutionResult.status === "catalogued" &&
      languageResolutionResult.canonicalTag === requestedTag &&
      this.#checkpoint.languageTags.includes(requestedTag);
    const resolvedBaseTag = languageResolutionResult.status === "catalogued"
      ? languageResolutionResult.baseLanguage
      : undefined;
    const modelLanguageTag = exactTrainingTag
      ? requestedTag
      : resolvedBaseTag === undefined
        ? undefined
        : this.#checkpoint.languageTags.find(tag => {
            const trainingResolution = resolveLanguageTag(tag);
            return trainingResolution.status === "catalogued" &&
              trainingResolution.baseLanguage === resolvedBaseTag;
          });
    if (modelLanguageTag === undefined) {
      return {
        engine: "neural",
        engineVersion: this.modelVersion,
        evidence: [],
        diagnostics: ["No exact or same-base language embedding exists in this checkpoint; neural inference abstained for " + requestedTag + "."],
      };
    }
    const predictions = predictRuntime30NextCodePointValidated(
      this.#checkpoint, contextualInput, this.#topK, modelLanguageTag, signal, this.#vocabularyIndex,
    );
    if (signal?.aborted) throw Object.assign(new Error("Engine analysis was cancelled."), { code: "ENGINE_ABORTED" });
    const languageResolution = exactTrainingTag ? "exact-training-locale" : "base-language-fallback";
    return {
      engine: "neural",
      engineVersion: this.modelVersion,
      evidence: predictions.length === 0 ? [] : [{
        evidenceId: "neural-next-codepoint:" + request.languageTag + ":" + requestSequence + ":" + request.text.length,
        engine: "neural",
        engineVersion: this.modelVersion,
        languageTag: request.languageTag,
        layer: "orthography",
        status: "candidate",
        payload: {
          task: "next-codepoint", predictions,
          outputConstraint: "catalogued-language-script-letters-plus-shared-nonletters",
          contextWindowSize: this.#checkpoint.contextWindowSize,
          precedingContextUsed: request.contextBefore !== undefined,
          requestedLanguageTag: requestedTag,
          modelLanguageTag,
          languageResolution,
        },
        scoreMeaning: "softmax distribution over the requested language's catalogued script letters plus shared non-letters; not a calibrated linguistic confidence",
        sourceKind: "runtime-observation",
        provenance: [this.modelId, this.#checkpoint.manifestSha256],
      }],
      diagnostics: [
        "Eight-code-point multilingual model with token-position gates, learned language embeddings and a catalogued-language script-constrained output inventory; next-codepoint predictor, not yet a semantic or syntactic parser.",
        ...(exactTrainingTag ? [] : ["Requested locale " + requestedTag + " is not an exact training tag; predictions use the explicitly reported base-language fallback " + modelLanguageTag + "."]),
      ],
    };
  }
}

function validateCheckpoint(checkpoint: Runtime30NeuralCheckpoint): void {
  if (checkpoint.schema !== RUNTIME30_NEURAL_SCHEMA &&
      checkpoint.schema !== RUNTIME30_NEURAL_LEGACY_SCHEMA_V4) {
    throw new Error("Unsupported neural checkpoint schema.");
  }
  if (!Array.isArray(checkpoint.vocabulary) || !Array.isArray(checkpoint.languageTags) ||
      !Array.isArray(checkpoint.sourceIds) || typeof checkpoint.training !== "object" ||
      checkpoint.training === null) {
    throw new Error("Neural checkpoint integrity validation failed.");
  }
  const vocabulary = checkpoint.vocabulary;
  const languageTags = checkpoint.languageTags;
  const sourceIds = checkpoint.sourceIds;
  const embeddingSize = checkpoint.embeddingSize;
  const size = vocabulary.length * embeddingSize;
  const languageSize = languageTags.length * embeddingSize;
  const finiteArray = (values: readonly number[]): boolean => Array.isArray(values) && values.every(Number.isFinite);
  const objectiveHistory=checkpoint.training?.objectiveByEpoch;
  const validObjectiveHistory=objectiveHistory===undefined ||
    (Array.isArray(objectiveHistory) && objectiveHistory.length===checkpoint.epochs &&
      objectiveHistory.every(value=>value==="exact-softmax"||value==="importance-corrected-sampled-softmax"));
  const negativeSamplesPerExample=checkpoint.training?.negativeSamplesPerExample;
  const validNegativeSampleCount=negativeSamplesPerExample===undefined ||
    (Number.isInteger(negativeSamplesPerExample)&&negativeSamplesPerExample>=1&&
      negativeSamplesPerExample<=MAX_NEGATIVE_SAMPLES&&negativeSamplesPerExample<checkpoint.vocabulary.length);
  const outputCandidatesPerExample=checkpoint.training?.outputCandidatesPerExample;
  const validCandidateCount=outputCandidatesPerExample===undefined ||
    (Number.isInteger(outputCandidatesPerExample)&&outputCandidatesPerExample>=2&&
      outputCandidatesPerExample<=checkpoint.vocabulary.length&&
      (negativeSamplesPerExample===undefined||outputCandidatesPerExample===negativeSamplesPerExample+1));
  const parameterUpdateSummary=checkpoint.training?.parameterUpdateSummary;
  const validParameterUpdateSummary=parameterUpdateSummary===undefined || (
    parameterUpdateSummary.method==="pre-post-sgd-tensor-snapshot" &&
    Number.isSafeInteger(parameterUpdateSummary.parameterCount) && parameterUpdateSummary.parameterCount>0 &&
    Number.isSafeInteger(parameterUpdateSummary.changedParameterCount) &&
    parameterUpdateSummary.changedParameterCount>=0 &&
    parameterUpdateSummary.changedParameterCount<=parameterUpdateSummary.parameterCount &&
    Number.isFinite(parameterUpdateSummary.totalAbsoluteDelta) && parameterUpdateSummary.totalAbsoluteDelta>=0 &&
    Number.isFinite(parameterUpdateSummary.l2Delta) && parameterUpdateSummary.l2Delta>=0 &&
    Array.isArray(parameterUpdateSummary.perTensor) && parameterUpdateSummary.perTensor.length===5 &&
    parameterUpdateSummary.perTensor.every(row=>row && typeof row.tensor==="string" &&
      Number.isSafeInteger(row.parameterCount) && row.parameterCount>0 &&
      Number.isSafeInteger(row.changedParameterCount) && row.changedParameterCount>=0 &&
      row.changedParameterCount<=row.parameterCount &&
      Number.isFinite(row.totalAbsoluteDelta) && row.totalAbsoluteDelta>=0 &&
      Number.isFinite(row.l2Delta) && row.l2Delta>=0 &&
      Number.isFinite(row.maxAbsoluteDelta) && row.maxAbsoluteDelta>=0) &&
    Array.isArray(parameterUpdateSummary.perLanguage) &&
    parameterUpdateSummary.perLanguage.length===languageTags.length &&
    parameterUpdateSummary.perLanguage.every((row,index)=>row &&
      row.languageTag===languageTags[index] &&
      Number.isSafeInteger(row.parameterCount) && row.parameterCount===embeddingSize &&
      Number.isSafeInteger(row.changedParameterCount) && row.changedParameterCount>=0 &&
      row.changedParameterCount<=row.parameterCount &&
      Number.isFinite(row.totalAbsoluteDelta) && row.totalAbsoluteDelta>=0 &&
      Number.isFinite(row.l2Delta) && row.l2Delta>=0)
  );
  const initializedOnly = checkpoint.training?.initializedOnly === true;
  const initializationBaselineValid = initializedOnly &&
    checkpoint.epochs === 0 &&
    checkpoint.training.examples === 0 &&
    checkpoint.training.finalLoss === 0 &&
    Array.isArray(checkpoint.training.lossByEpoch) &&
    checkpoint.training.lossByEpoch.length === 0 &&
    validObjectiveHistory && validNegativeSampleCount && validCandidateCount &&
    validParameterUpdateSummary &&
    parameterUpdateSummary?.changedParameterCount === 0 &&
    parameterUpdateSummary.perTensor.every(row => row.changedParameterCount === 0) &&
    parameterUpdateSummary.perLanguage.every(row => row.changedParameterCount === 0);
  const trainedCheckpointValid = !initializedOnly &&
    (checkpoint.training.initializedOnly === undefined || checkpoint.training.initializedOnly === false) &&
    Number.isSafeInteger(checkpoint.training.examples) && checkpoint.training.examples > 0 &&
    Number.isInteger(checkpoint.epochs) && checkpoint.epochs > 0 &&
    Array.isArray(checkpoint.training.lossByEpoch) &&
    checkpoint.training.lossByEpoch.length === checkpoint.epochs &&
    finiteArray(checkpoint.training.lossByEpoch) &&
    checkpoint.training.lossByEpoch.every(value => value >= 0) &&
    validObjectiveHistory && validNegativeSampleCount && validCandidateCount && validParameterUpdateSummary &&
    Number.isFinite(checkpoint.training.finalLoss) && checkpoint.training.finalLoss >= 0 &&
    checkpoint.training.finalLoss === checkpoint.training.lossByEpoch[checkpoint.epochs - 1];
  const validTraining = typeof checkpoint.training === "object" && checkpoint.training !== null &&
    (checkpoint.training.initializedOnly === undefined || typeof checkpoint.training.initializedOnly === "boolean") &&
    (initializationBaselineValid || trainedCheckpointValid);
  if (typeof checkpoint.modelId !== "string" || checkpoint.modelId.length === 0 ||
      typeof checkpoint.modelVersion !== "string" || checkpoint.modelVersion.length === 0 ||
      !Number.isInteger(embeddingSize) || embeddingSize < 2 || embeddingSize > MAX_EMBEDDING_SIZE ||
      !Array.isArray(vocabulary) || vocabulary.length < 2 ||
      vocabulary[vocabulary.length - 1] !== "<unk>" || new Set(vocabulary).size !== vocabulary.length ||
      vocabulary.some(point => typeof point !== "string" || Array.from(point).length !== 1 && point !== "<unk>") ||
      !Array.isArray(languageTags) || languageTags.length === 0 ||
      languageTags.some(tag => {
        const resolution = typeof tag === "string" ? resolveLanguageTag(tag) : undefined;
        return !resolution || resolution.status !== "catalogued" || resolution.canonicalTag !== tag;
      }) ||
      new Set(languageTags).size !== languageTags.length ||
      !Array.isArray(sourceIds) || sourceIds.length === 0 ||
      sourceIds.some(id => typeof id !== "string" || id.trim().length === 0) ||
      new Set(sourceIds).size !== sourceIds.length ||
      checkpoint.contextWindowSize !== RUNTIME30_NEURAL_CONTEXT_WINDOW ||
      !Number.isSafeInteger(checkpoint.seed) ||
      !Number.isFinite(checkpoint.learningRate) || checkpoint.learningRate <= 0 || checkpoint.learningRate > 1 ||
      !validTraining ||
      !finiteArray(checkpoint.embeddings) || checkpoint.embeddings.length !== size ||
      !finiteArray(checkpoint.languageEmbeddings) || checkpoint.languageEmbeddings.length !== languageSize ||
      !finiteArray(checkpoint.positionEmbeddings) || checkpoint.positionEmbeddings.length !== checkpoint.contextWindowSize * embeddingSize ||
      !finiteArray(checkpoint.outputWeights) || checkpoint.outputWeights.length !== size ||
      !finiteArray(checkpoint.outputBias) || checkpoint.outputBias.length !== vocabulary.length ||
      !/^[a-f0-9]{64}$/iu.test(checkpoint.manifestSha256)) {
    throw new Error("Neural checkpoint integrity validation failed.");
  }
}
function isCheckpoint(value: unknown): value is Runtime30NeuralCheckpoint {
  return typeof value === "object" && value !== null &&
    [RUNTIME30_NEURAL_SCHEMA,RUNTIME30_NEURAL_LEGACY_SCHEMA_V4].includes(
      (value as { schema?: Runtime30NeuralCheckpointSchema }).schema as Runtime30NeuralCheckpointSchema
    );
}
function compareOrdinal(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

/**
 * Allocate the available character slots in proportion to each language's
 * remaining distinct-code-point inventory. Small alphabets saturate early;
 * unused capacity is redistributed instead of being stranded in fixed quotas.
 */
export function allocateRuntime30VocabularyQuotas(
  distinctCodePointsByLanguage: ReadonlyMap<string, number>,
  codePointBudget: number,
): ReadonlyMap<string, number> {
  if (!Number.isSafeInteger(codePointBudget) || codePointBudget < 0) {
    throw new Error("codePointBudget must be a non-negative safe integer.");
  }
  const inventories = [...distinctCodePointsByLanguage.entries()]
    .map(([languageTag, count]) => {
      if (typeof languageTag !== "string" || languageTag.trim().length === 0 ||
          !Number.isSafeInteger(count) || count < 0) {
        throw new Error("Language inventories require non-empty tags and non-negative integer counts.");
      }
      return { languageTag, count };
    })
    .filter(item => item.count > 0)
    .sort((a, b) => compareOrdinal(a.languageTag, b.languageTag));
  const totalDistinct = inventories.reduce((sum, item) => sum + item.count, 0);
  const budget = Math.min(codePointBudget, totalDistinct);
  if (budget < inventories.length) {
    throw new Error("Vocabulary budget must reserve at least one code point for every non-empty language.");
  }
  const quotas = new Map(inventories.map(item => [item.languageTag, 1]));
  let remaining = budget - inventories.length;
  while (remaining > 0) {
    const eligible = inventories
      .map(item => ({ ...item, capacity: item.count - (quotas.get(item.languageTag) ?? 0) }))
      .filter(item => item.capacity > 0);
    const remainingCapacity = eligible.reduce((sum, item) => sum + item.capacity, 0);
    if (remainingCapacity === 0) break;
    const allocationBudget = Math.min(remaining, remainingCapacity);
    const shares = eligible.map(item => {
      const exact = allocationBudget * item.capacity / remainingCapacity;
      const whole = Math.min(item.capacity, Math.floor(exact));
      return { ...item, whole, fraction: exact - Math.floor(exact) };
    });
    let assigned = 0;
    for (const share of shares) {
      if (share.whole > 0) {
        quotas.set(share.languageTag, (quotas.get(share.languageTag) ?? 0) + share.whole);
        assigned += share.whole;
      }
    }
    remaining -= assigned;
    if (remaining === 0) break;
    const rankedRemainders = shares
      .filter(item => item.capacity > item.whole)
      .sort((a, b) => b.fraction - a.fraction || b.capacity - a.capacity ||
        compareOrdinal(a.languageTag, b.languageTag));
    let remainderAssigned = 0;
    for (const item of rankedRemainders) {
      if (remaining === 0) break;
      quotas.set(item.languageTag, (quotas.get(item.languageTag) ?? 0) + 1);
      remaining--;
      remainderAssigned++;
    }
    if (assigned === 0 && remainderAssigned === 0) break;
  }
  return quotas;
}

export interface Runtime30NeuralEvaluationDocument {
  readonly sourceId: string;
  readonly languageTag: string;
  readonly text: string;
}
export interface Runtime30NeuralEvaluationReport {
  readonly examples: number;
  readonly meanNegativeLogLikelihood: number;
  readonly nextCodePointTop1Accuracy: number;
  /** Explicitly distinguishes a within-source interleaved holdout from independent works. */
  readonly holdoutScope: "same-source-internal" | "independent-sources";
  /** Number of distinct evaluation source IDs that also occur in the training checkpoint. */
  readonly trainingSourceOverlapCount: number;
  readonly evaluationSourceCount: number;
  readonly languagesEvaluated: number;
  /** Base languages absent from this evaluation batch; never infer coverage from a partial average. */
  readonly missingLanguages: readonly string[];
  readonly completeLanguageCoverage: boolean;
  readonly evaluationVocabularySize: number;
  readonly evaluationTask: "checkpoint-vocabulary" | "shared-vocabulary-intersection";
  readonly outputConstraint: "catalogued-language-script-letters-plus-shared-nonletters";
  readonly excludedTargetExamples: number;
  readonly perLanguage: readonly {
    readonly languageTag: string;
    readonly examples: number;
    readonly excludedTargetExamples: number;
    readonly meanNegativeLogLikelihood: number;
    readonly nextCodePointTop1Accuracy: number;
  }[];
}


export interface Runtime30NeuralVocabularyCoverageReport {
  readonly codePoints: number;
  readonly inVocabularyCodePoints: number;
  readonly unknownCodePoints: number;
  readonly codePointCoverage: number;
  readonly distinctCodePoints: number;
  readonly coveredDistinctCodePoints: number;
  readonly unknownDistinctCodePoints: number;
  readonly distinctCodePointCoverage: number;
  readonly languagesEvaluated: number;
  readonly perLanguage: readonly {
    readonly languageTag: string;
    readonly codePoints: number;
    readonly inVocabularyCodePoints: number;
    readonly unknownCodePoints: number;
    readonly codePointCoverage: number;
    readonly distinctCodePoints: number;
    readonly coveredDistinctCodePoints: number;
    readonly unknownDistinctCodePoints: number;
    readonly distinctCodePointCoverage: number;
  }[];
}

/**
 * Measure how much of a disjoint evaluation corpus is representable by the
 * trained vocabulary. This reports orthographic coverage only; it does not
 * measure linguistic understanding or semantic quality.
 */
export interface Runtime30NeuralEvaluationOptions {
  /** Independently approved source IDs reserved for evaluation, never training. */
  readonly authorizedEvaluationSourceIds?: ReadonlySet<string>;
  /** Require evaluation sources to be disjoint from every checkpoint training source. */
  readonly requireDisjointSources?: boolean;
  /**
   * Optional common output inventory for a valid pre/post comparison.
   * Every checkpoint must contain every listed token. Targets outside this
   * intersection are excluded rather than being silently mapped to different
   * model-specific <unk> classes.
   */
  readonly comparisonVocabulary?: readonly string[];
}

function resolveEvaluationSourceIds(
  checkpoint: Runtime30NeuralCheckpoint,
  options: Runtime30NeuralEvaluationOptions,
): ReadonlySet<string> {
  const training = new Set(checkpoint.sourceIds);
  if (options.authorizedEvaluationSourceIds === undefined) return training;
  const evaluation = options.authorizedEvaluationSourceIds;
  if (evaluation.size === 0) throw new Error("Evaluation requires at least one independently approved source ID.");
  if (options.requireDisjointSources !== true) {
    throw new Error("External evaluation source IDs require requireDisjointSources=true.");
  }
  for (const sourceId of evaluation) {
    if (typeof sourceId !== "string" || sourceId.trim().length === 0 || training.has(sourceId)) {
      throw new Error("Evaluation source provenance must be non-empty and disjoint from checkpoint training sources.");
    }
  }
  return evaluation;
}

export function evaluateRuntime30NeuralVocabularyCoverage(
  checkpoint: Runtime30NeuralCheckpoint,
  documents: readonly Runtime30NeuralEvaluationDocument[],
  options: Runtime30NeuralEvaluationOptions = {},
): Runtime30NeuralVocabularyCoverageReport {
  validateCheckpoint(checkpoint);
  if (!Array.isArray(documents) || documents.length === 0) {
    throw new Error("Neural vocabulary coverage requires non-empty evaluation documents.");
  }
  const approved = resolveEvaluationSourceIds(checkpoint, options);
  const vocabulary = new Set(checkpoint.vocabulary.filter(point => point !== "<unk>"));
  const perLanguage = new Map<string, {
    codePoints: number;
    inVocabularyCodePoints: number;
    distinct: Set<string>;
    covered: Set<string>;
  }>();
  for (const document of documents) {
    if (!document || !approved.has(document.sourceId)) {
      throw new Error("Vocabulary coverage blocked: source is not in the checkpoint provenance.");
    }
    if (!checkpoint.languageTags.includes(document.languageTag)) {
      throw new Error("Vocabulary coverage language is not represented by the checkpoint.");
    }
    if (typeof document.text !== "string" || document.text.length === 0) {
      throw new Error("Vocabulary coverage requires non-empty evaluation text.");
    }
    const metrics = perLanguage.get(document.languageTag) ?? {
      codePoints: 0,
      inVocabularyCodePoints: 0,
      distinct: new Set<string>(),
      covered: new Set<string>(),
    };
    for (const point of Array.from(normalizeUnicodeCanonical(document.text))) {
      metrics.codePoints++;
      metrics.distinct.add(point);
      if (vocabulary.has(point)) {
        metrics.inVocabularyCodePoints++;
        metrics.covered.add(point);
      }
    }
    perLanguage.set(document.languageTag, metrics);
  }
  const rows = [...perLanguage.entries()]
    .sort(([left], [right]) => compareOrdinal(left, right))
    .map(([languageTag, metrics]) => {
      const unknownCodePoints = metrics.codePoints - metrics.inVocabularyCodePoints;
      const unknownDistinctCodePoints = metrics.distinct.size - metrics.covered.size;
      return Object.freeze({
        languageTag,
        codePoints: metrics.codePoints,
        inVocabularyCodePoints: metrics.inVocabularyCodePoints,
        unknownCodePoints,
        codePointCoverage: metrics.codePoints === 0 ? 0 : metrics.inVocabularyCodePoints / metrics.codePoints,
        distinctCodePoints: metrics.distinct.size,
        coveredDistinctCodePoints: metrics.covered.size,
        unknownDistinctCodePoints,
        distinctCodePointCoverage: metrics.distinct.size === 0 ? 0 : metrics.covered.size / metrics.distinct.size,
      });
    });
  const codePoints = rows.reduce((sum, row) => sum + row.codePoints, 0);
  const inVocabularyCodePoints = rows.reduce((sum, row) => sum + row.inVocabularyCodePoints, 0);
  const distinct = new Set(rows.flatMap(row => {
    const language = perLanguage.get(row.languageTag);
    return language ? [...language.distinct].map(point => row.languageTag + "\\u0000" + point) : [];
  }));
  const coveredDistinct = rows.reduce((sum, row) => sum + row.coveredDistinctCodePoints, 0);
  return Object.freeze({
    codePoints,
    inVocabularyCodePoints,
    unknownCodePoints: codePoints - inVocabularyCodePoints,
    codePointCoverage: codePoints === 0 ? 0 : inVocabularyCodePoints / codePoints,
    distinctCodePoints: distinct.size,
    coveredDistinctCodePoints: coveredDistinct,
    unknownDistinctCodePoints: distinct.size - coveredDistinct,
    distinctCodePointCoverage: distinct.size === 0 ? 0 : coveredDistinct / distinct.size,
    languagesEvaluated: rows.length,
    perLanguage: Object.freeze(rows),
  });
}

/** Evaluate next-code-point prediction on a caller-supplied disjoint holdout. */
export function evaluateRuntime30NeuralModel(
  checkpoint: Runtime30NeuralCheckpoint,
  documents: readonly Runtime30NeuralEvaluationDocument[],
  options: Runtime30NeuralEvaluationOptions = {},
): Runtime30NeuralEvaluationReport {
  validateCheckpoint(checkpoint);
  if (!Array.isArray(documents) || documents.length === 0) {
    throw new Error("Neural holdout evaluation requires non-empty evaluation documents.");
  }
  const approved = resolveEvaluationSourceIds(checkpoint, options);
  const trainingSources = new Set(checkpoint.sourceIds);
  const evaluationSources = new Set<string>();
  const vocabulary=new Map(checkpoint.vocabulary.map((point,index)=>[point,index]));
  const languageIndexByTag=new Map(checkpoint.languageTags.map((tag,index)=>[tag,index]));
  const unknownIndex=checkpoint.vocabulary.length-1;
  const comparisonVocabulary=options.comparisonVocabulary;
  if(comparisonVocabulary!==undefined&&(
    !Array.isArray(comparisonVocabulary)||comparisonVocabulary.length<2||
    comparisonVocabulary[comparisonVocabulary.length-1]!=="<unk>"||
    new Set(comparisonVocabulary).size!==comparisonVocabulary.length||
    comparisonVocabulary.some((point,index)=>typeof point!=="string"||
      (point!=="<unk>"&&(Array.from(point).length!==1||!vocabulary.has(point)))||
      (point==="<unk>"&&index!==comparisonVocabulary.length-1))
  )){
    throw new Error("Comparison vocabulary must be a unique checkpoint-supported code-point inventory ending in <unk>.");
  }
  const evaluationVocabulary=comparisonVocabulary??checkpoint.vocabulary;
  const evaluationVocabularyIndex=new Map(evaluationVocabulary.map((point,index)=>[point,index]));
  const evaluationCheckpointTokenIndices=evaluationVocabulary.map(point=>vocabulary.get(point)??unknownIndex);
  const outputTokenIndicesByLanguage=new Map(checkpoint.languageTags.map(tag=>[
    tag,resolveRuntime30NeuralOutputTokenIndices(evaluationVocabulary,tag)
  ]));
  const outputTokenPositionsByLanguage=new Map([...outputTokenIndicesByLanguage].map(([tag,indices])=>{
    const positions=new Int32Array(evaluationVocabulary.length);
    positions.fill(-1);
    indices.forEach((tokenIndex,position)=>{positions[tokenIndex]=position;});
    return [tag,positions] as const;
  }));
  const embeddingSize=checkpoint.embeddingSize;
  const vocabularySize=evaluationVocabulary.length;
  const sharedVocabulary=comparisonVocabulary!==undefined;
  // Reuse scratch storage across every held-out position. The prior implementation
  // allocated a context slice, hidden vector and full-vocabulary logits vector per
  // character; long multi-language evaluations caused avoidable allocation/GC churn.
  // Every entry is overwritten before use, so this does not couple examples.
  const hidden=new Float64Array(embeddingSize);
  const logits=new Float64Array(vocabularySize);
  const perLanguage=new Map<string,{examples:number;loss:number;correct:number;excludedTargetExamples:number}>();
  for(const document of documents){
    if (!document || typeof document.sourceId !== "string" || document.sourceId.trim().length === 0 ||
        typeof document.languageTag !== "string" || typeof document.text !== "string" || document.text.length === 0) {
      throw new Error("Neural holdout documents require a source ID, exact language tag and non-empty text.");
    }
    if(!approved.has(document.sourceId))throw new Error("Evaluation blocked: source is not in the checkpoint provenance.");
    const languageIndex=languageIndexByTag.get(document.languageTag);
    if(languageIndex===undefined)throw new Error("Evaluation language is not represented by the checkpoint.");
    const outputTokenIndices=outputTokenIndicesByLanguage.get(document.languageTag);
    const outputTokenPositions=outputTokenPositionsByLanguage.get(document.languageTag);
    if(!outputTokenIndices||!outputTokenPositions)throw new Error("Evaluation has no language-specific script output inventory.");
    evaluationSources.add(document.sourceId);
    const points=Array.from(normalizeUnicodeCanonical(document.text));
    if(points.length<2)continue;
    const metrics=perLanguage.get(document.languageTag)??{examples:0,loss:0,correct:0,excludedTargetExamples:0};
    const languageOffset=languageIndex*embeddingSize;
    for(let position=1;position<points.length;position++){
      const contextStart=Math.max(0,position-checkpoint.contextWindowSize);
      const contextLength=position-contextStart;
      const contextScale=1/contextLength;
      for(let dimension=0;dimension<embeddingSize;dimension++){
        let activation=checkpoint.languageEmbeddings[languageOffset+dimension]??0;
        for(let contextIndex=0;contextIndex<contextLength;contextIndex++){
          const point=points[contextStart+contextIndex]??"";
          const evaluationInputIndex=evaluationVocabularyIndex.get(point);
          const input=evaluationInputIndex!==undefined&&
            (outputTokenPositions[evaluationInputIndex]??-1)>=0
              ?(vocabulary.get(point)??unknownIndex)
              :unknownIndex;
          const distance=contextLength-1-contextIndex;
          activation+=combineRuntime30TokenAndPositionEmbedding(
            checkpoint.schema,
            checkpoint.embeddings[input*embeddingSize+dimension]??0,
            checkpoint.positionEmbeddings[distance*embeddingSize+dimension]??0,
          )*contextScale;
        }
        hidden[dimension]=Math.tanh(activation);
      }
      const targetPoint=points[position]??"";
      const mappedTargetIndex=sharedVocabulary
        ?evaluationVocabularyIndex.get(targetPoint)
        :(evaluationVocabularyIndex.get(targetPoint)??vocabularySize-1);
      if(mappedTargetIndex===undefined){
        metrics.excludedTargetExamples++;
        continue;
      }
      let targetCandidateIndex=outputTokenPositions[mappedTargetIndex]??-1;
      if(targetCandidateIndex<0)targetCandidateIndex=outputTokenPositions[vocabularySize-1]??-1;
      if(targetCandidateIndex<0)throw new Error("Holdout target cannot be mapped to the language-specific unknown-token class.");
      let maximum=Number.NEGATIVE_INFINITY,bestCandidateIndex=0;
      for(let candidate=0;candidate<outputTokenIndices.length;candidate++){
        const tokenIndex=outputTokenIndices[candidate]??vocabularySize-1;
        const checkpointToken=evaluationCheckpointTokenIndices[tokenIndex]??unknownIndex;
        let value=checkpoint.outputBias[checkpointToken]??0;
        for(let dimension=0;dimension<embeddingSize;dimension++)
          value+=(checkpoint.outputWeights[checkpointToken*embeddingSize+dimension]??0)*(hidden[dimension]??0);
        logits[candidate]=value;
        if(value>maximum){maximum=value;bestCandidateIndex=candidate;}
      }
      let denominator=0;
      for(let candidate=0;candidate<outputTokenIndices.length;candidate++){
        const probability=Math.exp((logits[candidate]??0)-maximum);
        logits[candidate]=probability;
        denominator+=probability;
      }
      metrics.loss-=Math.log(Math.max(Number.EPSILON,(logits[targetCandidateIndex]??0)/denominator));
      if(bestCandidateIndex===targetCandidateIndex)metrics.correct++;
      metrics.examples++;
    }
    perLanguage.set(document.languageTag,metrics);
  }
  const rows=[...perLanguage.entries()].sort(([a],[b])=>compareOrdinal(a,b)).map(([languageTag,metrics])=>({
    languageTag,examples:metrics.examples,excludedTargetExamples:metrics.excludedTargetExamples,
    meanNegativeLogLikelihood:metrics.examples>0?metrics.loss/metrics.examples:0,
    nextCodePointTop1Accuracy:metrics.examples>0?metrics.correct/metrics.examples:0,
  }));
  const examples=rows.reduce((sum,row)=>sum+row.examples,0);
  const excludedTargetExamples=rows.reduce((sum,row)=>sum+row.excludedTargetExamples,0);
  const totalLoss=rows.reduce((sum,row)=>sum+row.meanNegativeLogLikelihood*row.examples,0);
  const totalCorrect=rows.reduce((sum,row)=>sum+row.nextCodePointTop1Accuracy*row.examples,0);
  if(examples===0)throw new Error("Neural holdout evaluation requires at least one next-code-point example.");
  const evaluatedLanguages=new Set(rows.filter(row=>row.examples>0).map(row=>row.languageTag));
  const missingLanguages=LANGUAGE_CATALOG.map(language=>language.tag).filter(languageTag=>!evaluatedLanguages.has(languageTag)).sort(compareOrdinal);
  return Object.freeze({
    examples,meanNegativeLogLikelihood:totalLoss/examples,
    nextCodePointTop1Accuracy:totalCorrect/examples,
    holdoutScope: options.authorizedEvaluationSourceIds === undefined
      ? "same-source-internal" : "independent-sources",
    trainingSourceOverlapCount: [...evaluationSources].filter(sourceId => trainingSources.has(sourceId)).length,
    evaluationSourceCount: evaluationSources.size,
    languagesEvaluated:evaluatedLanguages.size,
    missingLanguages:Object.freeze(missingLanguages),
    completeLanguageCoverage:missingLanguages.length===0,
    evaluationVocabularySize:vocabularySize,
    evaluationTask:sharedVocabulary?"shared-vocabulary-intersection":"checkpoint-vocabulary",
    outputConstraint:"catalogued-language-script-letters-plus-shared-nonletters",
    excludedTargetExamples,
    perLanguage:Object.freeze(rows),
  });
}
