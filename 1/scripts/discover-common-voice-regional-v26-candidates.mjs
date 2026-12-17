#!/usr/bin/env node
/**
 * Read-only audit of regional Common Voice Scripted Speech 26.0 datasets
 * curated by Mozilla Data Collective. This is metadata discovery only:
 * it never accepts terms, requests a download URL, or downloads an archive.
 *
 * A catalogue match is not an approved training source. Exact-locale candidates
 * remain quarantined until terms/access, archive integrity, text-only extraction,
 * speaker privacy and train/holdout overlap are reviewed.
 */
import { pathToFileURL } from "node:url";
import { LANGUAGE_CATALOG } from "../dist/index.js";

const API = "https://mozilladatacollective.com/api";
const RELEASE_PREFIX = "Common Voice Scripted Speech 26.0 -";
const REQUIRED_LICENSE = "CC0-1.0";
const REQUIRED_LICENSE_NAME = "Creative Commons Zero v1.0 Universal (CC0-1.0)";
const CC0_LICENSE_URLS = new Set([
  "https://creativecommons.org/publicdomain/zero/1.0/",
  "https://spdx.org/licenses/CC0-1.0.html"
]);
const MAX_PAGE_SIZE = 100;
const MAX_PAGES = 100;

const TARGET_BASES = new Map(
  LANGUAGE_CATALOG.map(({ tag }) => [tag, tag])
);
const TARGET_VARIANTS = new Map(
  LANGUAGE_CATALOG.flatMap(({ tag, variants }) =>
    variants.map(locale => [locale, tag])
  )
);

function fail(message, code = "MDC_REGIONAL_CATALOG_INVALID") {
  throw Object.assign(new Error(message), { code });
}

function safeOfficialUrl(value, expectedPathPrefix = "/api/") {
  let url;
  try {
    url = new URL(value);
  } catch {
    fail("MDC returned an invalid URL.", "MDC_URL_INVALID");
  }
  if (url.protocol !== "https:" || url.hostname !== "mozilladatacollective.com" ||
      !url.pathname.startsWith(expectedPathPrefix) || url.username || url.password) {
    fail("MDC returned a URL outside the official HTTPS API/dataset host.", "MDC_HOST_REJECTED");
  }
  return url;
}

async function getJson(url, fetchImpl) {
  const response = await fetchImpl(url, {
    headers: {
      accept: "application/json",
      "user-agent": "RUNTIME30-CommonVoice-Regional-Catalog-Audit/1.0"
    },
    signal: AbortSignal.timeout(45000)
  });
  if (!response.ok) {
    fail("MDC API returned HTTP " + response.status + ".", "MDC_HTTP_ERROR");
  }
  safeOfficialUrl(response.url || url, "/api/");
  let data;
  try {
    data = await response.json();
  } catch {
    fail("MDC API returned malformed JSON.", "MDC_JSON_INVALID");
  }
  return data;
}

