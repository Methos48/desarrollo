import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { validateRuntime30ExternalWordListPackage } from "../dist/language-external-word-list.js";
import { segmentLanguageText } from "../dist/language-segmenter.js";
import { processLanguageDocument } from "../dist/language-document-runtime.js";

const manifestUrl = new URL("../data/external-word-lists/thai-cc0-pythainlp-words-v1.manifest.json", import.meta.url);
const wordsUrl = new URL("../data/external-word-lists/thai-cc0-pythainlp-words-v1.txt", import.meta.url);
const manifest = JSON.parse(await readFile(manifestUrl, "utf8"));
const sourceText = await readFile(wordsUrl, "utf8");
const validation = validateRuntime30ExternalWordListPackage({ manifest, text: sourceText });

test("el diccionario tailandés CC0 conserva licencia, commit, hashes y transformación determinista", () => {
  assert.equal(validation.status, "valid");
  if (validation.status !== "valid") return;
  assert.equal(validation.wordList.resourceId, "pythainlp-thai-words-cc0-v1");
  assert.equal(validation.wordList.baseLanguage, "th");
  assert.deepEqual(validation.wordList.variantTags, ["th", "th-TH"]);
  assert.equal(validation.wordList.license, "CC0-1.0");
  assert.equal(validation.wordList.sourceCommit, "8b2b9a6d0f69846364f37e8c16ffc31177f6151c");
  assert.equal(validation.wordList.sourceBlobSha1, "093dda8a35646281e71a8a434137cb5fac57882e");
  assert.equal(validation.wordList.entries.length, 60_963);
  assert.equal(validation.wordList.entries.includes("กินข้าว"), true);
  assert.equal(validation.wordList.entries.includes("กับ"), true);
  assert.equal(validation.wordList.entries.includes("ปลา"), true);
  assert.equal(manifest.usage.wordSegmentationAllowed, true);
  assert.equal(manifest.usage.neuralTrainingAllowed, false);
  assert.equal(manifest.usage.sentenceEvaluationAllowed, false);
  assert.equal(manifest.usage.semanticLexiconAllowed, false);
});

test("el segmentador propio tailandés aplica el inventario CC0 sin delegar en ICU", () => {
  assert.equal(validation.status, "valid");
  if (validation.status !== "valid") return;
  const text = "กินข้าวกับปลา";
  const result = segmentLanguageText({
    projectId: "runtime30-thai-cc0-word-list",
    documentId: "thai-word-list-smoke",
    revision: 1,
    blockId: "thai-paragraph",
    startUtf16: 0,
    text,
    granularity: "word",
    languageTag: "th-TH",
    approvedExternalWordLists: [validation.wordList]
  });
  assert.equal(result.status, "complete");
  assert.equal(result.segments.map(piece => piece.text).join(""), text);
  assert.deepEqual(
    result.segments.filter(piece => piece.kind === "word").map(piece => piece.text),
    ["กินข้าว", "กับ", "ปลา"]
  );
  assert.equal(result.lexicalCoverage.byLocale[0].strategy, "approved-cc0-external-word-list");
  assert.equal(result.lexicalCoverage.byLocale[0].status, "covered");
  assert.equal(result.lexicalCoverage.byLocale[0].approvedLexiconEntryCount, 60_963);
});

test("el runtime de documentos utiliza el diccionario verificado para bloques th-TH", () => {
  assert.equal(validation.status, "valid");
  if (validation.status !== "valid") return;
  const text = "กินข้าวกับปลา";
  const result = processLanguageDocument({
    projectId: "runtime30-thai-cc0-document",
    documentId: "thai-word-list-document",
    revision: 1,
    fileName: "thai.txt",
    bytes: new TextEncoder().encode(text),
    languageTag: "th-TH",
    approvedExternalWordLists: [validation.wordList]
  });
  assert.ok(result.status === "complete" || result.status === "partial");
  assert.equal(result.segmentation.word.status, "complete");
  assert.deepEqual(
    result.segmentation.word.segments.filter(piece => piece.kind === "word").map(piece => piece.text),
    ["กินข้าว", "กับ", "ปลา"]
  );
});

test("los bytes alterados o los paquetes no validados no pueden entrar al segmentador", () => {
  const tampered = validateRuntime30ExternalWordListPackage({
    manifest,
    text: sourceText + "ก\n"
  });
  assert.equal(tampered.status, "rejected");
  if (tampered.status === "rejected") assert.equal(tampered.error.code, "external-word-list-byte-length-mismatch");

  const result = segmentLanguageText({
    projectId: "runtime30-thai-unverified-word-list",
    documentId: "thai-word-list-unverified",
    revision: 1,
    blockId: "thai-paragraph",
    startUtf16: 0,
    text: "กินข้าวกับปลา",
    granularity: "word",
    languageTag: "th-TH",
    approvedExternalWordLists: [{ resourceId: "forged", entries: ["กินข้าว", "กับ", "ปลา"] }]
  });
  assert.equal(result.status, "rejected");
  assert.equal(result.error.code, "invalid-approved-external-word-list");
});
