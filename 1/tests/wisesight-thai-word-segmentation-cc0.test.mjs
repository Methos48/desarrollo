import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Sha256 } from "../dist/sha256.js";
import { validateRuntime30ExternalWordListPackage } from "../dist/language-external-word-list.js";
import { segmentLanguageText } from "../dist/language-segmenter.js";

const baseUrl = new URL("../data/cc0-evaluation/", import.meta.url);
const manifest = JSON.parse(await readFile(new URL("wisesight-thai-word-tokenization-cc0-v1.manifest.json", baseUrl), "utf8"));
const textBytes = await readFile(new URL("wisesight-thai-word-tokenization-cc0-v1.txt", baseUrl));
const labelBytes = await readFile(new URL("wisesight-thai-word-tokenization-cc0-v1.label", baseUrl));
const sourceText = new TextDecoder("utf-8", { fatal: true }).decode(textBytes);
const sourceLabels = new TextDecoder("utf-8", { fatal: true }).decode(labelBytes);
const textRows = sourceText.split(/\r?\n/u);
const labelRows = sourceLabels.split(/\r?\n/u);
if (textRows.at(-1) === "") textRows.pop();
if (labelRows.at(-1) === "") labelRows.pop();

const dictionaryManifest = JSON.parse(await readFile(new URL("../data/external-word-lists/thai-cc0-pythainlp-words-v1.manifest.json", import.meta.url), "utf8"));
const dictionaryText = await readFile(new URL("../data/external-word-lists/thai-cc0-pythainlp-words-v1.txt", import.meta.url), "utf8");
const dictionary = validateRuntime30ExternalWordListPackage({ manifest: dictionaryManifest, text: dictionaryText });

function digest(bytes) {
  return new Sha256().update(bytes).digestHex();
}
function goldBoundaries() {
  const boundaries = new Set();
  let baseOffset = 0;
  let nonWhitespaceTokens = 0;
  let whitespaceTokens = 0;
  let emptyTokens = 0;
  for (let row = 0; row < textRows.length; row++) {
    const tokens = labelRows[row].split("|");
    let localOffset = 0;
    for (const token of tokens) {
      if (token.length === 0) {
        emptyTokens++;
        continue;
      }
      localOffset += token.length;
      if (/^\s+$/u.test(token)) {
        whitespaceTokens++;
      } else {
        boundaries.add(baseOffset + localOffset);
        nonWhitespaceTokens++;
      }
    }
    assert.equal(localOffset, textRows[row].length, "row " + (row + 1) + ": gold labels cover exact source text");
    baseOffset += textRows[row].length + (row + 1 < textRows.length ? 1 : 0);
  }
  return { boundaries, nonWhitespaceTokens, whitespaceTokens, emptyTokens, totalTextUnits: baseOffset };
}
function predictedBoundaries(result) {
  const acceptedKinds = new Set(["word", "number", "punctuation", "symbol"]);
  return new Set(result.segments.filter(piece => acceptedKinds.has(piece.kind)).map(piece => piece.endUtf16));
}
function boundaryMetrics(gold, predicted) {
  let truePositive = 0;
  for (const boundary of predicted) if (gold.has(boundary)) truePositive++;
  const falsePositive = predicted.size - truePositive;
  const falseNegative = gold.size - truePositive;
  const precision = truePositive + falsePositive === 0 ? 0 : truePositive / (truePositive + falsePositive);
  const recall = truePositive + falseNegative === 0 ? 0 : truePositive / (truePositive + falseNegative);
  const f1 = precision + recall === 0 ? 0 : 2 * precision * recall / (precision + recall);
  return { truePositive, falsePositive, falseNegative, precision, recall, f1 };
}

