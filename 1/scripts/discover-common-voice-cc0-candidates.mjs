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
const MDC_REQUEST_TIMEOUT_MS = 60_000;
const MDC_REQUEST_MAX_ATTEMPTS = 3;

function isTransientMdcTransportError(error, signal) {
  return signal?.aborted === true ||
    error?.name === "AbortError" ||
    error?.name === "TimeoutError" ||
    error instanceof TypeError;
}
function mdcRetryDelay(response, attempt) {
  const retryAfter = response?.headers?.get?.("retry-after");
  if (typeof retryAfter === "string" && retryAfter.trim()) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds >= 0) return Math.min(5_000, seconds * 1_000);
    const date = Date.parse(retryAfter);
    if (Number.isFinite(date)) return Math.min(5_000, Math.max(0, date - Date.now()));
  }
  return Math.min(2_000, 500 * (2 ** (attempt - 1)));
}
async function requestWithBoundedRetry(url, requestOptions, fetchImpl, label, consumeResponse) {
  let lastTransportError = null;
  for (let attempt = 1; attempt <= MDC_REQUEST_MAX_ATTEMPTS; attempt++) {
    const signal = AbortSignal.timeout(MDC_REQUEST_TIMEOUT_MS);
    try {
      const response = await fetchImpl(url, {...requestOptions, signal});
      if (!response.ok) {
        const retryable = response.status === 408 || response.status === 425 ||
          response.status === 429 || response.status >= 500;
        if (retryable && attempt < MDC_REQUEST_MAX_ATTEMPTS) {
          await new Promise(resolve => setTimeout(resolve, mdcRetryDelay(response, attempt)));
          continue;
        }
        fail(label + " HTTP " + response.status + " for " + url,
          "MDC_HTTP_ERROR");
      }
      // Consume the complete body under the same abort signal. A server that
      // stalls while streaming JSON/HTML is retried just like a failed connect.
      return await consumeResponse(response);
    } catch (error) {
      if (typeof error?.code === "string" && error.code.startsWith("MDC_")) throw error;
      if (!isTransientMdcTransportError(error, signal)) throw error;
      lastTransportError = error;
      if (attempt < MDC_REQUEST_MAX_ATTEMPTS) {
        await new Promise(resolve => setTimeout(resolve, mdcRetryDelay(null, attempt)));
        continue;
      }
    }
  }
  fail(label + " transport failed after " + MDC_REQUEST_MAX_ATTEMPTS +
    " bounded attempts: " + String(lastTransportError?.message ?? "request timeout"),
    "MDC_NETWORK_RETRIES_EXHAUSTED");
}

async function getJson(url, fetchImpl=fetch) {
  return requestWithBoundedRetry(url, {
    headers: {accept:"application/json", "user-agent":"RUNTIME30-CC0-catalog-audit/1.0"}
  }, fetchImpl, "MDC API", async response => {
    const finalUrl = safeApiUrl(response.url || url);
    if (finalUrl.pathname.startsWith("/api/") === false) fail("Unexpected MDC API redirect.", "MDC_REDIRECT_REJECTED");
    return response.json();
  });
}

async function getOfficialDatasetPageHtml(datasetId, fetchImpl) {
  if (typeof datasetId !== "string" || !/^[a-z0-9]{25}$/u.test(datasetId)) {
    fail("MDC public page requires an exact dataset ID.", "MDC_DATASET_PAGE_ID_INVALID");
  }
  const url = new URL("/datasets/" + encodeURIComponent(datasetId), "https://mozilladatacollective.com");
  return requestWithBoundedRetry(url, {
    headers: {
      accept: "text/html",
      "user-agent": "RUNTIME30-CC0-catalog-audit/1.0"
    }
  }, fetchImpl, "MDC public dataset page", async response => {
    const finalUrl = new URL(response.url || url);
    if (finalUrl.protocol !== "https:" || finalUrl.hostname !== "mozilladatacollective.com" ||
        finalUrl.pathname !== url.pathname || finalUrl.username || finalUrl.password) {
      fail("MDC public dataset page redirected outside its exact official dataset URL.", "MDC_DATASET_PAGE_REDIRECT_REJECTED");
    }
    const html = await response.text();
    if (typeof html !== "string" || html.length === 0 || Buffer.byteLength(html, "utf8") > 2 * 1024 * 1024) {
      fail("MDC public dataset page is empty or exceeds the bounded HTML budget.", "MDC_DATASET_PAGE_SIZE_INVALID");
    }
    return html;
  });
}

