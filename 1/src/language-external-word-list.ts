import { Sha256 } from "./sha256.js";

export const RUNTIME30_EXTERNAL_WORD_LIST_SCHEMA_VERSION = "runtime30-external-word-list/1.0.0" as const;
export const RUNTIME30_THAI_CC0_WORD_LIST_RESOURCE_ID = "pythainlp-thai-words-cc0-v1" as const;
export const RUNTIME30_THAI_CC0_WORD_LIST_ENTRY_COUNT = 60_963;
export const MAX_RUNTIME30_EXTERNAL_WORD_LIST_BYTES = 2 * 1024 * 1024;
export const MAX_RUNTIME30_EXTERNAL_WORD_LIST_ENTRIES = 100_000;

export interface Runtime30ExternalWordListManifest {
  readonly schemaVersion: typeof RUNTIME30_EXTERNAL_WORD_LIST_SCHEMA_VERSION;
  readonly resourceId: typeof RUNTIME30_THAI_CC0_WORD_LIST_RESOURCE_ID;
  readonly baseLanguage: "th";
  readonly variantTags: readonly ["th", "th-TH"];
  readonly license: "CC0-1.0";
  readonly source: {
    readonly repository: "PyThaiNLP/pythainlp";
    readonly commit: string;
    readonly path: "pythainlp/corpus/words_th.txt";
    readonly blobSha1: string;
    readonly url: string;
    readonly licensePath: "pythainlp/corpus/corpus_license.md";
    readonly licenseBlobSha1: string;
    readonly licenseUrl: string;
  };
  readonly contentSha256: string;
  readonly utf8Bytes: number;
  readonly sourceLineCount: number;
  readonly includedEntryCount: number;
  readonly excludedLineCounts: {
    readonly empty: number;
    readonly whitespaceOrPhrase: number;
    readonly mixedScriptOrNonLetter: number;
    readonly duplicate: number;
  };
  readonly transformation: string;
  readonly usage: {
    readonly wordSegmentationAllowed: true;
    readonly neuralTrainingAllowed: false;
    readonly sentenceEvaluationAllowed: false;
    readonly semanticLexiconAllowed: false;
  };
}

export interface VerifiedRuntime30ExternalWordList {
  readonly schemaVersion: typeof RUNTIME30_EXTERNAL_WORD_LIST_SCHEMA_VERSION;
  readonly resourceId: typeof RUNTIME30_THAI_CC0_WORD_LIST_RESOURCE_ID;
  readonly baseLanguage: "th";
  readonly variantTags: readonly ["th", "th-TH"];
  readonly license: "CC0-1.0";
  readonly contentSha256: string;
  readonly entries: readonly string[];
  readonly sourceCommit: string;
  readonly sourceBlobSha1: string;
}

export type Runtime30ExternalWordListValidation =
  | { readonly status: "valid"; readonly wordList: VerifiedRuntime30ExternalWordList }
  | { readonly status: "rejected"; readonly error: { readonly code: string; readonly message: string } };

const EXPECTED_SOURCE = Object.freeze({
  repository: "PyThaiNLP/pythainlp",
  commit: "8b2b9a6d0f69846364f37e8c16ffc31177f6151c",
  path: "pythainlp/corpus/words_th.txt",
  blobSha1: "093dda8a35646281e71a8a434137cb5fac57882e",
  url: "https://raw.githubusercontent.com/PyThaiNLP/pythainlp/8b2b9a6d0f69846364f37e8c16ffc31177f6151c/pythainlp/corpus/words_th.txt",
  licensePath: "pythainlp/corpus/corpus_license.md",
  licenseBlobSha1: "c9ea4d746e7a0042f0256dce45363941d421415e",
  licenseUrl: "https://raw.githubusercontent.com/PyThaiNLP/pythainlp/8b2b9a6d0f69846364f37e8c16ffc31177f6151c/pythainlp/corpus/corpus_license.md"
});
const EXPECTED_CONTENT_SHA256 = "35f65d43ea83b5b981134d5edc3b9afcb64b4ba96146900fc4d312f2940c3265";
const EXPECTED_TRANSFORMATION =
  "Retain unique non-empty lines consisting only of Thai-script letters and combining marks; exclude any line containing whitespace, mixed scripts, punctuation, symbols, or a duplicate.";
