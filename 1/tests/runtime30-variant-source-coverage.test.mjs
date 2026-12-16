import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { LANGUAGE_CATALOG } from "../dist/index.js";
import { createRuntime30VariantSourceCoverage } from "../scripts/audit-runtime30-variant-source-coverage.mjs";

const registryUrl = new URL("../data/external-corpus/authorized-literature-sources-v1.json", import.meta.url);

test("reports exact allowlisted locale sources across all 97 catalogued tags without base-language fallback", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  const report = createRuntime30VariantSourceCoverage(registry);
  assert.equal(report.cataloguedBaseLanguages, 30);
  assert.equal(report.cataloguedTags, 97);
  assert.equal(report.baseLanguagesWithAnyAuthorizedSources, 30);
  assert.equal(report.exactSourceCoveredTags + report.exactSourceMissingTags, 97);
  assert.equal(report.variantsWithExactAuthorizedSources + report.variantsMissingExactAuthorizedSources, 67);
  assert.ok(report.variantsMissingExactAuthorizedSources > 0);
  assert.equal(report.units.find(unit => unit.languageTag === "zh")?.exactSourceCount, 0);
  assert.ok(report.units.find(unit => unit.languageTag === "zh-Hans")?.exactSourceCount > 0);
  assert.equal(report.units.find(unit => unit.languageTag === "es-AR")?.exactSourceCount, 0);
});

test("rejects a registry that does not pass the canonical source and license audit", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  registry.sources[0].sourceCommit = "main";
  assert.throws(() => createRuntime30VariantSourceCoverage(registry), {
    code: "SOURCE_REGISTRY_INVALID",
  });
});

test("never treats a base-language source as an exact regional variant source", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  const withoutUsEnglish = structuredClone(registry);
  withoutUsEnglish.sources = withoutUsEnglish.sources.filter(source =>
    source.locale !== "en-US"
  );
  const report = createRuntime30VariantSourceCoverage(withoutUsEnglish, LANGUAGE_CATALOG, { allowTestRegistrySubset: true });
  assert.equal(report.units.find(unit => unit.languageTag === "en-US")?.exactSourceCount, 0);
  assert.equal(report.units.find(unit => unit.languageTag === "en")?.exactSourceCount > 0, true);
});

test("pins the audited exact-locale allowlist coverage so base-language fallbacks cannot inflate it", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  const report = createRuntime30VariantSourceCoverage(registry);
  const covered = report.units
    .filter(unit => unit.exactSourceCount > 0)
    .map(unit => unit.languageTag)
    .sort();
  const expectedCovered = [
    "ar", "bn", "cs", "da", "de", "de-AT", "de-DE", "el", "en", "en-AU",
    "en-CA", "en-GB", "en-US", "es", "es-ES", "es-MX", "fa", "fr", "fr-CA",
    "fr-FR", "he", "hi", "id", "it", "ja", "ko", "nl", "no", "pl", "pt",
    "pt-BR", "pt-PT", "ro", "ru", "sv", "sv-SE", "ta", "th", "tr", "uk",
    "ur", "vi", "zh-CN", "zh-Hans", "zh-Hant", "nb-NO", "nn-NO"
  ].sort();
  assert.deepEqual(covered, expectedCovered);
  assert.equal(report.exactSourceCoveredTags, 47);
  assert.equal(report.exactSourceMissingTags, 50);
  assert.equal(report.variantsWithExactAuthorizedSources, 18);
  assert.equal(report.variantsMissingExactAuthorizedSources, 49);
  const bokmal = report.units.find(unit => unit.languageTag === "nb-NO");
  assert.equal(bokmal?.exactSourceCount, 2,
    "Common Voice nb-NO plus the explicitly Bokmål-marked Sult work must map to nb-NO");
  assert.ok(bokmal?.sourceIds.includes("project-gutenberg-no-sult-30027"));
  assert.equal(report.units.find(unit => unit.languageTag === "nn-NO")?.exactSourceCount, 1,
    "Nynorsk remains separate; Bokmål must never be merged into nn-NO");
  for (const unit of report.units) {
    assert.equal(
      unit.acquisitionStatus === "exact-locale-source-allowlisted",
      unit.exactSourceCount > 0,
      "exact locale evidence must agree for " + unit.languageTag
    );
    assert.equal(unit.trainingStatus, "not-measured-by-source-coverage-audit");
  }
});

test("reports valid source locales outside the curated 97-tag catalog without counting them as exact coverage", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  const extended = structuredClone(registry);
  const source = extended.sources.find(item => item.languageBase === "en" && item.locale === "en-US");
  assert.ok(source);
  source.locale = "en-IE";
  const report = createRuntime30VariantSourceCoverage(extended);
  assert.ok(report.sourceLocalesOutsideCatalog.includes("en-IE"));
  assert.equal(report.units.find(unit => unit.languageTag === "en-US")?.exactSourceCount, 0);
  assert.equal(report.units.find(unit => unit.languageTag === "en")?.exactSourceCount > 0, true);
});