function visibleHtmlText(html) {
  return String(html)
    .replace(/<script\b[\s\S]*?<\/script>/giu, " ")
    .replace(/<style\b[\s\S]*?<\/style>/giu, " ")
    .replace(/<!--[\s\S]*?-->/gu, " ")
    .replace(/<[^>]*>/gu, " ")
    .replace(/&nbsp;/giu, " ")
    .replace(/&amp;/giu, "&")
    .replace(/&quot;/giu, '"')
    .replace(/&#39;|&apos;/giu, "'")
    .replace(/\s+/gu, " ")
    .trim();
}
function collectStructuredStrings(value, output, depth = 0) {
  if (depth > 16 || value === null || value === undefined) return;
  if (typeof value === "string") {
    output.push(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectStructuredStrings(item, output, depth + 1);
    return;
  }
  if (typeof value === "object") {
    for (const item of Object.values(value)) collectStructuredStrings(item, output, depth + 1);
  }
}
function readHtmlAttribute(tag, attributeName) {
  const lower = tag.toLocaleLowerCase("en");
  const attribute = attributeName.toLocaleLowerCase("en");
  let cursor = 0;
  while ((cursor = lower.indexOf(attribute, cursor)) >= 0) {
    const before = cursor === 0 ? " " : lower[cursor - 1];
    const afterName = cursor + attribute.length;
    if (!/[\s<]/u.test(before) && before !== "/" || lower[afterName] !== "=") {
      cursor = afterName;
      continue;
    }
    let valueStart = afterName + 1;
    while (/\s/u.test(tag[valueStart] ?? "")) valueStart++;
    const quote = tag[valueStart];
    if (quote === '"' || quote === "'") {
      const valueEnd = tag.indexOf(quote, valueStart + 1);
      return valueEnd < 0 ? null : tag.slice(valueStart + 1, valueEnd);
    }
    let valueEnd = valueStart;
    while (valueEnd < tag.length && !/[\s>]/u.test(tag[valueEnd])) valueEnd++;
    return tag.slice(valueStart, valueEnd);
  }
  return null;
}
function decodeHtmlAttribute(value) {
  return String(value)
    .replace(/&amp;/giu, "&")
    .replace(/&quot;/giu, '"')
    .replace(/&#39;|&apos;/giu, "'");
}
function officialDatasetPageEvidenceText(html) {
  const source = String(html);
  const output = [visibleHtmlText(source)];
  const lower = source.toLocaleLowerCase("en");
  let cursor = 0;
  while ((cursor = lower.indexOf("<meta", cursor)) >= 0) {
    const end = source.indexOf(">", cursor);
    if (end < 0) break;
    const tag = source.slice(cursor, end + 1);
    const content = readHtmlAttribute(tag, "content");
    if (content !== null) output.push(decodeHtmlAttribute(content));
    cursor = end + 1;
  }
  cursor = 0;
  while ((cursor = lower.indexOf("<script", cursor)) >= 0) {
    const openEnd = source.indexOf(">", cursor);
    if (openEnd < 0) break;
    const openTag = source.slice(cursor, openEnd + 1);
    const closeStart = lower.indexOf("</script>", openEnd + 1);
    if (closeStart < 0) break;
    const attributes = openTag.toLocaleLowerCase("en");
    const isStructuredData =
      attributes.includes('type="application/ld+json"') ||
      attributes.includes("type='application/ld+json'") ||
      attributes.includes('type="application/json"') ||
      attributes.includes("type='application/json'") ||
      attributes.includes('id="__next_data__"') ||
      attributes.includes("id='__next_data__'");
    if (isStructuredData) {
      const payload = source.slice(openEnd + 1, closeStart).trim();
      try {
        collectStructuredStrings(JSON.parse(payload), output);
      } catch {
        // Invalid structured-data blocks are excluded from rights evidence.
      }
    }
    cursor = closeStart + 9;
  }
  return output.join(" ").normalize("NFKC").replace(/\s+/gu, " ").trim();
}

export function auditCommonVoicePrivacyPage(html, summary) {
  if (!summary || typeof summary.id !== "string" || typeof html !== "string" || html.length === 0) {
    return Object.freeze({accepted:false,hasExactDatasetIdentity:false,hasExactScriptedRelease:false,
      hasRestrictionSection:false,prohibitsSpeakerIdentification:false,prohibitsDatasetRedistribution:false});
  }
  const releaseVersion = getCommonVoiceScriptedReleaseVersion(summary);
  const evidence = officialDatasetPageEvidenceText(html);
  const lower = evidence.toLocaleLowerCase("en");
  const releaseLabel = releaseVersion ? "common voice scripted speech " + releaseVersion : "";
  const releasePosition = releaseLabel ? lower.indexOf(releaseLabel) : -1;
  const releaseTail = releasePosition < 0 ? "" : lower.slice(releasePosition + releaseLabel.length);
  const suffixIsExact =
    releaseTail.length === 0 ||
    releaseTail.startsWith(" ") ||
    releaseTail.startsWith("-") ||
    (/^\d+$/u.test(releaseVersion) && releaseTail.startsWith(".0") &&
      (releaseTail.length === 2 || releaseTail[2] === " " || releaseTail[2] === "-"));
  const hasExactScriptedRelease = releasePosition >= 0 && suffixIsExact;
  const checks = {
    accepted:false,
    hasExactDatasetIdentity:evidence.includes(summary.id),
    hasExactScriptedRelease,
    hasRestrictionSection:/Forbidden Usage/iu.test(evidence),
    prohibitsSpeakerIdentification:/it is forbidden to attempt to determine the identity of speakers in the common voice datasets/iu.test(evidence),
    prohibitsDatasetRedistribution:/it is forbidden to re-host or re-share this dataset/iu.test(evidence)
  };
  checks.accepted = Object.entries(checks).filter(([key]) => key !== "accepted").every(([, value]) => value);
  return Object.freeze(checks);
}


function getCommonVoiceScriptedReleaseVersion(record) {
  if (!record || typeof record !== "object") return null;
  const fields = [
    record.name,
    record.shortDescription,
    record.longDescription,
    record.slug,
    record.filename,
    record.citeAs,
    record.version
  ].filter(value => typeof value === "string");
  const identity = fields.some(value => /\bCommon Voice\b/iu.test(value) ||
    /\bCV(?:\s+Scripted)?(?:\s+Speech)?\s*[- ]?\d+(?:\.\d+)?\b/iu.test(value));
  if (!identity || fields.some(value => /\bSpontaneous Speech\b/iu.test(value))) return null;
  const versions = new Set();
  for (const value of fields) {
    for (const pattern of [
      /\bCommon Voice Scripted Speech\s+(\d+(?:\.\d+)?)/giu,
      /\bCV(?:\s+Scripted)?(?:\s+Speech)?\s*[- ]?(\d+(?:\.\d+)?)/giu,
      /\bversion\s+(\d+(?:\.\d+)?)/giu,
      /\bmcv-[a-z0-9-]+-v(\d+(?:\.\d+)?)/giu
    ]) {
      for (const match of value.matchAll(pattern)) {
        const release = match[1];
        versions.add(release.includes(".") ? release : release + ".0");
      }
    }
  }
  return versions.size === 1 ? String(Number([...versions][0])) : null;
}
export function isCommonVoiceScriptedRelease(record) {
  return getCommonVoiceScriptedReleaseVersion(record) !== null;
}
export function verifyCommonVoicePrivacyPage(html, summary) {
  return auditCommonVoicePrivacyPage(html, summary).accepted;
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
  url.searchParams.set("task","ASR");
  url.searchParams.set("license","CC0-1.0");
  return url;
}
export function classifyAccessPricing(record) {
  if (!record || typeof record !== "object") return Object.freeze({verified:false,status:"unknown",paymentRequired:null,priceAmountsCents:[]});
  const flags=[record.pricing?.isPaid,record.isPaid].filter(value=>typeof value==="boolean");
  const amounts=[record.pricing?.basePriceCents,record.basePriceCents,record.pricing?.totalPriceCents,record.totalPriceCents]
    .filter(value=>typeof value==="number"&&Number.isFinite(value)&&value>=0);
  const paid=flags.includes(true),free=flags.includes(false),positive=amounts.some(value=>value>0);
  if ((paid&&free)||(free&&positive)) return Object.freeze({verified:false,status:"contradictory",paymentRequired:null,priceAmountsCents:amounts});
  if (paid||positive) return Object.freeze({verified:true,status:"compensated",paymentRequired:true,priceAmountsCents:amounts});
  if (free) return Object.freeze({verified:true,status:"free",paymentRequired:false,priceAmountsCents:amounts});
  return Object.freeze({verified:false,status:"unknown",paymentRequired:null,priceAmountsCents:amounts});
}

export function verifySummary(item) {
  return item && typeof item.id === "string" &&
    typeof item.name === "string" && isCommonVoiceScriptedRelease(item) &&
    typeof item.locale === "string" &&
    item.licenseAbbreviation === "CC0-1.0" &&
    item.license === "Creative Commons Zero v1.0 Universal (CC0-1.0)" &&
    item.task === "ASR";
}
export function verifyDetail(detail, summary) {
  const detailAccess=classifyAccessPricing(detail);
  const summaryAccess=classifyAccessPricing(summary);
  return detail?.id === summary.id &&
    detail?.name === summary.name &&
    detail?.locale === summary.locale &&
    detail?.licenseAbbreviation === "CC0-1.0" &&
    detail?.license === "Creative Commons Zero v1.0 Universal (CC0-1.0)" &&
    detail?.task === "ASR" &&
    getCommonVoiceScriptedReleaseVersion(detail) !== null &&
    getCommonVoiceScriptedReleaseVersion(detail) === getCommonVoiceScriptedReleaseVersion(summary) &&
    detailAccess.verified &&
    (!summaryAccess.verified || summaryAccess.status===detailAccess.status);
}
export function verifyCroissant(metadata, detail) {
  const expectedUrl = "https://mozilladatacollective.com/datasets/" + encodeURIComponent(detail?.id ?? "");
  return metadata?.["@type"] === "sc:Dataset" &&
    metadata?.["@id"] === expectedUrl &&
    metadata?.inLanguage === detail.locale &&
    CC0_URLS.has(metadata?.license) &&
    typeof metadata?.name === "string" &&
    metadata.name === detail?.name &&
    getCommonVoiceScriptedReleaseVersion(detail) !== null &&
    typeof metadata?.version === "string" &&
    metadata.version.trim().length > 0 &&
    metadata?.["rai:mlTask"] === "ASR" &&
    Array.isArray(metadata?.encodingFormat) &&
    metadata.encodingFormat.includes("audio/mpeg");
}
export async function discoverCommonVoiceCandidates({fetchImpl=fetch,maxConcurrentMetadataAudits=4}={}) {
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
    const pageUrl = "https://mozilladatacollective.com/datasets/" + encodeURIComponent(summary.id);
    const [detail, privacyPageHtml] = await Promise.all([
      getJson(safeApiUrl(API+"/datasets/"+encodeURIComponent(summary.id)),fetchImpl),
      getOfficialDatasetPageHtml(summary.id,fetchImpl)
    ]);
    if (!verifyDetail(detail,summary)) {
      return {detailRejected:{id:summary.id,summaryName:summary.name,summaryLocale:summary.locale,summaryLicense:summary.licenseAbbreviation,detailName:detail?.name,detailLocale:detail?.locale,detailLicense:detail?.licenseAbbreviation,detailTask:detail?.task}};
    }
    const privacyAudit = auditCommonVoicePrivacyPage(privacyPageHtml, detail);
    if (!privacyAudit.accepted) {
      return {privacyRejected:{id:summary.id,name:summary.name,locale:summary.locale,
        reason:"speaker-identification-or-redistribution-restriction-not-verifiable",checks:privacyAudit}};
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
      version:getCommonVoiceScriptedReleaseVersion(detail),
      datasetVersion:getCommonVoiceScriptedReleaseVersion(detail),
      metadataVersion:String(metadata.version),
      licenseAbbreviation:detail.licenseAbbreviation,
      licenseUrl:metadata.license,
      accessPricing:classifyAccessPricing(detail),
      paymentRequired:classifyAccessPricing(detail).paymentRequired,
      accessStatus:classifyAccessPricing(detail).status==="compensated"?"payment-and-owner-terms-review-required":"owner-terms-review-required",
      trainingAuthorized:false,
      task:detail.task,
      format:detail.format ?? null,
      encodingFormat:metadata.encodingFormat,
      sizeBytes:detail.sizeBytes ?? null,
      checksum:detail.checksum ?? null,
      createdAt:detail.createdAt ?? null,
      datasetUrl:detail.datasetUrl ?? metadata.url ?? null,
      restrictions:detail.restrictions ?? null,
      forbiddenUsage:[
        "It is forbidden to attempt to determine the identity of speakers in the Common Voice datasets.",
        "It is forbidden to re-host or re-share this dataset."
      ],
      additionalConditions:detail.additionalConditions ?? null,
      privacyEvidenceUrl:pageUrl,
      privacyRestriction:"speaker-identification-prohibited",
      rehostingProhibited:true,
      privacyRestrictionVerified:true,
      additionalConditionsReviewRequired:true,
      requiresOwnerTermsAcceptance:true,
      termsAcceptedByThisDiscovery:false,
      downloadPerformed:false,
      requiredReviewBeforeTraining:[
        "review the current dataset-specific terms and all additional conditions before access",
        "accept dataset terms only through the owner-controlled Mozilla Data Collective account",
        "verify archive SHA-256 and exact train/dev/test inventory",
        "extract only the train partition sentence column; exclude dev/test and all audio",
        "discard speaker identifiers, clip paths, age, gender, accent and other speaker metadata",
        "audit text-level personal/contact information and duplicates",
        "check overlap against every existing Common Voice source and by-work holdout"
      ],
      metadataUrl:API+"/datasets/"+encodeURIComponent(detail.id)+"/metadata",
      rightsEvidenceUrl:"https://common-voice.github.io/common-voice-docs/en/datasets/data-rights/"
    }};
  });
  const detailed = audited.flatMap(item => item.candidate ? [item.candidate] : []);
  const detailRejected = audited.flatMap(item => item.detailRejected ? [item.detailRejected] : []).slice(0,5);
  const metadataRejected = audited.flatMap(item => item.metadataRejected ? [item.metadataRejected] : []).slice(0,5);
  const privacyRejected = audited.flatMap(item => item.privacyRejected ? [item.privacyRejected] : []).slice(0,20);
  const freeAccessCandidateCount = detailed.filter(item=>item.accessPricing.status==="free").length;
  const paymentRequiredCandidateCount = detailed.filter(item=>item.accessPricing.status==="compensated").length;
  const coverage = new Set(detailed.map(item=>item.languageBase));
  const exactLocales = new Set(detailed.map(item=>item.locale));
  const targetLocales = new Set(TARGETS.flatMap(target=>target.locales));
  const variantLocales = new Set(TARGETS.flatMap(target=>target.locales.filter(locale=>locale!==target.language)));
  return {
    schemaVersion:"1.1.0",
    registryType:"discovery-candidates-not-training-allowlist",
    generatedAt:new Date().toISOString(),
    source:"Mozilla Data Collective public catalog",
    release:"Common Voice Scripted Speech (all matching CC0 releases)",
    releaseVersions:[...new Set(detailed.map(item=>item.version))].sort((a,b)=>
      Number(a)-Number(b) || a.localeCompare(b)),
    licenseRequired:"CC0-1.0",
    targetLanguageCount:TARGETS.length,
    catalogDatasetCount:summaries.length,
    releaseCandidateCount:candidates.length,
    metadataAuditConcurrency:maxConcurrentMetadataAudits,
    auditedCandidateCount:matched.length,
    summaryLocaleCounts,
    detailRejected,
    metadataRejected,
    privacyRejected,
    privacyRejectedCount:audited.filter(item=>item.privacyRejected).length,
    freeAccessCandidateCount,
    paymentRequiredCandidateCount,
    trainingAuthorizedCandidateCount:0,
    downloadPerformed:false,
    termsAccepted:false,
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
  const result=await discoverCommonVoiceCandidates();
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
    privacyRejected:result.privacyRejected,
    privacyRejectedCount:result.privacyRejectedCount,
    freeAccessCandidateCount:result.freeAccessCandidateCount,
    paymentRequiredCandidateCount:result.paymentRequiredCandidateCount,
    trainingAuthorizedCandidateCount:result.trainingAuthorizedCandidateCount,
    downloadPerformed:result.downloadPerformed,
    termsAccepted:result.termsAccepted,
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
