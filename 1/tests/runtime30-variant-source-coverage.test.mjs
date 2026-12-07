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
  const report = createRuntime30VariantSourceCoverage(withoutUsEnglish, LANGUAGE_CATALOG);
  assert.equal(report.units.find(unit => unit.languageTag === "en-US")?.exactSourceCount, 0);
  assert.equal(report.units.find(unit => unit.languageTag === "en")?.exactSourceCount > 0, true);
});
