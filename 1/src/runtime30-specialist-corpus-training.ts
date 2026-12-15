/**
 * RUNTIME-30 specialist self-supervised corpus pretraining.
 *
 * Learns privacy-preserving distributional signals for every specialist layer
 * from the same approved training sequences used by the statistical/neural
 * trainers. These are corpus-derived hypotheses, NOT reviewed linguistic
 * annotations and MUST NOT be promoted to production parses without review.
 */
import { Sha256 } from "./sha256.js";
import { normalizeUnicodeCanonical } from "./unicode-canonical-normalization.js";
import { resolveLanguageTag } from "./language-catalog.js";
import { segmentExtendedGraphemes } from "./unicode-grapheme-segmentation.js";

export const RUNTIME30_SPECIALIST_CORPUS_SCHEMA = "runtime30-specialist-corpus-pretraining/1.10.0" as const;

export const RUNTIME30_SPECIALIST_TRAINING_LAYERS = [
  "morphology",
  "syntax",
  "grammatical-relations",
  "semantics",
  "semantic-relations",
  "pragmatics",
  "cultural-pragmatics",
  "idioms",
  "ambiguity"
] as const;

export type Runtime30SpecialistTrainingLayer = typeof RUNTIME30_SPECIALIST_TRAINING_LAYERS[number];

export interface Runtime30SpecialistTrainingDocument {
  readonly sourceId: string;
  readonly languageTag: string;
  readonly text: string;
}

export interface Runtime30SpecialistFeature {
  readonly keyHash: string;
  readonly occurrences: number;
  readonly documentSupport: number;
  /** Distinct authorized source works containing this exact feature. */
  readonly sourceSupport: number;
}

export interface Runtime30SpecialistLayerTrainingSummary {
  readonly observations: number;
  /** Distinct features aggregated in memory; this is capped and may be incomplete when featureCapacityReached is true. */
  readonly distinctFeatureCount: number;
  /** Features retained in the compact checkpoint after ranking (at most 256). */
  readonly retainedFeatureCount: number;
  /** Features held in the bounded in-memory map before checkpoint ranking (at most 20,000). */
  readonly storedFeatureCount: number;
  /** True when the per-layer feature budget omitted new feature observations. */
  readonly featureCapacityReached: boolean;
  /** Number of observations omitted after the bounded feature map reached capacity. */
  readonly truncatedFeatureObservations: number;
  /** Morphology-only count of observed subword n-grams/boundary candidates before feature-cap truncation. */
  readonly subwordObservations: number;
  /** Distinct subword features retained in the bounded in-memory map; literals are never serialized. */
  readonly storedSubwordFeatureCount: number;
  /** Distinct subword hashes that survived compact checkpoint ranking. */
  readonly retainedSubwordFeatureCount: number;
  readonly features: readonly Runtime30SpecialistFeature[];
}

export interface Runtime30SpecialistLanguageTrainingSummary {
  readonly languageTag: string;
  readonly sourceCount: number;
  readonly documentCount: number;
  readonly codePointCount: number;
  readonly tokenCount: number;
  readonly tokenizationStrategy: "project-deterministic-grapheme-character-ngrams" | "project-deterministic-grapheme-letter-number-runs";
  readonly sentenceCount: number;
  readonly layers: Readonly<Record<Runtime30SpecialistTrainingLayer, Runtime30SpecialistLayerTrainingSummary>>;
}

export interface Runtime30SpecialistCorpusTrainingResult {
  readonly schema: typeof RUNTIME30_SPECIALIST_CORPUS_SCHEMA;
  readonly trainingMode: "self-supervised-distributional-pretraining";
  readonly languagesTrained: number;
  readonly documentsTrained: number;
  readonly layersTrained: readonly Runtime30SpecialistTrainingLayer[];
  readonly languages: readonly Runtime30SpecialistLanguageTrainingSummary[];
  readonly privacy: {
    readonly rawTextStored: false;
    readonly literalFeaturesStored: false;
    readonly featureKeysHashed: true;
    readonly outputMustRemainPrivate: true;
  };
  readonly limitations: readonly string[];
}