async function getOfficialDatasetPageHtml(datasetId, fetchImpl) {
  if (typeof datasetId !== "string" || !/^[a-z0-9]{25}$/u.test(datasetId)) {
    fail("MDC public page requires an exact dataset ID.", "MDC_DATASET_PAGE_ID_INVALID");
  }
  const url = new URL("/datasets/" + encodeURIComponent(datasetId), "https://mozilladatacollective.com");
  const response = await fetchImpl(url, {
    headers: {
      accept: "text/html",
      "user-agent": "RUNTIME30-CommonVoice-Regional-Catalog-Audit/1.0"
    },
    signal: AbortSignal.timeout(45000)
  });
  if (!response.ok) {
    fail("MDC public dataset page returned HTTP " + response.status + ".", "MDC_DATASET_PAGE_HTTP_ERROR");
  }
  const finalUrl = safeOfficialUrl(response.url || url, "/datasets/");
  if (finalUrl.pathname !== url.pathname) {
    fail("MDC public dataset page redirected to a different dataset path.", "MDC_DATASET_PAGE_REDIRECT_MISMATCH");
  }
  const html = await response.text();
  if (typeof html !== "string" || html.length === 0 || Buffer.byteLength(html, "utf8") > 2 * 1024 * 1024) {
    fail("MDC public dataset page is empty or exceeds its bounded HTML budget.", "MDC_DATASET_PAGE_SIZE_INVALID");
  }
  return html;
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
    .replace(/&lt;/giu, "<")
    .replace(/&gt;/giu, ">")
    .replace(/&#(\d+);/gu, (_match, value) => String.fromCodePoint(Number(value)))
    .replace(/&#x([0-9a-f]+);/giu, (_match, value) => String.fromCodePoint(parseInt(value, 16)))
    .replace(/\s+/gu, " ")
    .trim();
}

export function buildRegionalV26CatalogUrl(page, pageSize = MAX_PAGE_SIZE) {
  if (!Number.isSafeInteger(page) || page < 1 || page > MAX_PAGES) {
    fail("page must be between 1 and " + MAX_PAGES + ".", "MDC_PAGE_INVALID");
  }
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > MAX_PAGE_SIZE) {
    fail("pageSize must be between 1 and " + MAX_PAGE_SIZE + ".", "MDC_PAGE_SIZE_INVALID");
  }
  const url = new URL(API + "/datasets");
  url.searchParams.set("task", "ASR");
  url.searchParams.set("license", REQUIRED_LICENSE);
  url.searchParams.set("pricing", "free");
  url.searchParams.set("limit", String(pageSize));
  url.searchParams.set("page", String(page));
  url.searchParams.set("sort", "newest");
  url.searchParams.set("sortDirection", "desc");
  return url;
}

export function verifyRegionalV26Summary(item) {
  const locale = item?.locale;
  const isTargetVariant = typeof locale === "string" && TARGET_VARIANTS.has(locale);
  const hasTsv = typeof item?.format === "string" && /\bTSV\b/iu.test(item.format);
  const organization = item?.organization;
  const organizationProvenance = organization && typeof organization === "object" &&
    typeof organization.name === "string" && organization.name.trim().length > 0 &&
    typeof organization.slug === "string" && organization.slug.trim().length > 0;
  if (!item || typeof item.id !== "string" || !/^[a-z0-9]{25}$/u.test(item.id) ||
      typeof item.name !== "string" || !item.name.startsWith(RELEASE_PREFIX) ||
      !isTargetVariant || item.task !== "ASR" ||
      item.licenseAbbreviation !== REQUIRED_LICENSE ||
      item.license !== REQUIRED_LICENSE_NAME ||
      !organizationProvenance || !hasTsv ||
      !Number.isSafeInteger(item.sizeBytes) || item.sizeBytes < 1) {
    return false;
  }
  try {
    const url = safeOfficialUrl(item.datasetUrl, "/datasets/");
    return url.pathname === "/datasets/" + item.id;
  } catch {
    return false;
  }
}

export function verifyRegionalV26Detail(detail, summary) {
  // Check both schema locations independently: an explicit free flag in one
  // location must never mask a paid flag or positive amount in the other.
  const explicitlyPaid = [detail?.pricing?.isPaid, detail?.isPaid].some(value => value === true);
  const positivePrice = [detail?.pricing?.basePriceCents, detail?.basePriceCents]
    .some(value => Number.isFinite(value) && value > 0);
  return detail?.id === summary.id &&
    detail?.name === summary.name &&
    detail?.locale === summary.locale &&
    detail?.task === "ASR" &&
    detail?.licenseAbbreviation === REQUIRED_LICENSE &&
    detail?.license === REQUIRED_LICENSE_NAME &&
    !explicitlyPaid &&
    !positivePrice &&
    typeof summary?.format === "string" &&
    /\bTSV\b/iu.test(summary.format) &&
    typeof detail?.format === "string" &&
    /\bMP3\b/iu.test(detail.format) &&
    Number.isSafeInteger(detail?.sizeBytes) &&
    detail.sizeBytes === summary.sizeBytes;
}

export function verifyRegionalV26SpeakerPrivacyPage(html, summary) {
  if (!summary || typeof summary.id !== "string" || typeof summary.name !== "string" ||
      typeof html !== "string" || html.length === 0) return false;
  const visible = visibleHtmlText(html).normalize("NFKC").replace(/\s+/gu, " ").trim();
  const hasExactDatasetIdentity = visible.includes(summary.id) && visible.includes(summary.name);
  const hasRestrictionSection = /Forbidden Usage/iu.test(visible);
  const prohibitsSpeakerIdentification =
    /you agree not to attempt to determine the identity of speakers in this dataset/iu.test(visible);
  return hasExactDatasetIdentity && hasRestrictionSection && prohibitsSpeakerIdentification;
}

export function verifyRegionalV26Croissant(metadata, detail) {
  return metadata?.["@type"] === "sc:Dataset" &&
    metadata?.name === detail.name &&
    metadata?.inLanguage === detail.locale &&
    CC0_LICENSE_URLS.has(metadata?.license) &&
    Array.isArray(metadata?.encodingFormat) &&
    metadata.encodingFormat.includes("audio/mpeg");
}

async function mapWithConcurrency(items, concurrency, worker) {
  if (!Number.isSafeInteger(concurrency) || concurrency < 1 || concurrency > 4) {
    fail("Metadata concurrency must be between 1 and 4.", "MDC_CONCURRENCY_INVALID");
  }
  const results = new Array(items.length);
  let nextIndex = 0;
  let firstError = null;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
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
  if (firstError) throw firstError;
  return results;
}

export async function discoverCommonVoiceRegionalV26Candidates(options = {}, dependencies = {}) {
  const fetchImpl = dependencies.fetchImpl ?? globalThis.fetch;
  if (typeof fetchImpl !== "function") fail("A fetch implementation is required.", "MDC_FETCH_UNAVAILABLE");
  const pageSize = options.pageSize ?? MAX_PAGE_SIZE;
  const maxPages = options.maxPages ?? MAX_PAGES;
  const concurrency = options.maxConcurrentMetadataAudits ?? 4;
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > MAX_PAGE_SIZE ||
      !Number.isSafeInteger(maxPages) || maxPages < 1 || maxPages > MAX_PAGES) {
    fail("Catalog pagination values are outside the supported bounds.", "MDC_PAGINATION_INVALID");
  }
  if (!Number.isSafeInteger(concurrency) || concurrency < 1 || concurrency > 4) {
    fail("Metadata concurrency must be between 1 and 4.", "MDC_CONCURRENCY_INVALID");
  }

  const summaries = [];
  let total = null;
  for (let page = 1; page <= maxPages; page++) {
    const payload = await getJson(buildRegionalV26CatalogUrl(page, pageSize), fetchImpl);
    if (!Array.isArray(payload?.items) || !Number.isSafeInteger(payload?.total) || payload.total < 0) {
      fail("MDC catalog response is missing a valid items/total pair.", "MDC_CATALOG_SCHEMA_INVALID");
    }
    if (total === null) total = payload.total;
    else if (payload.total !== total) {
      fail("MDC catalog total changed during pagination; retry the discovery.", "MDC_CATALOG_CHANGED");
    }
    summaries.push(...payload.items);
    if (summaries.length >= total) break;
    if (payload.items.length === 0) {
      fail("MDC returned an empty page before the reported catalogue total.", "MDC_CATALOG_PAGE_EMPTY");
    }
    if (page === maxPages) {
      fail("MDC catalogue exceeded the safe pagination limit.", "MDC_CATALOG_PAGE_LIMIT");
    }
  }

  const matched = summaries.filter(verifyRegionalV26Summary);
  const localeCounts = Object.create(null);
  const localeRows = [];
  for (const locale of TARGET_VARIANTS.keys()) {
    const rows = matched.filter(item => item.locale === locale);
    localeCounts[locale] = rows.length;
    for (const summary of rows) localeRows.push({ summary, languageBase: TARGET_VARIANTS.get(locale) });
  }

  const audited = await mapWithConcurrency(localeRows, concurrency, async ({ summary, languageBase }) => {
    const detailUrl = API + "/datasets/" + encodeURIComponent(summary.id);
    const pageUrl = "https://mozilladatacollective.com/datasets/" + encodeURIComponent(summary.id);
    const [detail, privacyPageHtml] = await Promise.all([
      getJson(safeOfficialUrl(detailUrl), fetchImpl),
      getOfficialDatasetPageHtml(summary.id, fetchImpl)
    ]);
    if (!verifyRegionalV26Detail(detail, summary)) {
      return { rejected: { datasetId: summary.id, locale: summary.locale, reason: "public-api-summary-mismatch" } };
    }
    if (!verifyRegionalV26SpeakerPrivacyPage(privacyPageHtml, summary)) {
      return { rejected: { datasetId: summary.id, locale: summary.locale, reason: "speaker-identification-restriction-not-verifiable" } };
    }
    const metadataUrl = API + "/datasets/" + encodeURIComponent(summary.id) + "/metadata";
    const metadata = await getJson(safeOfficialUrl(metadataUrl), fetchImpl);
    if (!verifyRegionalV26Croissant(metadata, detail)) {
      return { rejected: { datasetId: summary.id, locale: summary.locale, reason: "croissant-license-or-locale-mismatch" } };
    }
    return {
      candidate: {
        languageBase,
        locale: detail.locale,
        datasetId: detail.id,
        datasetName: detail.name,
        release: "26.0",
        organization: detail.organization,
        cataloguePricingFilter: "free",
        priceStatus: "filtered-free-public-catalog",
        license: REQUIRED_LICENSE,
        licenseUrl: metadata.license,
        task: detail.task,
        format: detail.format,
        sizeBytes: detail.sizeBytes,
        checksum: typeof detail.checksum === "string" ? detail.checksum : null,
        datasetUrl: detail.datasetUrl,
        metadataUrl,
        privacyEvidenceUrl: pageUrl,
        privacyRestriction: "speaker-identification-prohibited",
        privacyRestrictionVerified: true,
        restrictions: null,
        additionalConditions: null,
        access: {
          apiKeyRequiredForDownload: true,
          userTermsAcceptanceRequired: true,
          termsAcceptedByThisDiscovery: false,
        },
        requiredReviewBeforeTraining: [
          "review dataset-specific restrictions, forbidden usage and additional conditions",
          "accept dataset terms through the Mozilla Data Collective account",
          "verify archive SHA-256 and exact train/dev/test file inventory",
          "extract only the train partition sentence column",
          "discard speaker IDs, clip paths, audio, age, gender and accent metadata",
          "audit text-level personal/contact information",
          "check overlap with all existing Common Voice sentence sources before creating a work-level split",
        ],
        acquisitionStatus: "not-acquired",
        trainingStatus: "not-trained",
      }
    };
  });

  const candidates = audited.flatMap(item => item.candidate ? [item.candidate] : []);
  const rejected = audited.flatMap(item => item.rejected ? [item.rejected] : []);
  const exactVariantLocales = new Set(candidates.map(item => item.locale));
  return Object.freeze({
    schemaVersion: "runtime30-common-voice-regional-v26-discovery/1.0.0",
    status: "metadata-discovery-only",
    source: "Mozilla Data Collective public catalogue",
    release: "Common Voice Scripted Speech 26.0",
    priceFilter: "free",
    licenseRequired: REQUIRED_LICENSE,
    targetLanguageCount: LANGUAGE_CATALOG.length,
    targetVariantLocaleCount: TARGET_VARIANTS.size,
    catalogueItemsRead: summaries.length,
    catalogueReportedTotal: total ?? 0,
    matchingSummaryCount: matched.length,
    metadataAuditedCount: localeRows.length,
    metadataAuditConcurrency: concurrency,
    candidateCount: candidates.length,
    exactVariantLocalesFound: [...exactVariantLocales].sort(),
    exactVariantLocalesMissing: [...TARGET_VARIANTS.keys()].filter(locale => !exactVariantLocales.has(locale)),
    localeCounts,
    rejected,
    acquisitionStatus: "not-acquired",
    trainingStatus: "not-trained",
    downloadPerformed: false,
    termsAccepted: false,
    candidates
  });
}

