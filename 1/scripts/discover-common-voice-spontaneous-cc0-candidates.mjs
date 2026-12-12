#!/usr/bin/env node
import {writeFile} from "node:fs/promises";
import {LANGUAGE_CATALOG} from "../dist/index.js";

const API = "https://mozilladatacollective.com/api";
const CC0_URLS = new Set(["https://creativecommons.org/publicdomain/zero/1.0/","https://spdx.org/licenses/CC0-1.0.html"]);
export const RUNTIME30_COMMON_VOICE_TARGETS = Object.freeze(
  LANGUAGE_CATALOG.map(({tag,variants})=>Object.freeze({
    language:tag,
    locales:Object.freeze([tag,...variants])
  }))
);
const TARGETS = RUNTIME30_COMMON_VOICE_TARGETS;
const RELEASE = /^Common Voice Spontaneous Speech 5\.0(?:\s|$)/iu;

function fail(message, code="MDC_CATALOG_INVALID") {
  throw Object.assign(new Error(message), {code});
}
function safeApiUrl(value) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.hostname !== "mozilladatacollective.com") {
    fail("MDC API returned a URL outside the official HTTPS host.", "MDC_HOST_REJECTED");
  }
  return url;
}
async function getJson(url, fetchImpl=fetch) {
  const response = await fetchImpl(url, {
    headers: {accept:"application/json", "user-agent":"RUNTIME30-CC0-spontaneous-catalog-audit/1.0"},
    signal: AbortSignal.timeout(45000)
  });
  if (!response.ok) fail("MDC API HTTP "+response.status+" for "+url, "MDC_HTTP_ERROR");
  const finalUrl = safeApiUrl(response.url || url);
  if (finalUrl.pathname.startsWith("/api/") === false) fail("Unexpected MDC API redirect.", "MDC_REDIRECT_REJECTED");
  return response.json();
}

async function mapWithConcurrency(items, concurrency, worker) {
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 4) {
    fail("maxConcurrentMetadataAudits must be an integer between 1 and 4.", "MDC_CONCURRENCY_INVALID");
  }
  const results = new Array(items.length);
  let nextIndex = 0;
  let firstError = null;
  const workers = Array.from({length: Math.min(concurrency, items.length)}, async () => {
    while (firstError === null) {
      const index = nextIndex++;
      if (index >= items.length) return;
      try {
        results[index] = await worker(items[index], index);
      } catch (error) {
        if (firstError === null) firstError = error;
      }
    }
  });
  await Promise.all(workers);
  if (firstError !== null) throw firstError;
  return results;
}

