import type {
  Runtime30EngineBundle,
  Runtime30EngineRequest,
  Runtime30EngineResponse,
  Runtime30NeuralEngine as Runtime30NeuralEngineContract,
} from "./language-engine-contracts.js";
import { resolveLanguageTag } from "./language-catalog.js";
import type { Runtime30SpecialistCorpusTrainingResult } from "./runtime30-specialist-corpus-training.js";
import {
  Runtime30NeuralEngine,
  type Runtime30NeuralCheckpoint,
} from "./runtime30-neural-engine.js";
import {
  Runtime30CharacterNgramStatisticalEngine,
  type Runtime30StatisticalProfileEngineOptions,
} from "./runtime30-statistical-engine.js";
import {
  Runtime30LanguageDocumentSpecialistEngine,
  type Runtime30LanguageSpecialistEngineOptions,
} from "./runtime30-language-specialist-engine.js";

export interface Runtime30EngineBundleOptions {
  readonly statistical: Runtime30StatisticalProfileEngineOptions;
  readonly neuralCheckpoint: Runtime30NeuralCheckpoint;
  /** Optional exact-locale checkpoint trained only from catalogued locale-specific sources. */
  readonly variantNeuralCheckpoint?: Runtime30NeuralCheckpoint;
  readonly specialist?: Runtime30LanguageSpecialistEngineOptions;
  readonly neuralTopK?: number;
  /** Optional private self-supervised specialist profile produced by the authorized training pipeline. */
  readonly specialistCorpusPretraining?: Runtime30SpecialistCorpusTrainingResult;
  /** SHA-256 of the private specialist checkpoint, supplied by its verified loader. */
  readonly specialistCorpusPretrainingSha256?: string;
}

/** Construct the three first-party engines from private, already verified assets. */
export function createRuntime30EngineBundle(options: Runtime30EngineBundleOptions): Runtime30EngineBundle {
  return Object.freeze({
    statistical: new Runtime30CharacterNgramStatisticalEngine(options.statistical),
    neural: new Runtime30NeuralCheckpointRouter({
      base: new Runtime30NeuralEngine({
        checkpoint: options.neuralCheckpoint,
        ...(options.neuralTopK === undefined ? {} : {topK:options.neuralTopK}),
      }),
      ...(options.variantNeuralCheckpoint === undefined ? {} : {
        regional: new Runtime30NeuralEngine({
          checkpoint: options.variantNeuralCheckpoint,
          ...(options.neuralTopK === undefined ? {} : {topK:options.neuralTopK}),
        }),
      }),
    }),
    linguisticSpecialist: new Runtime30LanguageDocumentSpecialistEngine({
      ...options.specialist,
      ...(options.specialistCorpusPretraining === undefined ? {} : {corpusPretraining:options.specialistCorpusPretraining}),
      ...(options.specialistCorpusPretrainingSha256 === undefined ? {} : {corpusPretrainingSha256:options.specialistCorpusPretrainingSha256}),
    }),
  });
}


/**
 * Prefer a separately trained exact-locale model when the request tag is
 * canonical and present in that checkpoint. Otherwise delegate to the base
 * 30-language model, which reports its base-language fallback explicitly.
 */
class Runtime30NeuralCheckpointRouter implements Runtime30NeuralEngineContract {
  readonly kind = "neural" as const;
  readonly modelId: string;
  readonly modelVersion: string;
  readonly #base: Runtime30NeuralEngineContract;
  readonly #regional?: Runtime30NeuralEngineContract;
  readonly #regionalTags: ReadonlySet<string>;

  constructor(options: {
    readonly base: Runtime30NeuralEngineContract;
    readonly regional?: Runtime30NeuralEngineContract;
  }) {
    this.#base = options.base;
    this.#regional = options.regional;
    this.#regionalTags = new Set(options.regional
      ? (options.regional as Runtime30NeuralEngine).modelId ? [] : []
      : []);
    this.modelId = options.regional
      ? options.base.modelId + "+exact-locale"
      : options.base.modelId;
    this.modelVersion = options.regional
      ? options.base.modelVersion + "+exact-locale-router"
      : options.base.modelVersion;
  }

  async analyze(request: Runtime30EngineRequest): Promise<Runtime30EngineResponse> {
    const resolution = resolveLanguageTag(request.languageTag);
    if (this.#regional && resolution.status === "catalogued" &&
        resolution.canonicalTag === request.languageTag &&
        this.#regionalTags.has(request.languageTag)) {
      return this.#regional.analyze(request);
    }
    return this.#base.analyze(request);
  }
}
