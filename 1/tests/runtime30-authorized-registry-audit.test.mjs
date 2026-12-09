import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { auditRuntime30AuthorizedRegistry, RUNTIME30_BASE_LANGUAGES } from "../scripts/audit-runtime30-authorized-registry.mjs";

const registryUrl = new URL("../data/external-corpus/authorized-literature-sources-v1.json", import.meta.url);

test("the closed owner allowlist has exactly 147 item-level authorized sources across all 30 languages", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  const report = auditRuntime30AuthorizedRegistry(registry);
  assert.equal(report.valid, true, report.errors.join("\n"));
  assert.equal(report.languageCount, 30);
  assert.equal(report.missingLanguages.length, 0);
  assert.equal(report.sourceCount, 147);
  assert.deepEqual([...report.languagesBelowFourSources].sort(), ["cs","id","ro","sv","tr"]);
  assert.equal(report.perLanguage.id, 3);
  assert.equal(report.perLanguage.tr, 2);
  assert.equal(report.perLanguage.da, 4);
  assert.equal(report.perLanguage.el, 4);
  assert.equal(report.perLanguage.no, 4);
  assert.deepEqual(Object.keys(report.perLanguage).sort(), [...RUNTIME30_BASE_LANGUAGES].sort());
  const types = registry.sources.reduce((counts, source) => (counts[source.sourceType] = (counts[source.sourceType] ?? 0) + 1, counts), {});
  assert.deepEqual(types, {
    "cc0-repository-file": 102,
    "common-voice-sentence-collector": 31,
    "project-gutenberg": 12,
    "commons-public-domain-scan": 1,
    "librivox-indonesia-metadata": 1
  });
  const librivox = registry.sources.find(source => source.sourceType === "librivox-indonesia-metadata");
  assert.equal(librivox.sourceId, "librivox-indonesia-metadata-train-id");
  assert.equal(librivox.blobSha256, "f8269deca88ca1a90efc485e70f160a83151c988dff6ab30b5be14614f04d077");
  assert.match(librivox.sourceScope, /language=id \(Indonesian; ISO 639-3 ind\) only/u);
});

test("the one authorized Indonesian scan is pinned to a bounded OCR page window", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  const scan = registry.sources.find(item => item.sourceId === "commons-id-si-djamin-dan-si-djohan-1918");
  assert.ok(scan);
  assert.deepEqual(scan.pdfPageRange, {from:15,to:22});
  assert.equal(scan.ocrLanguage, "ind");
  assert.equal(scan.rightsJurisdiction, "Indonesia");
});

