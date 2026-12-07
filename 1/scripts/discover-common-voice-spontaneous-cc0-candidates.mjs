#!/usr/bin/env node
import {writeFile} from "node:fs/promises";

const API = "https://mozilladatacollective.com/api";
const CC0_URLS = new Set(["https://creativecommons.org/publicdomain/zero/1.0/","https://spdx.org/licenses/CC0-1.0.html"]);
export const RUNTIME30_COMMON_VOICE_TARGETS = Object.freeze([
  {language:"en", locales:["en","en-US","en-GB","en-CA","en-AU"]},
  {language:"zh", locales:["zh","zh-Hans","zh-Hant","zh-Hans-CN","zh-Hant-TW","zh-Hant-HK","zh-CN","zh-TW","zh-HK"]},
  {language:"es", locales:["es","es-ES","es-MX","es-AR","es-419"]},
  {language:"fr", locales:["fr","fr-FR","fr-CA","fr-BE"]},
  {language:"de", locales:["de","de-DE","de-AT","de-CH"]},
  {language:"ru", locales:["ru","ru-RU","ru-UA"]},
  {language:"ja", locales:["ja","ja-JP"]},
  {language:"pt", locales:["pt","pt-BR","pt-PT"]},
  {language:"it", locales:["it","it-IT","it-CH"]},
  {language:"ar", locales:["ar","ar-EG","ar-SA","ar-MA","ar-AE"]},
  {language:"ko", locales:["ko","ko-KR","ko-KP"]},
  {language:"nl", locales:["nl","nl-NL","nl-BE"]},
  {language:"hi", locales:["hi","hi-IN"]},
  {language:"bn", locales:["bn","bn-BD","bn-IN"]},
  {language:"ur", locales:["ur","ur-PK","ur-IN"]},
  {language:"tr", locales:["tr","tr-TR"]},
  {language:"pl", locales:["pl","pl-PL"]},
  {language:"sv", locales:["sv","sv-SE","sv-FI"]},
  {language:"fa", locales:["fa","fa-IR","fa-AF"]},
  {language:"id", locales:["id","id-ID"]},
  {language:"vi", locales:["vi","vi-VN"]},
  {language:"el", locales:["el","el-GR","el-CY"]},
  {language:"he", locales:["he","he-IL"]},
  {language:"uk", locales:["uk","uk-UA"]},
  {language:"ro", locales:["ro","ro-RO","ro-MD"]},
  {language:"cs", locales:["cs","cs-CZ"]},
  {language:"th", locales:["th","th-TH"]},
  {language:"da", locales:["da","da-DK"]},
  {language:"no", locales:["no","no-NO","nb","nb-NO","nn","nn-NO"]},
  {language:"ta", locales:["ta","ta-IN","ta-LK","ta-SG"]}
]);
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
export async function discoverCommonVoiceSpontaneousCandidates({fetchImpl=fetch}={}) {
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
  const detailed = [];
  const summaryLocaleCounts = Object.create(null);
  const detailRejected = [];
  const metadataRejected = [];
  for (const target of TARGETS) {
    for (const locale of target.locales) {
      const matches = candidates.filter(item => item.locale === locale);
      summaryLocaleCounts[locale] = matches.length;
      for (const summary of matches) {
        const detail = await getJson(safeApiUrl(API+"/datasets/"+encodeURIComponent(summary.id)),fetchImpl);
        if (!verifyDetail(detail,summary)) {
          if (detailRejected.length < 5) detailRejected.push({id:summary.id,summaryName:summary.name,summaryLocale:summary.locale,summaryLicense:summary.licenseAbbreviation,detailName:detail?.name,detailLocale:detail?.locale,detailLicense:detail?.licenseAbbreviation,detailTask:detail?.task});
          continue;
        }
        const metadata = await getJson(safeApiUrl(API+"/datasets/"+encodeURIComponent(summary.id)+"/metadata"),fetchImpl);
        if (!verifyCroissant(metadata,detail)) {
          if (metadataRejected.length < 5) metadataRejected.push({id:summary.id,name:detail.name,locale:detail.locale,type:metadata?.["@type"],inLanguage:metadata?.inLanguage,license:metadata?.license,version:metadata?.version,encodingFormat:metadata?.encodingFormat});
          continue;
        }
        detailed.push({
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
        });
      }
    }
  }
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
