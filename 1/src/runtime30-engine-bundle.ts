import type {
  Runtime30EngineBundle,
  Runtime30EngineRequest,
  Runtime30EngineResponse,
  Runtime30NeuralEngine as Runtime30NeuralEngineContract,
} from "./language-engine-contracts.js";
import { LANGUAGE_CATALOG, resolveLanguageTag } from "./language-catalog.js";
import {
  combineApprovedLanguageSemanticContextEntries,
  loadApprovedLanguageSemanticContextFromPackage,
  type LanguageSemanticContextEntry,
  type LanguageSemanticContextPackageAssetInput,
} from "./language-semantic-context.js";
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


export interface Runtime30SemanticContextPackageInput {
  readonly languageTag: string;
  readonly manifest: unknown;
  readonly assets: readonly LanguageSemanticContextPackageAssetInput[];
}

export interface Runtime30SemanticContextResourceIntegrity {
  readonly languageTag: string;
  readonly packageId: string;
  readonly resourceId: string;
  readonly sha256: string;
  readonly byteLength: number;
}

export type Runtime30SemanticContextPackageSetResult =
  | {
      readonly status: "loaded";
      readonly languageCount: 30;
      readonly entryCount: number;
      readonly languageTags: readonly string[];
      readonly entries: readonly LanguageSemanticContextEntry[];
      readonly resourceIntegrity: readonly Runtime30SemanticContextResourceIntegrity[];
    }
  | {
      readonly status: "unavailable" | "rejected";
      readonly error: { readonly code: string; readonly message: string };
      readonly missingLanguages?: readonly string[];
    };

/**
 * Verifies and combines one exact-locale semantic-context package for each
 * canonical base language. A partial package set is never presented as
 * complete 30-language semantic coverage.
 */
export async function loadRuntime30ApprovedSemanticContextPackages(
  packages: readonly Runtime30SemanticContextPackageInput[]
): Promise<Runtime30SemanticContextPackageSetResult> {
  if (!Array.isArray(packages)) {
    return Object.freeze({
      status: "rejected",
      error: Object.freeze({
        code: "RUNTIME30_SEMANTIC_CONTEXT_PACKAGE_SET_INVALID",
        message: "Semantic-context packages must be supplied as an array."
      })
    });
  }

  const expectedTags = new Set(LANGUAGE_CATALOG.map(language => language.tag));
  const byLanguage = new Map<string, Runtime30SemanticContextPackageInput>();
  for (const item of packages) {
    if (item === null || typeof item !== "object" ||
        typeof item.languageTag !== "string" ||
        !expectedTags.has(item.languageTag)) {
      return Object.freeze({
        status: "rejected",
        error: Object.freeze({
          code: "RUNTIME30_SEMANTIC_CONTEXT_LANGUAGE_UNSUPPORTED",
          message: "Every semantic-context package must target one exact canonical RUNTIME-30 base language."
        })
      });
    }
    const resolution = resolveLanguageTag(item.languageTag);
    if (resolution.status !== "catalogued" || resolution.canonicalTag !== item.languageTag ||
        resolution.baseLanguage !== item.languageTag || byLanguage.has(item.languageTag)) {
      return Object.freeze({
        status: "rejected",
        error: Object.freeze({
          code: "RUNTIME30_SEMANTIC_CONTEXT_LANGUAGE_DUPLICATE_OR_NONCANONICAL",
          message: "Semantic-context package language tags must be unique canonical base-language tags."
        })
      });
    }
    byLanguage.set(item.languageTag, item);
  }

  const missingLanguages = LANGUAGE_CATALOG
    .map(language => language.tag)
    .filter(languageTag => !byLanguage.has(languageTag));
  if (missingLanguages.length > 0) {
    return Object.freeze({
      status: "unavailable",
      missingLanguages: Object.freeze(missingLanguages),
      error: Object.freeze({
        code: "RUNTIME30_SEMANTIC_CONTEXT_LANGUAGE_COVERAGE_INCOMPLETE",
        message: "Semantic-context resources are missing for one or more of the 30 base languages."
      })
    });
  }

  const loadedPackages = await Promise.all(LANGUAGE_CATALOG.map(async language => ({
    languageTag: language.tag,
    result: await loadApprovedLanguageSemanticContextFromPackage(byLanguage.get(language.tag)!)
  })));
  const failed = loadedPackages.find(item => item.result.status !== "loaded");
  if (failed !== undefined && failed.result.status !== "loaded") {
    return Object.freeze({
      status: failed.result.status === "rejected" ? "rejected" : "unavailable",
      error: Object.freeze({
        code: failed.result.error.code,
        message: "Semantic-context package for " + failed.languageTag + " did not pass approval, locale or integrity verification."
      })
    });
  }

  const collections = loadedPackages.map(item => {
    const result = item.result;
    if (result.status !== "loaded") return Object.freeze([]) as readonly LanguageSemanticContextEntry[];
    return result.entries;
  });
  const entries = combineApprovedLanguageSemanticContextEntries(collections);
  if (entries === null) {
    return Object.freeze({
      status: "rejected",
      error: Object.freeze({
        code: "RUNTIME30_SEMANTIC_CONTEXT_COMBINATION_FAILED",
        message: "Verified semantic-context collections could not be combined without duplicate or invalid entry identities."
      })
    });
  }

  const resourceIntegrity = loadedPackages.flatMap(item => {
    const result = item.result;
    if (result.status !== "loaded") return [];
    return result.resourceIntegrity.map(resource => Object.freeze({
      languageTag: item.languageTag,
      packageId: result.packageId,
      resourceId: resource.resourceId,
      sha256: resource.sha256,
      byteLength: resource.byteLength
    }));
  });
  return Object.freeze({
    status: "loaded",
    languageCount: 30,
    entryCount: entries.length,
    languageTags: Object.freeze(LANGUAGE_CATALOG.map(language => language.tag)),
    entries,
    resourceIntegrity: Object.freeze(resourceIntegrity)
  });
}