interface MutableFeature {
  count: number;
  documents: Set<string>;
  sources: Set<string>;
}
interface MutableLayer {
  observations: number;
  truncatedFeatureObservations: number;
  featureCapacityReached: boolean;
  subwordObservations: number;
  subwordFeatures: Set<string>;
  features: Map<string, MutableFeature>;
}
interface MutableLanguage {
  languageTag: string;
  sources: Set<string>;
  documents: Set<string>;
  codePointCount: number;
  tokenCount: number;
  tokenizationStrategy: Runtime30SpecialistLanguageTrainingSummary["tokenizationStrategy"];
  sentenceCount: number;
  layers: Record<Runtime30SpecialistTrainingLayer, MutableLayer>;
}

const MAX_FEATURES_PER_LAYER_LANGUAGE = 20_000;
// Semantic co-occurrence is bounded to nearby context; whole-sentence pairing adds noisy associations.
const SEMANTIC_CONTEXT_WINDOW_TOKENS = 4;
const RETAINED_FEATURES_PER_LAYER_LANGUAGE = 256;
// Training must be reproducible across host ICU/CLDR versions; never use Intl.Segmenter here.

const FEATURE_ENCODER = new TextEncoder();

function hashFeature(value: string): string {
  // SHA-256 keeps serialized feature keys fixed-width and avoids the practical
  // collision rate of the previous 32-bit FNV index. Literal keys stay in
  // transient memory only and are never returned in the training artifact.
  return new Sha256().update(FEATURE_ENCODER.encode(value)).digestHex();
}

function createLayer(): MutableLayer {
  return { observations: 0, truncatedFeatureObservations: 0, featureCapacityReached: false, subwordObservations: 0, subwordFeatures: new Set(), features: new Map() };
}

function tokenizationStrategy(languageTag: string): Runtime30SpecialistLanguageTrainingSummary["tokenizationStrategy"] {
  const base = languageTag.split("-")[0] ?? "";
  return ["zh", "ja", "th"].includes(base)
    ? "project-deterministic-grapheme-character-ngrams"
    : "project-deterministic-grapheme-letter-number-runs";
}

function createLanguage(languageTag: string): MutableLanguage {
  return {
    languageTag,
    sources: new Set(),
    documents: new Set(),
    codePointCount: 0,
    tokenCount: 0,
    tokenizationStrategy: tokenizationStrategy(languageTag),
    sentenceCount: 0,
    layers: {
      morphology: createLayer(),
      syntax: createLayer(),
      "grammatical-relations": createLayer(),
      semantics: createLayer(),
      "semantic-relations": createLayer(),
      pragmatics: createLayer(),
      "cultural-pragmatics": createLayer(),
      idioms: createLayer(),
      ambiguity: createLayer()
    }
  };
}

function observe(language: MutableLanguage, layerName: Runtime30SpecialistTrainingLayer,
  feature: string, documentId: string, sourceId: string): void {
  const layer = language.layers[layerName];
  layer.observations++;
  const isSubwordFeature = layerName === "morphology" && feature.startsWith("subword:");
  if (isSubwordFeature) layer.subwordObservations++;
  // Aggregate by the exact transient feature string so hash collisions can
  // never merge distinct observations. Only the SHA-256 digest is serialized.
  let item = layer.features.get(feature);
  if (!item) {
    if (layer.features.size >= MAX_FEATURES_PER_LAYER_LANGUAGE) {
      layer.featureCapacityReached = true;
      layer.truncatedFeatureObservations++;
      return;
    }
    item = { count: 0, documents: new Set(), sources: new Set() };
    layer.features.set(feature, item);
  }
  if (isSubwordFeature) layer.subwordFeatures.add(feature);
  item.count++;
  item.documents.add(documentId);
  item.sources.add(sourceId);
}

function countUnicodeCodePoints(text: string): number {
  let count = 0;
  for (const _codePoint of text) count++;
  return count;
}

