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
  assert.deepEqual([...report.languagesBelowFourSources].sort(), ["tr"]);
  assert.equal(report.perLanguage.id, 4);
  assert.equal(report.perLanguage.tr, 2);
  assert.equal(report.perLanguage.cs, 4);
  assert.deepEqual(Object.keys(report.perLanguage).sort(), [...RUNTIME30_BASE_LANGUAGES].sort());
});

test("Indonesian OCR acquisitions are pinned to bounded, validated page windows", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  const siDjamin = registry.sources.find(item => item.sourceId === "commons-id-si-djamin-dan-si-djohan-1918");
  const hidoep = registry.sources.find(item => item.sourceId === "commons-id-hidoep-1940");
  const manoesia = registry.sources.find(item => item.sourceId === "commons-id-manoesia-1930");
  assert.ok(siDjamin && hidoep && manoesia);
  assert.deepEqual(siDjamin.pdfPageRange, {from:15,to:22});
  assert.deepEqual(hidoep.pdfPageRange, {from:15,to:22});
  assert.equal(hidoep.expectedFileSha1, "3d40396c16e804d4d529720e7444195cc5ed9e74");
  assert.equal(hidoep.expectedFileBytes, 51338543);
  assert.deepEqual(manoesia.pdfPageRange, {from:5,to:10});
  assert.equal(manoesia.maxBytes, 20*1024*1024);
  assert.match(manoesia.rightsProofUrl, /oldid=1019942427/u);
  for (const source of [siDjamin,hidoep,manoesia]) assert.equal(source.ocrLanguage, "ind");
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
    "project-gutenberg-da-det-graa-hus-12987",
    "project-gutenberg-cs-sto-jisker-ethickych-68828"
  ];
  const actual = registry.sources.filter(source => expected.includes(source.sourceId));
  assert.equal(actual.length, expected.length);
  const czech = registry.sources.find(source => source.sourceId === "project-gutenberg-cs-sto-jisker-ethickych-68828");
  assert.equal(czech?.title, "Sto jisker ethických");
  assert.equal(czech?.authorDeathYear, 1944);
  assert.equal(czech?.expectedLanguage, "Czech");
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