const VERIFIED_WORD_LISTS = new WeakSet<object>();
const THAI_ONLY_WORD = /^[\p{Script=Thai}\p{M}]+$/u;
const HAS_THAI_SCRIPT = /\p{Script=Thai}/u;

type RecordValue = Record<string, unknown>;
function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function onlyKeys(value: RecordValue, keys: readonly string[]): boolean {
  return Object.keys(value).every(key => keys.includes(key));
}
function rejected(code: string, message: string): Runtime30ExternalWordListValidation {
  return Object.freeze({ status: "rejected", error: Object.freeze({ code, message }) });
}

export function isVerifiedRuntime30ExternalWordList(
  value: unknown
): value is VerifiedRuntime30ExternalWordList {
  return typeof value === "object" && value !== null && VERIFIED_WORD_LISTS.has(value);
}

/**
 * Validate the exact pinned CC0 Thai dictionary before it can influence
 * segmentation. This package is deliberately not accepted as training text,
 * a semantic lexicon, or sentence-boundary gold data.
 */
export function validateRuntime30ExternalWordListPackage(
  input: unknown
): Runtime30ExternalWordListValidation {
  if (!isRecord(input) || !onlyKeys(input, ["manifest", "text"]) ||
      !isRecord(input.manifest) || typeof input.text !== "string") {
    return rejected("invalid-external-word-list-input", "Se requiere manifest y texto de un paquete externo.");
  }
  const manifest = input.manifest;
  if (!onlyKeys(manifest, [
    "schemaVersion", "resourceId", "baseLanguage", "variantTags", "license", "source",
    "contentSha256", "utf8Bytes", "sourceLineCount", "includedEntryCount",
    "excludedLineCounts", "transformation", "usage"
  ]) || manifest.schemaVersion !== RUNTIME30_EXTERNAL_WORD_LIST_SCHEMA_VERSION ||
      manifest.resourceId !== RUNTIME30_THAI_CC0_WORD_LIST_RESOURCE_ID ||
      manifest.baseLanguage !== "th" || manifest.license !== "CC0-1.0" ||
      !Array.isArray(manifest.variantTags) ||
      manifest.variantTags.length !== 2 ||
      manifest.variantTags[0] !== "th" || manifest.variantTags[1] !== "th-TH" ||
      !isRecord(manifest.source) || !onlyKeys(manifest.source, [
        "repository", "commit", "path", "blobSha1", "url",
        "licensePath", "licenseBlobSha1", "licenseUrl"
      ]) ||
      !isRecord(manifest.excludedLineCounts) || !onlyKeys(manifest.excludedLineCounts, [
        "empty", "whitespaceOrPhrase", "mixedScriptOrNonLetter", "duplicate"
      ]) ||
      !isRecord(manifest.usage) || !onlyKeys(manifest.usage, [
        "wordSegmentationAllowed", "neuralTrainingAllowed",
        "sentenceEvaluationAllowed", "semanticLexiconAllowed"
      ])) {
    return rejected("external-word-list-manifest-invalid", "El manifiesto no cumple el esquema estricto del paquete CC0 admitido.");
  }

  const source = manifest.source;
  if (source.repository !== EXPECTED_SOURCE.repository ||
      source.commit !== EXPECTED_SOURCE.commit ||
      source.path !== EXPECTED_SOURCE.path ||
      source.blobSha1 !== EXPECTED_SOURCE.blobSha1 ||
      source.url !== EXPECTED_SOURCE.url ||
      source.licensePath !== EXPECTED_SOURCE.licensePath ||
      source.licenseBlobSha1 !== EXPECTED_SOURCE.licenseBlobSha1 ||
      source.licenseUrl !== EXPECTED_SOURCE.licenseUrl ||
      manifest.contentSha256 !== EXPECTED_CONTENT_SHA256 ||
      manifest.utf8Bytes !== 1_520_247 ||
      manifest.sourceLineCount !== 62_107 ||
      manifest.includedEntryCount !== RUNTIME30_THAI_CC0_WORD_LIST_ENTRY_COUNT ||
      manifest.excludedLineCounts.empty !== 0 ||
      manifest.excludedLineCounts.whitespaceOrPhrase !== 611 ||
      manifest.excludedLineCounts.mixedScriptOrNonLetter !== 532 ||
      manifest.excludedLineCounts.duplicate !== 1 ||
      manifest.transformation !== EXPECTED_TRANSFORMATION ||
      manifest.usage.wordSegmentationAllowed !== true ||
      manifest.usage.neuralTrainingAllowed !== false ||
      manifest.usage.sentenceEvaluationAllowed !== false ||
      manifest.usage.semanticLexiconAllowed !== false) {
    return rejected("external-word-list-provenance-mismatch", "La licencia, procedencia, transformación o los hashes declarados no coinciden con la fuente fijada.");
  }

  const text = input.text;
  if (text.length === 0 || text.length > MAX_RUNTIME30_EXTERNAL_WORD_LIST_BYTES ||
      text.charCodeAt(0) === 0xfeff || !text.endsWith("\n")) {
    return rejected("external-word-list-text-invalid", "El diccionario está vacío, excede el presupuesto, contiene BOM o no termina en salto de línea.");
  }
  const bytes = new TextEncoder().encode(text);
  if (bytes.byteLength !== manifest.utf8Bytes) {
    return rejected("external-word-list-byte-length-mismatch", "Los bytes UTF-8 no coinciden con el manifiesto.");
  }
  const digest = new Sha256().update(bytes).digestHex();
  if (digest !== manifest.contentSha256) {
    return rejected("external-word-list-sha256-mismatch", "El SHA-256 del texto no coincide con la fuente CC0 fijada.");
  }

  const rawLines = text.slice(0, -1).split("\n");
  if (rawLines.length !== manifest.sourceLineCount) {
    return rejected("external-word-list-line-count-mismatch", "El número de líneas de origen no coincide con el manifiesto.");
  }
  const words: string[] = [];
  const seen = new Set<string>();
  const exclusions = { empty: 0, whitespaceOrPhrase: 0, mixedScriptOrNonLetter: 0, duplicate: 0 };
  for (const line of rawLines) {
    if (line.length === 0) {
      exclusions.empty++;
      continue;
    }
    if (/\s/u.test(line)) {
      exclusions.whitespaceOrPhrase++;
      continue;
    }
    if (!HAS_THAI_SCRIPT.test(line) || !THAI_ONLY_WORD.test(line)) {
      exclusions.mixedScriptOrNonLetter++;
      continue;
    }
    if (seen.has(line)) {
      exclusions.duplicate++;
      continue;
    }
    seen.add(line);
    words.push(line);
  }
  if (words.length !== manifest.includedEntryCount ||
      exclusions.empty !== manifest.excludedLineCounts.empty ||
      exclusions.whitespaceOrPhrase !== manifest.excludedLineCounts.whitespaceOrPhrase ||
      exclusions.mixedScriptOrNonLetter !== manifest.excludedLineCounts.mixedScriptOrNonLetter ||
      exclusions.duplicate !== manifest.excludedLineCounts.duplicate ||
      words.length > MAX_RUNTIME30_EXTERNAL_WORD_LIST_ENTRIES) {
    return rejected("external-word-list-filter-count-mismatch", "La selección determinista de términos no coincide con los recuentos acreditados.");
  }

  const wordList: VerifiedRuntime30ExternalWordList = Object.freeze({
    schemaVersion: RUNTIME30_EXTERNAL_WORD_LIST_SCHEMA_VERSION,
    resourceId: RUNTIME30_THAI_CC0_WORD_LIST_RESOURCE_ID,
    baseLanguage: "th",
    variantTags: Object.freeze(["th", "th-TH"]) as readonly ["th", "th-TH"],
    license: "CC0-1.0",
    contentSha256: digest,
    entries: Object.freeze(words),
    sourceCommit: EXPECTED_SOURCE.commit,
    sourceBlobSha1: EXPECTED_SOURCE.blobSha1
  });
  VERIFIED_WORD_LISTS.add(wordList);
  return Object.freeze({ status: "valid", wordList });
}