function datasetListUrl(page) {
  const url = new URL(API+"/datasets");
  url.searchParams.set("limit","100");
  url.searchParams.set("page",String(page));
  // Fetch the complete public catalog and apply all rights/release filters locally.
  // This avoids API array-filter encoding differences and prevents silent omissions.
  return url;
}
export function verifySummary(item) {
  return item && typeof item.id === "string" &&
    typeof item.name === "string" && RELEASE.test(item.name) &&
    typeof item.locale === "string" &&
    item.licenseAbbreviation === "CC0-1.0" &&
    item.license === "Creative Commons Zero v1.0 Universal (CC0-1.0)" &&
    item.task === "ASR";
}
function verifyDetail(detail, summary) {
  return detail?.id === summary.id &&
    detail?.locale === summary.locale &&
    detail?.licenseAbbreviation === "CC0-1.0" &&
    detail?.license === "Creative Commons Zero v1.0 Universal (CC0-1.0)" &&
    detail?.task === "ASR" &&
    RELEASE.test(detail?.name ?? "");
}
export function verifyCroissant(metadata, detail) {
  return metadata?.["@type"] === "sc:Dataset" &&
    metadata?.inLanguage === detail.locale &&
    CC0_URLS.has(metadata?.license) &&
    typeof metadata?.name === "string" && RELEASE.test(metadata.name) &&
    Array.isArray(metadata?.encodingFormat) &&
    metadata.encodingFormat.includes("audio/mpeg");
}
export async function discoverCommonVoiceSpontaneousCandidates({fetchImpl=fetch,maxConcurrentMetadataAudits=4}={}) {
  if(!Number.isInteger(maxConcurrentMetadataAudits)||maxConcurrentMetadataAudits<1||maxConcurrentMetadataAudits>4){
    fail("maxConcurrentMetadataAudits must be an integer between 1 and 4.","MDC_CONCURRENCY_INVALID");
  }
  const summaries = [];
  let page = 1, total = Infinity;
  while (summaries.length < total) {
    const result = await getJson(datasetListUrl(page),fetchImpl);
    if (!Array.isArray(result.items) || !Number.isSafeInteger(result.total)) fail("MDC catalog response has no valid items/total.");
    total = result.total;
    summaries.push(...result.items);
    if (result.items.length === 0 || summaries.length >= total) break;
    page++;
    if (page > 100) fail("MDC catalog pagination exceeded safety bound.");
  }
  const candidates = summaries.filter(verifySummary);
  const summaryLocaleCounts = Object.create(null);
  const matched = [];
  const seenTargetLocales = new Set();
  for (const target of TARGETS) {
    for (const locale of target.locales) {
      if (seenTargetLocales.has(locale)) fail("A target locale maps to more than one base language: "+locale, "MDC_TARGET_LOCALE_DUPLICATE");
      seenTargetLocales.add(locale);
      const localeMatches = candidates.filter(item => item.locale === locale);
      summaryLocaleCounts[locale] = localeMatches.length;
      for (const summary of localeMatches) matched.push({target, locale, summary});
    }
  }
  const audited = await mapWithConcurrency(matched, maxConcurrentMetadataAudits, async ({target, locale, summary}) => {
    const detail = await getJson(safeApiUrl(API+"/datasets/"+encodeURIComponent(summary.id)),fetchImpl);
    if (!verifyDetail(detail,summary)) {
      return {detailRejected:{id:summary.id,summaryName:summary.name,summaryLocale:summary.locale,summaryLicense:summary.licenseAbbreviation,detailName:detail?.name,detailLocale:detail?.locale,detailLicense:detail?.licenseAbbreviation,detailTask:detail?.task}};
    }
    const metadata = await getJson(safeApiUrl(API+"/datasets/"+encodeURIComponent(summary.id)+"/metadata"),fetchImpl);
    if (!verifyCroissant(metadata,detail)) {
      return {metadataRejected:{id:summary.id,name:detail.name,locale:detail.locale,type:metadata?.["@type"],inLanguage:metadata?.inLanguage,license:metadata?.license,version:metadata?.version,encodingFormat:metadata?.encodingFormat}};
    }
    return {candidate:{
      languageBase:target.language,
      locale,
      datasetId:detail.id,
      slug:detail.slug ?? null,
      name:detail.name,
      version:"5.0",
      croissantSchemaVersion:metadata.version ?? null,
      licenseAbbreviation:detail.licenseAbbreviation,
      licenseUrl:metadata.license,
      task:detail.task,
      format:detail.format ?? null,
      encodingFormat:metadata.encodingFormat,
      sizeBytes:detail.sizeBytes ?? null,
      checksum:detail.checksum ?? null,
      createdAt:detail.createdAt ?? null,
      datasetUrl:detail.datasetUrl ?? metadata.url ?? null,
      restrictions:detail.restrictions ?? null,
      forbiddenUsage:detail.forbiddenUsage ?? null,
      additionalConditions:detail.additionalConditions ?? null,
      metadataUrl:API+"/datasets/"+encodeURIComponent(detail.id)+"/metadata",
      rightsEvidenceUrl:"https://common-voice.github.io/common-voice-docs/en/datasets/data-rights/"
    }};
  });
  const detailed = audited.flatMap(item => item.candidate ? [item.candidate] : []);
  const detailRejected = audited.flatMap(item => item.detailRejected ? [item.detailRejected] : []).slice(0,5);
  const metadataRejected = audited.flatMap(item => item.metadataRejected ? [item.metadataRejected] : []).slice(0,5);
  const coverage = new Set(detailed.map(item=>item.languageBase));
  const exactLocales = new Set(detailed.map(item=>item.locale));
  const targetLocales = new Set(TARGETS.flatMap(target=>target.locales));
  const variantLocales = new Set(TARGETS.flatMap(target=>target.locales.filter(locale=>locale!==target.language)));
  return {
    schemaVersion:"1.1.0",
    registryType:"discovery-candidates-not-training-allowlist",
    generatedAt:new Date().toISOString(),
    source:"Mozilla Data Collective public catalog",
    release:"Common Voice Spontaneous Speech 5.0",
    licenseRequired:"CC0-1.0",
    targetLanguageCount:TARGETS.length,
    catalogDatasetCount:summaries.length,
    releaseCandidateCount:candidates.length,
    metadataAuditConcurrency:maxConcurrentMetadataAudits,
    auditedCandidateCount:matched.length,
    summaryLocaleCounts,
    detailRejected,
    metadataRejected,
    languagesWithVerifiedCatalogMetadata:coverage.size,
    languagesMissing:TARGETS.filter(target=>!coverage.has(target.language)).map(target=>target.language),
    targetLocaleCount:targetLocales.size,
    localesWithVerifiedCatalogMetadata:exactLocales.size,
    localesMissing:[...targetLocales].filter(locale=>!exactLocales.has(locale)),
    targetVariantLocaleCount:variantLocales.size,
    variantsWithVerifiedCatalogMetadata:[...variantLocales].filter(locale=>exactLocales.has(locale)).length,
    variantLocalesMissing:[...variantLocales].filter(locale=>!exactLocales.has(locale)),
    acquisitionStatus:"not-acquired",
    trainingStatus:"not-trained",
    candidates:detailed
  };
}
async function main() {
  const args=process.argv.slice(2);
  const outputArg=args.find(value=>value.startsWith("--output="));
  if(args.some(value=>value!=="--check"&&!value.startsWith("--output="))) fail("Only --check and --output=PATH are supported.","INVALID_ARGUMENT");
  const result=await discoverCommonVoiceSpontaneousCandidates();
  const json=JSON.stringify(result,null,2)+"\n";
  if(outputArg) await writeFile(outputArg.slice("--output=".length),json,{encoding:"utf8",flag:"wx",mode:0o600});
  process.stdout.write(JSON.stringify({
    release:result.release,
    catalogDatasetCount:result.catalogDatasetCount,
    releaseCandidateCount:result.releaseCandidateCount,
    metadataAuditConcurrency:result.metadataAuditConcurrency,
    auditedCandidateCount:result.auditedCandidateCount,
    summaryLocaleCounts:result.summaryLocaleCounts,
    detailRejected:result.detailRejected,
    metadataRejected:result.metadataRejected,
    languagesWithVerifiedCatalogMetadata:result.languagesWithVerifiedCatalogMetadata,
    targetLanguageCount:result.targetLanguageCount,
    languagesMissing:result.languagesMissing,
    targetLocaleCount:result.targetLocaleCount,
    localesWithVerifiedCatalogMetadata:result.localesWithVerifiedCatalogMetadata,
    localesMissing:result.localesMissing,
    targetVariantLocaleCount:result.targetVariantLocaleCount,
    variantsWithVerifiedCatalogMetadata:result.variantsWithVerifiedCatalogMetadata,
    variantLocalesMissing:result.variantLocalesMissing,
    candidateDatasetCount:result.candidates.length,
    acquisitionStatus:result.acquisitionStatus,
    trainingStatus:result.trainingStatus,
    outputWritten:Boolean(outputArg)
  },null,2)+"\n");
}
if (import.meta.url === new URL(process.argv[1],"file:").href) {
  main().catch(error=>{process.stderr.write((error.code??"ERROR")+": "+error.message+"\n");process.exitCode=1;});
}