test("the twelve authorized Project Gutenberg works remain individually pinned with exact territorial evidence", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  const expected = [
    "project-gutenberg-ro-nuvele-64597",
    "project-gutenberg-da-hans-raaskov-41956",
    "project-gutenberg-fr-voyage-centre-terre-4791",
    "project-gutenberg-es-don-quijote-2000",
    "project-gutenberg-pt-papeis-avulsos-57001",
    "project-gutenberg-it-divina-commedia-1012",
    "project-gutenberg-nl-specialiteiten-10664",
    "project-gutenberg-da-hans-raaskov-41956",
    "project-gutenberg-da-det-graa-hus-12987",
    "project-gutenberg-da-stuk-12698",
    "project-gutenberg-el-erga-poiimata-pez-34169",
    "project-gutenberg-el-fthinoporo-20175",
    "project-gutenberg-no-sult-30027"
  ];
  assert.deepEqual(registry.sources.filter(source => source.sourceType === "project-gutenberg").map(source => source.sourceId).sort(), expected.sort());
  for (const source of registry.sources.filter(item => item.sourceType === "project-gutenberg")) {
    assert.equal(source.rightsJurisdiction, "United States");
    assert.equal(source.workLicense, "Public domain in the USA");
    assert.equal(source.sourceUrl, source.ebookId === 4791
      ? "https://www.gutenberg.org/ebooks/4791.txt.utf-8"
      : `https://www.gutenberg.org/cache/epub/${source.ebookId}/pg${source.ebookId}.txt`);
    assert.equal(source.rightsProofUrl, `https://www.gutenberg.org/ebooks/${source.ebookId}`);
  }
  const expanded = registry.sources.filter(source => [
    "project-gutenberg-da-det-graa-hus-12987",
    "project-gutenberg-da-stuk-12698",
    "project-gutenberg-el-erga-poiimata-pez-34169",
    "project-gutenberg-el-fthinoporo-20175",
    "project-gutenberg-no-sult-30027"
  ].includes(source.sourceId));
  assert.equal(expanded.length, 5);
  for (const source of expanded) {
    assert.equal(source.additionalRightsEvidence.jurisdiction, "Brazil");
    assert.equal(source.additionalRightsEvidence.law, "Lei 9.610/1998");
    assert.equal(source.additionalRightsEvidence.article, 41);
    assert.equal(source.additionalRightsEvidence.termYears, 70);
    assert.equal(source.additionalRightsEvidence.proofUrl, "https://www.planalto.gov.br/ccivil_03/leis/l9610.htm");
    assert.equal(source.additionalRightsEvidence.publicDomainFrom, `${source.authorDeathYear+71}-01-01`);
    assert.ok(Date.parse(source.additionalRightsEvidence.publicDomainFrom+"T00:00:00.000Z") < Date.UTC(2026,0,1));
    assert.match(source.sourceUrl, new RegExp(`/cache/epub/${source.ebookId}/pg${source.ebookId}\\.txtimport test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { auditRuntime30AuthorizedRegistry, RUNTIME30_BASE_LANGUAGES } from "../scripts/audit-runtime30-authorized-registry.mjs";

const registryUrl = new URL("../data/external-corpus/authorized-literature-sources-v1.json", import.meta.url);

test("the closed owner allowlist has exactly 147 item-level authorized sources across all 30 languages", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  const report = auditRuntime30AuthorizedRegistry(registry);
  assert.equal(report.valid, true, report.errors.join("\n"));
  assert.equal(report.languageCount, 30);
  assert.equal(report.missingLanguages.length, 0);
  assert.equal(report.sourceCount, 147);
  assert.deepEqual([...report.languagesBelowFourSources].sort(), ["cs","id","ro","sv","tr"]);
  assert.equal(report.perLanguage.id, 3);
  assert.equal(report.perLanguage.tr, 2);
  assert.equal(report.perLanguage.da, 4);
  assert.equal(report.perLanguage.el, 4);
  assert.equal(report.perLanguage.no, 4);
  assert.deepEqual(Object.keys(report.perLanguage).sort(), [...RUNTIME30_BASE_LANGUAGES].sort());
  const types = registry.sources.reduce((counts, source) => (counts[source.sourceType] = (counts[source.sourceType] ?? 0) + 1, counts), {});
  assert.deepEqual(types, {
    "cc0-repository-file": 102,
    "common-voice-sentence-collector": 31,
    "project-gutenberg": 12,
    "commons-public-domain-scan": 1,
    "librivox-indonesia-metadata": 1
  });
  const librivox = registry.sources.find(source => source.sourceType === "librivox-indonesia-metadata");
  assert.equal(librivox.sourceId, "librivox-indonesia-metadata-train-id");
  assert.equal(librivox.blobSha256, "f8269deca88ca1a90efc485e70f160a83151c988dff6ab30b5be14614f04d077");
  assert.match(librivox.sourceScope, /language=id \(Indonesian; ISO 639-3 ind\) only/u);
});

test("the one authorized Indonesian scan is pinned to a bounded OCR page window", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  const scan = registry.sources.find(item => item.sourceId === "commons-id-si-djamin-dan-si-djohan-1918");
  assert.ok(scan);
  assert.deepEqual(scan.pdfPageRange, {from:15,to:22});
  assert.equal(scan.ocrLanguage, "ind");
  assert.equal(scan.rightsJurisdiction, "Indonesia");
});

test("the twelve authorized Project Gutenberg works remain individually pinned with exact territorial evidence", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  const expected = [
    "project-gutenberg-ro-nuvele-64597",
    "project-gutenberg-da-hans-raaskov-41956",
    "project-gutenberg-fr-voyage-centre-terre-4791",
    "project-gutenberg-es-don-quijote-2000",
    "project-gutenberg-pt-papeis-avulsos-57001",
    "project-gutenberg-it-divina-commedia-1012",
    "project-gutenberg-nl-specialiteiten-10664",
    "project-gutenberg-da-hans-raaskov-41956",
    "project-gutenberg-da-det-graa-hus-12987",
    "project-gutenberg-da-stuk-12698",
    "project-gutenberg-el-erga-poiimata-pez-34169",
    "project-gutenberg-el-fthinoporo-20175",
    "project-gutenberg-no-sult-30027"
  ];
  assert.deepEqual(registry.sources.filter(source => source.sourceType === "project-gutenberg").map(source => source.sourceId).sort(), expected.sort());
  for (const source of registry.sources.filter(item => item.sourceType === "project-gutenberg")) {
    assert.equal(source.rightsJurisdiction, "United States");
    assert.equal(source.workLicense, "Public domain in the USA");
    assert.equal(source.sourceUrl, source.ebookId === 4791
      ? "https://www.gutenberg.org/ebooks/4791.txt.utf-8"
      : `https://www.gutenberg.org/cache/epub/${source.ebookId}/pg${source.ebookId}.txt`);
, "u"));
    assert.ok(source.releaseDate);
  }
});

test("rejects any extra source ID even when its metadata otherwise resembles a pinned CC0 source", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  const copy = structuredClone(registry);
  const source = copy.sources.find(item => item.sourceType === "cc0-repository-file");
  copy.sources.push({...source, sourceId:"unauthorized-extra-source"});
  const report = auditRuntime30AuthorizedRegistry(copy);
  assert.equal(report.valid, false);
  assert.ok(report.errors.some(error => error.includes("142-item owner authorization snapshot")));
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

test("rejects registry identity drift and modified source identities", async () => {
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