function splitGraphemes(text: string): string[] {
  // Use the project's pinned UAX #29 / Unicode 18.0.0 segmenter so Indic
  // conjuncts, Hangul syllable sequences, combining marks and ZWJ sequences
  // remain indivisible training units. The text is already NFC-normalized.
  const maxClusters = countUnicodeCodePoints(text);
  const segmentation = segmentExtendedGraphemes(text, maxClusters);
  if (segmentation === null) {
    throw new TypeError("Specialist pretraining requires well-formed UTF-16 text.");
  }
  const boundaries = segmentation.boundariesUtf16;
  const clusters: string[] = [];
  for (let index = 1; index < boundaries.length; index++) {
    clusters.push(text.slice(boundaries[index - 1] ?? 0, boundaries[index] ?? 0));
  }
  return clusters;
}

function tokenize(text: string, languageTag: string): string[] {
  // Pin canonical Unicode normalization to the project's UCD 18.0.0 tables.
  // Native String.normalize() can vary with the host Unicode implementation;
  // corpus-derived feature hashes must remain stable across runner versions.
  const canonicalText = normalizeUnicodeCanonical(text, "NFC");
  const clusters = splitGraphemes(canonicalText);
  const base = languageTag.split("-")[0] ?? "";
  if (["zh", "ja", "th"].includes(base)) {
    // Deterministic overlapping grapheme bigrams for scripts without reliable
    // whitespace word boundaries. These are context units, NOT lexical words.
    const runs: string[][] = [];
    let run: string[] = [];
    for (const cluster of clusters) {
      if (/[\p{L}\p{N}]/u.test(cluster)) {
        run.push(cluster);
      } else if (run.length > 0) {
        runs.push(run);
        run = [];
      }
    }
    if (run.length > 0) runs.push(run);
    const tokens: string[] = [];
    for (const units of runs) {
      if (units.length === 1) {
        tokens.push(units[0] ?? "");
        continue;
      }
      for (let index = 0; index + 1 < units.length; index++) {
        tokens.push((units[index] ?? "") + (units[index + 1] ?? ""));
      }
    }
    return tokens;
  }
  // Deterministic Unicode letter/grapheme/number runs. This is a training
  // heuristic, not a reviewed word tokenizer or morphological analyzer.
  const tokens: string[] = [];
  let run = "";
  for (const cluster of clusters) {
    if (/[\p{L}\p{N}]/u.test(cluster)) {
      run += cluster;
    } else if (run.length > 0) {
      tokens.push(run);
      run = "";
    }
  }
  if (run.length > 0) tokens.push(run);
  return tokens;
}

function splitSentences(text: string, _languageTag: string): string[] {
  // Stable project-owned boundary heuristic. Host ICU/CLDR versions must not
  // change sentence boundaries or the resulting private training checkpoint.
  return text.split(/(?<=[.!?。！？؟।॥])(?:\s+|(?=[\p{L}\p{M}\p{N}]))/u)
    .map(value => value.trim()).filter(Boolean);
}

