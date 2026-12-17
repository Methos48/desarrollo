import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { segmentLanguageText } from "../dist/language-segmenter.js";

const manifestUrl = new URL("../data/cc0-evaluation/thai-sentence-boundaries-cc0-v1.manifest.json", import.meta.url);
const corpusUrl = new URL("../data/cc0-evaluation/thai-sentence-boundaries-cc0-v1.jsonl", import.meta.url);
const manifest = JSON.parse(await readFile(manifestUrl, "utf8"));
const corpusBytes = await readFile(corpusUrl);
const corpusText = corpusBytes.toString("utf8");
const records = corpusText.split(/\\r?\\n/u).filter(Boolean).map((line) => JSON.parse(line));

function tokenSpans(text) {
  return Array.from(text.matchAll(/\\S+/gu), (match) => ({
    text: match[0],
    start: match.index,
    end: match.index + match[0].length
  }));
}

function alignGoldBoundaries(record) {
  const sourceTokens = tokenSpans(record.text);
  let tokenIndex = 0;
  const boundaries = [];
  for (const sentence of record.sentences) {
    const expectedTokens = tokenSpans(sentence);
    assert.ok(expectedTokens.length > 0, record.documentId + ": empty gold sentence");
    for (const expected of expectedTokens) {
      assert.equal(
        sourceTokens[tokenIndex]?.text,
        expected.text,
        record.documentId + ": gold sentence token sequence differs from source text"
      );
      tokenIndex++;
    }
    boundaries.push(sourceTokens[tokenIndex - 1].end);
  }
  assert.equal(tokenIndex, sourceTokens.length, record.documentId + ": gold labels do not cover every source token");
  return boundaries;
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

function evaluateRecord(record) {
  const gold = new Set(alignGoldBoundaries(record));
  const result = segmentLanguageText({
    projectId: "runtime30-independent-gold",
    documentId: record.documentId,
    revision: 1,
    blockId: record.documentId,
    startUtf16: 0,
    text: record.text,
    granularity: "sentence",
    languageTag: "th-TH"
  });
  assert.equal(result.status, "complete", record.documentId + ": sentence segmenter did not complete");
  assert.equal(result.segments.map((piece) => piece.text).join(""), record.text,
    record.documentId + ": segmenter did not reconstruct the original text");
  const predicted = new Set();
  for (const piece of result.segments) {
    const content = piece.text.replace(/\\s+$/u, "");
    if (content.length > 0) predicted.add(piece.startUtf16 + content.length);
  }
  return boundaryMetrics(gold, predicted);
}

test("Thai CC0 evaluation corpus is pinned, hashed, and isolated from training", () => {
  assert.equal(manifest.datasetId, "thai-sentence-boundaries-cc0-v1");
  assert.equal(manifest.language.base, "th");
  assert.equal(manifest.language.tag, "th-TH");
  assert.equal(manifest.usage.evaluationAllowed, true);
  assert.equal(manifest.usage.trainingAllowed, false);
  assert.equal(manifest.usage.productionLexiconAllowed, false);
  assert.equal(manifest.validation.noCCBYRowsIncluded, true);
  assert.equal(manifest.validation.sourceFilesPinnedToImmutableCommit, true);
  assert.equal(createHash("sha256").update(corpusBytes).digest("hex"), manifest.corpus.sha256);
  assert.equal(corpusBytes.length, manifest.corpus.utf8Bytes);
  assert.equal(records.length, 26);
  assert.equal(records.reduce((sum, record) => sum + record.sentences.length, 0), 313);
  assert.equal(manifest.corpus.records, records.length);
  assert.equal(manifest.corpus.goldSentences, 313);
  assert.equal(manifest.upstream.commit, "60defaf5260e4321276798df283edab4d78686c3");
  assert.equal(manifest.sources.length, 7);
  for (const source of manifest.sources) {
    assert.equal(source.license, "CC0-1.0");
    assert.match(source.sha256, /^[a-f0-9]{64}$/u);
    assert.match(source.gitBlobSha, /^[a-f0-9]{40}$/u);
  }
  for (const record of records) {
    assert.equal(record.license, "CC0-1.0", record.documentId);
    assert.ok(manifest.upstream.selectedRegisters.includes(record.register), record.documentId);
    assert.ok(!record.upstreamPath.endsWith("tatoeba_synth.jsonl"), record.documentId);
    assert.ok(record.documentId.startsWith("th-"), record.documentId);
    assert.ok(record.text.length > 0 && record.sentences.length > 0, record.documentId);
  }
});

test("Thai gold labels preserve the complete ordered source-token sequence", () => {
  for (const record of records) alignGoldBoundaries(record);
});

test("Thai independent-source sentence-boundary baseline is measured per register", () => {
  const aggregate = { truePositive: 0, falsePositive: 0, falseNegative: 0 };
  const byRegister = new Map();
  for (const record of records) {
    const metrics = evaluateRecord(record);
    const row = byRegister.get(record.register) ?? {
      documents: 0, truePositive: 0, falsePositive: 0, falseNegative: 0
    };
    row.documents++;
    row.truePositive += metrics.truePositive;
    row.falsePositive += metrics.falsePositive;
    row.falseNegative += metrics.falseNegative;
    byRegister.set(record.register, row);
    aggregate.truePositive += metrics.truePositive;
    aggregate.falsePositive += metrics.falsePositive;
    aggregate.falseNegative += metrics.falseNegative;
  }
  const summarize = (row) => boundaryMetrics(
    new Set(Array.from({ length: row.truePositive + row.falseNegative }, (_, index) => index)),
    new Set(Array.from({ length: row.truePositive + row.falsePositive }, (_, index) => index))
  );
  const macroF1 = Array.from(byRegister.values()).reduce((sum, row) => {
    const precision = row.truePositive + row.falsePositive === 0 ? 0 :
      row.truePositive / (row.truePositive + row.falsePositive);
    const recall = row.truePositive + row.falseNegative === 0 ? 0 :
      row.truePositive / (row.truePositive + row.falseNegative);
    return sum + (precision + recall === 0 ? 0 : 2 * precision * recall / (precision + recall));
  }, 0) / byRegister.size;
  const precision = aggregate.truePositive + aggregate.falsePositive === 0 ? 0 :
    aggregate.truePositive / (aggregate.truePositive + aggregate.falsePositive);
  const recall = aggregate.truePositive + aggregate.falseNegative === 0 ? 0 :
    aggregate.truePositive / (aggregate.truePositive + aggregate.falseNegative);
  const report = {
    evaluationOnly: true,
    documents: records.length,
    goldSentenceBoundaries: aggregate.truePositive + aggregate.falseNegative,
    predictedBoundaries: aggregate.truePositive + aggregate.falsePositive,
    micro: {
      ...aggregate,
      precision,
      recall,
      f1: precision + recall === 0 ? 0 : 2 * precision * recall / (precision + recall)
    },
    macroRegisterF1: macroF1,
    byRegister: Object.fromEntries(Array.from(byRegister, ([register, row]) => {
      const p = row.truePositive + row.falsePositive === 0 ? 0 :
        row.truePositive / (row.truePositive + row.falsePositive);
      const r = row.truePositive + row.falseNegative === 0 ? 0 :
        row.truePositive / (row.truePositive + row.falseNegative);
      return [register, {
        documents: row.documents,
        truePositive: row.truePositive,
        falsePositive: row.falsePositive,
        falseNegative: row.falseNegative,
        precision: p,
        recall: r,
        f1: p + r === 0 ? 0 : 2 * p * r / (p + r)
      }];
    }))
  };
  assert.equal(report.documents, 26);
  assert.ok(Number.isFinite(report.micro.f1));
  assert.ok(Number.isFinite(report.macroRegisterF1));
  console.log("THAI_SENTENCE_BOUNDARY_GOLD_BASELINE " + JSON.stringify(report));
});
