import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { auditRuntime30AuthorizedRegistry, RUNTIME30_BASE_LANGUAGES } from "../scripts/audit-runtime30-authorized-registry.mjs";

const registryUrl = new URL("../data/external-corpus/authorized-literature-sources-v1.json", import.meta.url);

test("current allowlist has complete 30-language coverage and item-level provenance", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  const report = auditRuntime30AuthorizedRegistry(registry);
  assert.equal(report.valid, true, report.errors.join("\n"));
  assert.equal(report.languageCount, 30);
  assert.equal(report.missingLanguages.length, 0);
  assert.equal(report.sourceCount, registry.sources.length);
  assert.ok(report.sourceCount >= 30);
  assert.deepEqual([...report.languagesBelowFourSources].sort(), ["cs","id","tr"]);
  assert.deepEqual(Object.keys(report.perLanguage).sort(), [...RUNTIME30_BASE_LANGUAGES].sort());
});

test("Indonesian OCR acquisition is bounded to a fast, validated page window", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  const source = registry.sources.find(item => item.sourceId === "commons-id-si-djamin-dan-si-djohan-1918");
  assert.ok(source);
  assert.deepEqual(source.pdfPageRange, {from:15,to:22});
  assert.equal(source.ocrLanguage, "ind");
});

test("expanded European Gutenberg sources are individually pinned", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  const expected = [
    "project-gutenberg-el-yperanthropos-31437",
    "project-gutenberg-el-palies-agapes-31444",
    "project-gutenberg-da-enkens-son-12167",
    "project-gutenberg-no-vildanden-13041",
    "project-gutenberg-sv-murgroenan-46844",
    "project-gutenberg-sv-leonna-53253",
    "project-gutenberg-ro-povesti-62916",
    "project-gutenberg-ro-poezii-35323",
    "project-gutenberg-da-det-graa-hus-12987"
  ];
  const actual = registry.sources.filter(source => expected.includes(source.sourceId));
  assert.equal(actual.length, expected.length);
  for (const source of actual) {
    assert.equal(source.sourceType, "project-gutenberg");
    assert.equal(source.rightsJurisdiction, "United States");
    assert.equal(source.workLicense, "Public domain in the USA");
    assert.equal(source.sourceUrl, `https://www.gutenberg.org/cache/epub/${source.ebookId}/pg${source.ebookId}.txt`);
    assert.equal(source.rightsProofUrl, `https://www.gutenberg.org/ebooks/${source.ebookId}`);
  }
});

test("rejects sources without individual license evidence", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  const copy = structuredClone(registry);
  copy.sources[0].cc0Verified = false;
  const report = auditRuntime30AuthorizedRegistry(copy);
  assert.equal(report.valid, false);
  assert.ok(report.errors.some(error => error.includes("individual work/collection verification")));
});

test("rejects unsupported license classes and public corpus text fields", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  const copy = structuredClone(registry);
  copy.sources[0].workLicense = "CC-BY-4.0";
  copy.sources[0].rawText = "must never be committed";
  const report = auditRuntime30AuthorizedRegistry(copy);
  assert.equal(report.valid, false);
  assert.ok(report.errors.some(error => error.includes("individual work/collection verification")));
  assert.ok(report.errors.some(error => error.includes("raw corpus text")));
});

test("rejects duplicate IDs, malformed source hashes and incomplete language coverage", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  const copy = structuredClone(registry);
  copy.sources[1].sourceId = copy.sources[0].sourceId;
  copy.sources[0].blobSha = "not-a-git-blob";
  copy.sources = copy.sources.filter(source => source.languageBase !== "ta");
  const report = auditRuntime30AuthorizedRegistry(copy);
  assert.equal(report.valid, false);
  assert.ok(report.errors.some(error => error.includes("duplicates sourceId")));
  assert.ok(report.errors.some(error => error.includes("invalid Git blob SHA-1")));
  assert.ok(report.missingLanguages.includes("ta"));
});

test("rejects registry identity drift and any source not matching the canonical pinned allowlist", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  const changedPolicy = structuredClone(registry);
  changedPolicy.policyId = "UNAPPROVED-POLICY";
  assert.equal(auditRuntime30AuthorizedRegistry(changedPolicy).valid, false);

  const changedSource = structuredClone(registry);
  changedSource.sources[0].sourceCommit = "main";
  const report = auditRuntime30AuthorizedRegistry(changedSource);
  assert.equal(report.valid, false);
  assert.ok(report.errors.some(error => error.includes("canonical source allowlist policy")));
});