export function regionalV26DiscoveryUsage() {
  return [
    "Audita metadatos CC0 de subconjuntos regionales Common Voice Scripted Speech 26.0.",
    "  node scripts/discover-common-voice-regional-v26-candidates.mjs",
    "La consulta es pública y solo lee metadatos; no acepta términos ni descarga datos."
  ].join("\n");
}

async function main() {
  if (process.argv.slice(2).includes("--help")) {
    process.stdout.write(regionalV26DiscoveryUsage() + "\n");
    return;
  }
  if (process.argv.length > 2) fail("No additional CLI arguments are supported.", "MDC_CLI_ARGUMENT_INVALID");
  const result = await discoverCommonVoiceRegionalV26Candidates();
  process.stdout.write(JSON.stringify({
    status: result.status,
    release: result.release,
    catalogueItemsRead: result.catalogueItemsRead,
    matchingSummaryCount: result.matchingSummaryCount,
    metadataAuditedCount: result.metadataAuditedCount,
    candidateCount: result.candidateCount,
    exactVariantLocalesFound: result.exactVariantLocalesFound,
    exactVariantLocalesMissing: result.exactVariantLocalesMissing,
    rejected: result.rejected,
    acquisitionStatus: result.acquisitionStatus,
    trainingStatus: result.trainingStatus,
    downloadPerformed: result.downloadPerformed,
    termsAccepted: result.termsAccepted,
  }, null, 2) + "\n");
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch(error => {
    process.stderr.write(String(error?.code ?? "MDC_REGIONAL_DISCOVERY_FAILED") + ": " + String(error?.message ?? error) + "\n");
    process.exitCode = 1;
  });
}