function compareOrdinal(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

const MORPHOLOGY_RELATION_WINDOW_TOKENS = 6;
const MORPHOLOGY_MIN_SHARED_GRAPHEMES = 3;

/**
 * Learn recurring surface-form families from nearby words in approved text.
 * These are unlabelled hypotheses: a shared prefix/suffix does not prove a
 * lemma, inflection, derivation or grammatical function. The same extractor
 * runs during inference so identical family observations can be hash-matched.
 */
function observeMorphologicalFamilyRelations(
  tokens: readonly string[],
  language: MutableLanguage,
  documentId: string,
  sourceId: string
): void {
  const graphemes = new Map<string, readonly string[]>();
  const pointsFor = (token: string): readonly string[] => {
    let points = graphemes.get(token);
    if (points === undefined) {
      points = splitGraphemes(token);
      graphemes.set(token, points);
    }
    return points;
  };
  const observed = new Set<string>();
  for (let left = 0; left < tokens.length; left++) {
    const leftToken = tokens[left] ?? "";
    if (!leftToken) continue;
    const leftPoints = pointsFor(leftToken);
    for (let right = left + 1; right < Math.min(tokens.length, left + MORPHOLOGY_RELATION_WINDOW_TOKENS + 1); right++) {
      const rightToken = tokens[right] ?? "";
      if (!rightToken || rightToken === leftToken) continue;
      const rightPoints = pointsFor(rightToken);
      const minimumLength = Math.min(leftPoints.length, rightPoints.length);
      if (minimumLength < MORPHOLOGY_MIN_SHARED_GRAPHEMES) continue;
      const requiredSharedLength = Math.max(
        MORPHOLOGY_MIN_SHARED_GRAPHEMES,
        Math.ceil(minimumLength * 0.5)
      );

      let sharedPrefixLength = 0;
      while (sharedPrefixLength < minimumLength &&
        leftPoints[sharedPrefixLength] === rightPoints[sharedPrefixLength]) {
        sharedPrefixLength++;
      }
      if (sharedPrefixLength >= requiredSharedLength) {
        const sharedPrefix = leftPoints.slice(0, sharedPrefixLength).join("");
        const tails = [
          leftPoints.slice(sharedPrefixLength).join(""),
          rightPoints.slice(sharedPrefixLength).join("")
        ].sort(compareOrdinal);
        const feature = "subword:family-prefix:" + sharedPrefix + ":" + tails.join("|");
        if (!observed.has(feature)) {
          observed.add(feature);
          observe(language, "morphology", feature, documentId, sourceId);
        }
      }

      let sharedSuffixLength = 0;
      while (sharedSuffixLength < minimumLength &&
        leftPoints[leftPoints.length - 1 - sharedSuffixLength] ===
          rightPoints[rightPoints.length - 1 - sharedSuffixLength]) {
        sharedSuffixLength++;
      }
      if (sharedSuffixLength >= requiredSharedLength) {
        const sharedSuffix = leftPoints.slice(leftPoints.length - sharedSuffixLength).join("");
        const heads = [
          leftPoints.slice(0, leftPoints.length - sharedSuffixLength).join(""),
          rightPoints.slice(0, rightPoints.length - sharedSuffixLength).join("")
        ].sort(compareOrdinal);
        const feature = "subword:family-suffix:" + sharedSuffix + ":" + heads.join("|");
        if (!observed.has(feature)) {
          observed.add(feature);
          observe(language, "morphology", feature, documentId, sourceId);
        }
      }
    }
  }
}

function layerSummary(layer: MutableLayer): Runtime30SpecialistLayerTrainingSummary {
  const rankedFeatures = [...layer.features.entries()]
    .map(([literalFeature, item]) => ({
      literalFeature,
      keyHash: hashFeature(literalFeature),
      isSubwordFeature: layer.subwordFeatures.has(literalFeature),
      occurrences: item.count,
      documentSupport: item.documents.size,
      sourceSupport: item.sources.size
    }))
    // Prefer exact features replicated across independent authorized source IDs
    // first, then across split documents, then by frequency. Document support
    // alone can be inflated by splitting one source work into many segments.
    .sort((left, right) =>
      right.sourceSupport - left.sourceSupport ||
      right.documentSupport - left.documentSupport ||
      right.occurrences - left.occurrences ||
      compareOrdinal(left.keyHash, right.keyHash)
    )
    .slice(0, RETAINED_FEATURES_PER_LAYER_LANGUAGE);
  const features = rankedFeatures.map(({literalFeature: _literalFeature, isSubwordFeature: _isSubwordFeature, ...item}) => item);
  return Object.freeze({
    observations: layer.observations,
    distinctFeatureCount: layer.features.size,
    retainedFeatureCount: features.length,
    storedFeatureCount: layer.features.size,
    featureCapacityReached: layer.featureCapacityReached,
    truncatedFeatureObservations: layer.truncatedFeatureObservations,
    subwordObservations: layer.subwordObservations,
    storedSubwordFeatureCount: layer.subwordFeatures.size,
    retainedSubwordFeatureCount: rankedFeatures.filter(item => item.isSubwordFeature).length,
    features: Object.freeze(features.map(item => Object.freeze(item)))
  });
}

/**
 * All nine specialist learning objectives are updated during one traversal
 * of the same approved, training-only documents. The held-out sequences must
 * never be passed to this function.
 */
export function trainRuntime30SpecialistCorpusProfiles(
  documents: readonly Runtime30SpecialistTrainingDocument[],
  signal?: AbortSignal,
  requestedLayers: readonly Runtime30SpecialistTrainingLayer[] = RUNTIME30_SPECIALIST_TRAINING_LAYERS
): Runtime30SpecialistCorpusTrainingResult {
  const throwIfAborted = (): void => {
    if (signal?.aborted) throw Object.assign(new Error("Specialist corpus pretraining was cancelled."), { code: "ENGINE_ABORTED" });
  };
  throwIfAborted();
  if (!Array.isArray(requestedLayers) || requestedLayers.length === 0 ||
      new Set(requestedLayers).size !== requestedLayers.length ||
      requestedLayers.some(layer => !RUNTIME30_SPECIALIST_TRAINING_LAYERS.includes(layer))) {
    throw new TypeError("Specialist pretraining requestedLayers must be a non-empty list of unique known specialist layers.");
  }
  const activeLayers = new Set(requestedLayers);
  if (!Array.isArray(documents) || documents.length === 0) {
    throw new TypeError("Specialist pretraining requires non-empty approved training documents.");
  }
  const languages = new Map<string, MutableLanguage>();
  const seenDocuments = new Set<string>();
  const seenLanguageContent = new Set<string>();

  for (const document of documents) {
    throwIfAborted();
    if (!document || typeof document.sourceId !== "string" || !document.sourceId.trim() ||
        typeof document.languageTag !== "string" || !document.languageTag ||
        typeof document.text !== "string" || !document.text.trim()) {
      throw new TypeError("Specialist pretraining document metadata and text are required.");
    }
    const languageResolution = resolveLanguageTag(document.languageTag);
    if (languageResolution.status !== "catalogued" || languageResolution.canonicalTag !== document.languageTag) {
      throw new TypeError("Specialist pretraining requires an exact canonical RUNTIME-30 language tag.");
    }
    // One approved work can be split into several legitimate training
    // segments. Identify a document by source, language and exact text digest:
    // this preserves distinct segments while rejecting a repeated segment.
    const normalizedTextHash = hashFeature(normalizeUnicodeCanonical(document.text, "NFC"));
    const languageContentId = document.languageTag + ":" + normalizedTextHash;
    if (seenLanguageContent.has(languageContentId)) {
      throw new TypeError("Duplicate specialist training content across sources.");
    }
    seenLanguageContent.add(languageContentId);
    // Keep source identity in the document key for provenance, while the
    // language/content guard above prevents copied text from inflating
    // independent-document support across separately named works.
    const documentId = document.sourceId + ":" + document.languageTag + ":" + normalizedTextHash;
    if (seenDocuments.has(documentId)) throw new TypeError("Duplicate specialist training document.");
    seenDocuments.add(documentId);
    let language: MutableLanguage | undefined = languages.get(document.languageTag);
    if (language === undefined) {
      const createdLanguage: MutableLanguage = createLanguage(document.languageTag);
      languages.set(document.languageTag, createdLanguage);
      language = createdLanguage;
    }
    language.sources.add(document.sourceId);
    language.documents.add(documentId);
    language.codePointCount += countUnicodeCodePoints(document.text);

    const sentences = splitSentences(document.text, document.languageTag);
    language.sentenceCount += sentences.length;
    for (const sentence of sentences) {
      throwIfAborted();
      const tokens = tokenize(sentence, document.languageTag);
      if (tokens.length === 0) continue;
      language.tokenCount += tokens.length;

      if (activeLayers.has("morphology")) {
      // Morphology: recurring character prefixes/suffixes as unlabelled candidates.
      for (const token of tokens) {
        throwIfAborted();
        const points = splitGraphemes(token);
        const tokenLength = points.length;
        // Keep the legacy affix candidates for checkpoint compatibility, then
        // add project-owned subword evidence at token boundaries and inside the
        // token. The same deterministic extractor is reused at runtime.
        for (let width = 2; width <= Math.min(4, tokenLength - 1); width++) {
          observe(language, "morphology", "pre:" + points.slice(0, width).join(""), documentId, document.sourceId);
          observe(language, "morphology", "suf:" + points.slice(-width).join(""), documentId, document.sourceId);
        }
        if (tokenLength > 0) {
          const lengthBucket = tokenLength <= 4 ? String(tokenLength) :
            tokenLength <= 8 ? "5-8" : tokenLength <= 16 ? "9-16" : "17+";
          observe(language, "morphology", "subword:length:" + lengthBucket, documentId, document.sourceId);
        }
        // Character n-grams of widths 2..5 provide reusable subword candidates
        // for inflectional/derivational forms and agglutinative word shapes.
        // Boundary tags prevent a medial fragment from being mistaken for an affix.
        for (let width = 2; width <= Math.min(5, tokenLength); width++) {
          for (let start = 0; start + width <= tokenLength; start++) {
            throwIfAborted();
            const boundary = start === 0 ? "prefix" :
              start + width === tokenLength ? "suffix" : "internal";
            observe(language, "morphology",
              "subword:" + width + ":" + boundary + ":" + points.slice(start, start + width).join(""),
              documentId, document.sourceId);
          }
        }
      }
      observeMorphologicalFamilyRelations(tokens, language, documentId, document.sourceId);
      if (["zh", "ja", "th"].includes(document.languageTag.split("-")[0] ?? "")) {
        for (const token of tokens) {
          throwIfAborted();
          observe(language, "morphology", "script-ngram:" + token, documentId, document.sourceId);
          observe(language, "morphology", "subword:script:" + token, documentId, document.sourceId);
        }
      }
      // Overlapping script bigrams already carry local context into all layers.

      }
      if (activeLayers.has("syntax")) {
      // Syntax: sentence-length and position patterns, plus local word order.
      observe(language, "syntax", "sentence-length:" + Math.min(32, tokens.length), documentId, document.sourceId);
      observe(language, "syntax", "sentence-initial:" + tokens[0], documentId, document.sourceId);
      observe(language, "syntax", "sentence-final:" + tokens[tokens.length - 1], documentId, document.sourceId);
      for (let index = 0; index < tokens.length - 1; index++) {
        observe(language, "syntax", "adjacent:" + tokens[index] + ">" + tokens[index + 1], documentId, document.sourceId);
      }

      }
      if (activeLayers.has("grammatical-relations")) {
      // Grammatical relations: directional distance-bounded co-occurrence hypotheses.
      for (let left = 0; left < tokens.length; left++) {
        for (let distance = 1; distance <= 3 && left + distance < tokens.length; distance++) {
          observe(language, "grammatical-relations",
            "distance-" + distance + ":" + tokens[left] + ">" + tokens[left + distance], documentId, document.sourceId);
        }
      }

      }
      if (activeLayers.has("semantics")) {
      // Semantics: symmetric co-occurrence within a bounded local context window.
      // This reduces unrelated word pairs in long sentences without claiming
      // that co-occurrence alone proves synonymy, roles, or sentence meaning.
      const observedSemanticPairs = new Set<string>();
      for (let left = 0; left < tokens.length; left++) {
        const a = tokens[left] ?? "";
        const rightLimit = Math.min(tokens.length, left + SEMANTIC_CONTEXT_WINDOW_TOKENS + 1);
        for (let right = left + 1; right < rightLimit; right++) {
          const b = tokens[right] ?? "";
          if (!a || !b || a === b) continue;
          const feature = a < b ? a + "|" + b : b + "|" + a;
          if (observedSemanticPairs.has(feature)) continue;
          observedSemanticPairs.add(feature);
          observe(language, "semantics", feature, documentId, document.sourceId);
        }
      }

      }
      if (activeLayers.has("semantic-relations")) {
      // Semantic relations: ordered co-occurrence with a bounded positional cue.
      for (let left = 0; left < tokens.length; left++) {
        for (let right = left + 1; right < Math.min(tokens.length, left + 5); right++) {
          observe(language, "semantic-relations",
            "ordered-" + (right - left) + ":" + tokens[left] + ">" + tokens[right], documentId, document.sourceId);
        }
      }

      }
      if (activeLayers.has("pragmatics") || activeLayers.has("cultural-pragmatics")) {
      // Pragmatics: observed sentence boundaries and punctuation contexts only.
      const first = tokens[0] ?? "";
      const last = tokens[tokens.length - 1] ?? "";
      const ending = /[?؟]/u.test(sentence) ? "question" :
        /[!！]/u.test(sentence) ? "exclamation" :
        /[…]/u.test(sentence) ? "ellipsis" : "statement-or-unmarked";
      if (activeLayers.has("pragmatics")) {
        observe(language, "pragmatics", "opening:" + first, documentId, document.sourceId);
        observe(language, "pragmatics", "closing:" + last + ":" + ending, documentId, document.sourceId);
      }
      // Locale-conditioned distributional cues are candidates only; they do not
      // encode or assert a cultural norm, stereotype or community-wide meaning.
      if (activeLayers.has("cultural-pragmatics")) {
        observe(language, "cultural-pragmatics", "locale-context:" + first + ":" + last + ":" + ending, documentId, document.sourceId);
      }
      }
      if (activeLayers.has("idioms")) {
      // Idioms: repeated contiguous multi-token sequences, without assigning idiomatic meaning.
      for (let width = 2; width <= 4 && width <= tokens.length; width++) {
        for (let index = 0; index + width <= tokens.length; index++) {
          observe(language, "idioms", "ngram:" + tokens.slice(index, index + width).join(" "), documentId, document.sourceId);
        }
      }

      }
      if (activeLayers.has("ambiguity")) {
      // Ambiguity: same surface form observed with distinct left/right contexts.
      for (let index = 0; index < tokens.length; index++) {
        const token = tokens[index] ?? "";
        const left = tokens[index - 1] ?? "^";
        const right = tokens[index + 1] ?? "$";
        observe(language, "ambiguity", "context:" + token + ":" + left + ":" + right, documentId, document.sourceId);
      }
      }
    }
  }

  const summaries = [...languages.values()].sort((a, b) => compareOrdinal(a.languageTag, b.languageTag))
    .map(language => Object.freeze({
      languageTag: language.languageTag,
      sourceCount: language.sources.size,
      documentCount: language.documents.size,
      codePointCount: language.codePointCount,
      tokenCount: language.tokenCount,
      tokenizationStrategy: language.tokenizationStrategy,
      sentenceCount: language.sentenceCount,
      layers: Object.freeze({
        morphology: layerSummary(language.layers.morphology),
        syntax: layerSummary(language.layers.syntax),
        "grammatical-relations": layerSummary(language.layers["grammatical-relations"]),
        semantics: layerSummary(language.layers.semantics),
        "semantic-relations": layerSummary(language.layers["semantic-relations"]),
        pragmatics: layerSummary(language.layers.pragmatics),
        "cultural-pragmatics": layerSummary(language.layers["cultural-pragmatics"]),
        idioms: layerSummary(language.layers.idioms),
        ambiguity: layerSummary(language.layers.ambiguity)
      })
    }));

  return Object.freeze({
    schema: RUNTIME30_SPECIALIST_CORPUS_SCHEMA,
    trainingMode: "self-supervised-distributional-pretraining",
    languagesTrained: summaries.length,
    documentsTrained: seenDocuments.size,
    layersTrained: Object.freeze(RUNTIME30_SPECIALIST_TRAINING_LAYERS.filter(layer => activeLayers.has(layer))),
    languages: Object.freeze(summaries),
    privacy: Object.freeze({
      rawTextStored: false,
      literalFeaturesStored: false,
      featureKeysHashed: true,
      outputMustRemainPrivate: true
    }),
    limitations: Object.freeze([
      "These are corpus-derived self-supervised distributional signals, not gold morphological, syntactic, semantic, pragmatic or cultural annotations.",
      "Idiomaticity, grammatical function, semantic roles and cultural meaning cannot be inferred reliably from co-occurrence alone.",
      "Cultural-pragmatics features are locale-conditioned distributional observations only; they are not cultural interpretations or generalizations about communities.",
      "Feature keys use SHA-256 digests, but hashes are not anonymization and common short features may be dictionary-guessed; keep every checkpoint private and access-controlled.",
      "The profile is a pretraining input for reviewed specialist-resource development and does not by itself authorize production linguistic claims."
    ])
  });
}