export type Runtime30EngineBundleWithSemanticContextPackagesResult =
  | {
      readonly status: "ready";
      readonly bundle: Runtime30EngineBundle;
      readonly semanticContextLanguageCount: 30;
      readonly semanticContextEntryCount: number;
      readonly semanticContextResourceIntegrity: readonly Runtime30SemanticContextResourceIntegrity[];
    }
  | {
      readonly status: "unavailable" | "rejected";
      readonly error: { readonly code: string; readonly message: string };
      readonly missingLanguages?: readonly string[];
    };

/** Creates all three engines only after the complete semantic-context package set passes verification. */
export async function createRuntime30EngineBundleWithSemanticContextPackages(
  options: Runtime30EngineBundleOptions & {
    readonly semanticContextPackages: readonly Runtime30SemanticContextPackageInput[];
  }
): Promise<Runtime30EngineBundleWithSemanticContextPackagesResult> {
  const { semanticContextPackages, ...bundleOptions } = options;
  const loaded = await loadRuntime30ApprovedSemanticContextPackages(semanticContextPackages);
  if (loaded.status !== "loaded") return loaded;
  if (bundleOptions.specialist?.resources?.approvedSemanticContextEntries !== undefined) {
    return Object.freeze({
      status: "rejected",
      error: Object.freeze({
        code: "RUNTIME30_SEMANTIC_CONTEXT_RESOURCES_ALREADY_CONFIGURED",
        message: "Supply semantic-context packages or preloaded semantic entries, not both."
      })
    });
  }
  const specialist = {
    ...bundleOptions.specialist,
    resources: {
      ...bundleOptions.specialist?.resources,
      approvedSemanticContextEntries: loaded.entries
    }
  };
  return Object.freeze({
    status: "ready",
    bundle: createRuntime30EngineBundle({ ...bundleOptions, specialist }),
    semanticContextLanguageCount: loaded.languageCount,
    semanticContextEntryCount: loaded.entryCount,
    semanticContextResourceIntegrity: loaded.resourceIntegrity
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
  readonly #base: Runtime30NeuralEngine;
  readonly #regional: Runtime30NeuralEngine | undefined;
  readonly #regionalTags: ReadonlySet<string>;

  constructor(options: {
    readonly base: Runtime30NeuralEngine;
    readonly regional?: Runtime30NeuralEngine;
  }) {
    this.#base = options.base;
    this.#regional = options.regional;
    this.#regionalTags = new Set(options.regional?.languageTags ?? []);
    this.modelId = options.regional
      ? options.base.modelId + "+exact-locale"
      : options.base.modelId;
    this.modelVersion = options.regional
      ? options.base.modelVersion + "+exact-locale-router"
      : options.base.modelVersion;
  }

  async analyze(request: Runtime30EngineRequest, signal?: AbortSignal): Promise<Runtime30EngineResponse> {
    const resolution = resolveLanguageTag(request.languageTag);
    if (this.#regional && resolution.status === "catalogued" &&
        resolution.canonicalTag === request.languageTag &&
        this.#regionalTags.has(request.languageTag)) {
      return this.#regional.analyze(request, signal);
    }
    return this.#base.analyze(request, signal);
  }
}
