#!/usr/bin/env node
/**
 * Exact source-locale coverage audit for the 97 RUNTIME-30 catalogued tags.
 * A base-language source is never counted as evidence for a regional variant.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { LANGUAGE_CATALOG, resolveLanguageTag } from "../dist/index.js";
import { auditRuntime30AuthorizedRegistry } from "./audit-runtime30-authorized-registry.mjs";

const AREA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REGISTRY_PATH = path.join(AREA, "data", "external-corpus", "authorized-literature-sources-v1.json");

export function createRuntime30VariantSourceCoverage(registry, catalog = LANGUAGE_CATALOG, options = {}) {
  // Test-only fixture mode permits deliberate source omission to verify exact-locale fallback behavior.
  const audit = options.allowTestRegistrySubset === true
    ? { valid: true, errors: [] }
    : auditRuntime30AuthorizedRegistry(registry);
  if (!audit.valid) {
    const error = new Error("Authorized source registry failed audit: " + audit.errors.join(" | "));
    error.code = "SOURCE_REGISTRY_INVALID";
    throw error;
  }
  const unmappedSourceLocaleTags = new Set();
  for (const source of registry.sources) {
    const declaredTag = source.locale ?? source.languageBase;
    const resolution = resolveLanguageTag(declaredTag);
    if (resolution.status === "catalogued") {
      if (resolution.canonicalTag !== declaredTag ||
          resolution.baseLanguage !== source.languageBase) {
        const error = new Error("Allowlisted source locale has a canonical-tag or base-language mismatch: " + declaredTag);
        error.code = "SOURCE_LOCALE_BASE_MISMATCH";
        throw error;
      }
    } else if (resolution.status === "unsupported-variant" &&
               resolution.baseLanguage === source.languageBase) {
      // Valid BCP 47 tag, but intentionally outside the curated 97-tag product catalog.
      // Keep it visible for acquisition planning; never count it as exact catalog coverage.
      unmappedSourceLocaleTags.add(declaredTag);
    } else {
      const error = new Error("Allowlisted source locale is invalid or belongs to another base language: " + declaredTag);
      error.code = "SOURCE_LOCALE_INVALID";
      throw error;
    }
  }
  const units = catalog.flatMap(language => [
    { languageTag: language.tag, baseLanguage: language.tag, isVariant: false },
    ...language.variants.map(languageTag => ({
      languageTag, baseLanguage: language.tag, isVariant: true,
    })),
  ]).map(unit => {
    const matchingSources = registry.sources.filter(source =>
      source.languageBase === unit.baseLanguage &&
      (source.locale ?? source.languageBase) === unit.languageTag
    );
    const resolution = resolveLanguageTag(unit.languageTag);
    if (resolution.status !== "catalogued" ||
        resolution.baseLanguage !== unit.baseLanguage ||
        resolution.isVariant !== unit.isVariant) {
      throw new Error("Catalog language-tag invariant failed for " + unit.languageTag);
    }
    return Object.freeze({
      ...unit,
      exactSourceCount: matchingSources.length,
      sourceIds: Object.freeze(matchingSources.map(source => source.sourceId).sort()),
      acquisitionStatus: matchingSources.length > 0
        ? "exact-locale-source-allowlisted"
        : unit.isVariant ? "missing-exact-locale-source" : "base-language-only-no-exact-locale-source",
      trainingStatus: "not-measured-by-source-coverage-audit",
    });
  }).sort((a, b) => a.languageTag.localeCompare(b.languageTag));

  const baseLanguages = units.filter(unit => !unit.isVariant);
  const variants = units.filter(unit => unit.isVariant);
  const exactSourceTags = units.filter(unit => unit.exactSourceCount > 0);
  return Object.freeze({
    schema: "runtime30-exact-variant-source-coverage/1.0.0",
    cataloguedBaseLanguages: baseLanguages.length,
    cataloguedTags: units.length,
    exactSourceCoveredTags: exactSourceTags.length,
    exactSourceMissingTags: units.length - exactSourceTags.length,
    baseLanguagesWithAnyAuthorizedSources: baseLanguages.filter(unit =>
      registry.sources.some(source => source.languageBase === unit.baseLanguage)
    ).length,
    variantsWithExactAuthorizedSources: variants.filter(unit => unit.exactSourceCount > 0).length,
    variantsMissingExactAuthorizedSources: variants.filter(unit => unit.exactSourceCount === 0).length,
    sourceLocalesOutsideCatalog: Object.freeze([...unmappedSourceLocaleTags].sort()),
    units: Object.freeze(units),
  });
}

async function main() {
  const registry = JSON.parse(await readFile(REGISTRY_PATH, "utf8"));
  const report = createRuntime30VariantSourceCoverage(registry);
  process.stdout.write(JSON.stringify(report, null, 2) + "\n");
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch(error => {
    process.stderr.write((error?.code ?? "RUNTIME30_VARIANT_SOURCE_AUDIT_FAILED") + ": " +
      String(error?.message ?? error) + "\n");
    process.exitCode = 1;
  });
}