test("Wisesight CC0 Thai tokenization gold is pinned, licensed, hashed and isolated", () => {
  assert.equal(manifest.datasetId, "wisesight-thai-word-tokenization-cc0-v1");
  assert.equal(manifest.language.base, "th");
  assert.equal(manifest.language.tag, "th-TH");
  assert.equal(manifest.usage.evaluationAllowed, true);
  assert.equal(manifest.usage.trainingAllowed, false);
  assert.equal(manifest.usage.productionLexiconAllowed, false);
  assert.equal(manifest.usage.semanticLexiconAllowed, false);
  assert.equal(manifest.upstream.commit, "c1d063649abc3a6870b5fd1aae26cd1c64bdde7b");
  assert.equal(manifest.upstream.licenseEvidence.spdx, "CC0-1.0");
  assert.equal(manifest.upstream.text.gitBlobSha, "ae7bd463ba62c9e86de81309d43164907335d1e3");
  assert.equal(manifest.upstream.labels.gitBlobSha, "279aeb2d4323fd8032306160144d33dcb5b2df84");
  assert.equal(digest(textBytes), manifest.upstream.text.sha256);
  assert.equal(digest(labelBytes), manifest.upstream.labels.sha256);
  assert.equal(textBytes.byteLength, manifest.upstream.text.utf8Bytes);
  assert.equal(labelBytes.byteLength, manifest.upstream.labels.utf8Bytes);
  assert.equal(textRows.length, 993);
  assert.equal(labelRows.length, 993);
  const gold = goldBoundaries();
  assert.equal(gold.nonWhitespaceTokens, 18_807);
  assert.equal(gold.whitespaceTokens, 3_923);
  assert.equal(gold.emptyTokens, 8);
  assert.equal(manifest.corpus.records, textRows.length);
  assert.equal(manifest.corpus.nonWhitespaceGoldTokens, gold.nonWhitespaceTokens);
});

test("el inventario CC0 mejora o conserva F1 de límites de palabra en 993 muestras independientes", () => {
  assert.equal(dictionary.status, "valid");
  if (dictionary.status !== "valid") return;
  const sourceTextWithoutTrailingNewline = textRows.join("\n");
  const gold = goldBoundaries().boundaries;
  const baseInput = {
    projectId: "runtime30-wisesight-independent-gold",
    documentId: "wisesight-th-word-tokenization-993",
    revision: 1,
    blockId: "wisesight-social-text",
    startUtf16: 0,
    text: sourceTextWithoutTrailingNewline,
    granularity: "word",
    languageTag: "th-TH",
    limits: { maxTextUnits: 256 * 1024, maxSegments: 50_000 }
  };
  const before = segmentLanguageText(baseInput);
  const after = segmentLanguageText({ ...baseInput, approvedExternalWordLists: [dictionary.wordList] });
  assert.ok(before.status === "complete" || before.status === "partial");
  assert.ok(after.status === "complete" || after.status === "partial");
  assert.equal(before.segments.map(piece => piece.text).join(""), baseInput.text);
  assert.equal(after.segments.map(piece => piece.text).join(""), baseInput.text);
  assert.equal(after.lexicalCoverage.byLocale[0].strategy, "approved-cc0-external-word-list");
  assert.equal(after.lexicalCoverage.byLocale[0].approvedLexiconEntryCount, 60_963);
  const beforeMetrics = boundaryMetrics(gold, predictedBoundaries(before));
  const afterMetrics = boundaryMetrics(gold, predictedBoundaries(after));
  console.log("WISESIGHT_THAI_WORD_BOUNDARY_PREPOST " + JSON.stringify({
    evaluationOnly: true,
    sourceRecords: textRows.length,
    goldBoundaries: gold.size,
    before: beforeMetrics,
    after: afterMetrics,
    f1AbsoluteDelta: afterMetrics.f1 - beforeMetrics.f1,
    dictionarySource: dictionary.wordList.resourceId
  }));
  assert.ok(afterMetrics.f1 >= beforeMetrics.f1,
    "the approved CC0 word list must not regress independent Wisesight boundary F1");
});
