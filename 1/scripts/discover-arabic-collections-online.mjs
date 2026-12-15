#!/usr/bin/env node
/**
 * Read-only metadata discovery for Arabic Collections Online (ACO).
 *
 * ACO states that it selects out-of-copyright books and that NYU has reviewed
 * publication-country copyright rules. This script records that provider
 * statement as a candidate lead only. It never fetches PDFs, OCR, book text,
 * IIIF images, or training data, and never authorizes a source for training.
 */
import { realpath, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const API_ORIGIN = "https://sites.dlib.nyu.edu";
const COLLECTIONS_URL = API_ORIGIN + "/viewer/api/v1/collections";
const SEARCH_URL = API_ORIGIN + "/viewer/api/v1/search";
const ACO_TITLE = "Arabic Collections Online";
const RIGHTS_URL = "https://aco.dlib.nyu.edu/about";
const PROJECT_DIRECTORY = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPOSITORY_ROOT = path.resolve(PROJECT_DIRECTORY, "..");

function fail(message, code = "ACO_DISCOVERY_INVALID") {
  throw Object.assign(new Error(message), { code });
}

function isWithin(parent, candidate) {
  const relative = path.relative(path.resolve(parent), path.resolve(candidate));
  return relative === "" ||
    (relative !== ".." && !relative.startsWith(".." + path.sep) && !path.isAbsolute(relative));
}

function validateOfficialUrl(value, expectedPathPrefix) {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      url.hostname === "sites.dlib.nyu.edu" &&
      url.username === "" &&
      url.password === "" &&
      url.pathname.startsWith(expectedPathPrefix) &&
      url.hash === "";
  } catch {
    return false;
  }
}

export function parseAcoDiscoveryOptions(args) {
  const values = new Map();
  for (const arg of args) {
    const match = /^--(page-size|max-items|output)=(.*)$/u.exec(arg);
    if (!match || values.has(match[1]) || !match[2].trim()) {
      throw new TypeError("Opción ACO inválida o repetida: " + arg);
    }
    values.set(match[1], match[2]);
  }
  const pageSize = values.has("page-size") ? Number(values.get("page-size")) : 100;
  const maxItems = values.has("max-items") ? Number(values.get("max-items")) : 600;
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 100) {
    throw new RangeError("--page-size debe estar entre 1 y 100.");
  }
  if (!Number.isSafeInteger(maxItems) || maxItems < 1 || maxItems > 2000) {
    throw new RangeError("--max-items debe estar entre 1 y 2000.");
  }
  const outputPath = values.has("output") ? path.resolve(values.get("output")) : null;
  if (outputPath && isWithin(REPOSITORY_ROOT, outputPath)) {
    throw Object.assign(
      new Error("El inventario ACO es un artefacto temporal; guárdelo fuera del repositorio."),
      { code: "OUTPUT_PATH_INSIDE_REPOSITORY" }
    );
  }
  return Object.freeze({ pageSize, maxItems, outputPath });
}

export function buildAcoObjectsPageUrl(collectionUri, pageSize, start) {
  if (!validateOfficialUrl(collectionUri, "/viewer/api/v1/collections/aco:") ||
      !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 100 ||
      !Number.isSafeInteger(start) || start < 0) {
    fail("La URI de colección ACO o los parámetros de paginación no son válidos.", "ACO_COLLECTION_URL_INVALID");
  }
  const url = new URL(collectionUri);
  if (url.search || url.hash) {
    fail("La URI base de colección ACO no puede incluir consulta ni fragmento.", "ACO_COLLECTION_URL_INVALID");
  }
  url.searchParams.set("rows", String(pageSize));
  url.searchParams.set("start", String(start));
  return url.toString();
}
function normalizeAcoBookCandidate(collection, item) {
  const partner = item?.partners?.[0] ?? collection?.partners?.[0];
  const identifier = item?.identifier;
  const manifestUrl = item?.iiif?.presentation;
  const itemUri = item?.uri;
  if (!["book", "dlts_book"].includes(item?.type) ||
      typeof identifier !== "string" ||
      !/^[a-z0-9]+_aco\d{6}$/u.test(identifier) ||
      (item?.collections?.code !== undefined && item.collections.code !== "aco") ||
      (item?.collections?.name !== undefined && item.collections.name !== ACO_TITLE) ||
      !partner || typeof partner.code !== "string" || !partner.code ||
      !validateOfficialUrl(itemUri, "/viewer/api/v1/books/") ||
      !validateOfficialUrl(manifestUrl, "/viewer/api/presentation/books/") ||
      !manifestUrl.endsWith("/" + identifier + "/manifest.json")) {
    return null;
  }
  return Object.freeze({
    candidateId: "aco-" + partner.code + "-" + identifier,
    source: ACO_TITLE + " / " + (partner.name ?? partner.code),
    projectLanguageBase: "ar",
    sourceLocale: "ara-Arab",
    title: typeof item.title === "string" ? item.title : null,
    identifier,
    resourceType: "book",
    provider: partner.name ?? partner.code,
    collectionTitle: ACO_TITLE,
    itemMetadataUri: itemUri,
    iiifManifestUrl: manifestUrl,
    collectionUri: collection.uri,
    rightsEvidenceUrl: RIGHTS_URL,
    packageLicense: "Public domain claim by ACO; no CC0 grant asserted",
    underlyingTextRights:
      "ACO states that all out-of-copyright books are selected and that NYU has researched publication-country copyright rules; this is provider-level evidence only and does not replace item-specific edition, jurisdiction, privacy, or takedown review.",
    status: "candidate-metadata-only-awaiting-item-rights-binary-hash-ocr-audit",
    acquisitionPerformed: false,
    manifestFetched: false,
    binarySha256Verified: false,
    textExtracted: false,
    privacyReviewed: false,
    trainingAuthorized: false,
  });
}


export function buildAcoSearchPageUrl(partnerCode, pageSize, start) {
  if (typeof partnerCode !== "string" || !/^[a-z0-9-]+$/u.test(partnerCode) ||
      !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 100 ||
      !Number.isSafeInteger(start) || start < 0) {
    fail("El socio ACO o los parámetros de búsqueda/paginación no son válidos.", "ACO_SEARCH_URL_INVALID");
  }
  const url = new URL(SEARCH_URL);
  url.searchParams.set("query",
    "bundle:dlts_book AND sm_collection_code:aco AND sm_collection_partner_code:" +
    partnerCode + " AND sm_language_code:ara");
  url.searchParams.set("rows", String(pageSize));
  url.searchParams.set("start", String(start));
  return url.toString();
}
function firstSearchField(value) {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (Array.isArray(value)) {
    const found = value.find(item => typeof item === "string" && item.trim());
    if (found) return found.trim();
  }
  return null;
}
function normalizeAcoSearchRecord(collection, document, expectedPartnerCode) {
  if (!document || document.bundle !== "dlts_book") return null;
  const collectionCodes = Array.isArray(document.sm_collection_code)
    ? document.sm_collection_code : [];
  const languageCode = firstSearchField(document.sm_language_code);
  if (!collectionCodes.includes("aco") || languageCode !== "ara") return null;
  const partnerCode = firstSearchField(document.sm_collection_partner_code) ??
    firstSearchField(document.zm_partner?.map(partner => partner?.code));
  const partnerName = firstSearchField(document.sm_collection_partner_label) ??
    firstSearchField(document.zm_partner?.map(partner => partner?.name)) ??
    expectedPartnerCode;
  if (!partnerCode || partnerCode !== expectedPartnerCode) return null;
  const identifier = firstSearchField(document.ss_book_identifier) ??
    firstSearchField(document.ss_identifier) ??
    firstSearchField(document.sm_field_identifier);
  const title = firstSearchField(document.ss_title_long) ??
    firstSearchField(document.ss_title) ??
    firstSearchField(document.label);
  const manifestUrl = firstSearchField(document.ss_manifest);
  if (!identifier || !title || !manifestUrl ||
      !identifier.startsWith(partnerCode + "_aco")) return null;
  const itemUri = API_ORIGIN + "/viewer/api/v1/books/" + identifier;
  const item = {
    type: "book",
    identifier,
    title,
    collections: { code: "aco", name: ACO_TITLE },
    partners: [{ code: partnerCode, name: partnerName }],
    iiif: { presentation: manifestUrl },
    uri: itemUri,
  };
  const partnerCollection = collection ?? {
    title: ACO_TITLE,
    code: "aco",
    partners: [{ code: partnerCode, name: partnerName }],
    uri: API_ORIGIN + "/viewer/api/v1/collections/aco:" + partnerCode,
  };
  const candidate = normalizeAcoBookCandidate(partnerCollection, item);
  return candidate ? Object.freeze({ ...candidate, sourceLanguageCode: languageCode }) : null;
}

async function fetchJson(fetchImpl, url, label, options = {}) {
  let lastError;
  const attempts = options.attempts ?? 3;
  for (let attempt = 0; attempt < attempts; attempt++) {
    let response;
    try {
      response = await fetchImpl(url, {
        headers: { accept: "application/json", "user-agent": "RUNTIME-30-ACO-metadata-discovery/1.0" },
        signal: AbortSignal.timeout(30_000),
      });
    } catch {
      lastError = new Error(label + ": error de red; no se solicitó contenido de libros.");
    }
    if (response?.ok) {
      let payload;
      try {
        payload = await response.json();
      } catch {
        fail(label + ": la respuesta no contiene JSON válido.", "ACO_RESPONSE_INVALID");
      }
      return payload;
    }
    if (response && ![429, 500, 502, 503, 504].includes(response.status)) {
      fail(label + ": HTTP " + response.status + ".", "ACO_HTTP_ERROR");
    }
    if (response) lastError = new Error(label + ": HTTP " + response.status + ".");
    if (attempt < attempts - 1) {
      const retryAfter = Number(response?.headers?.get?.("retry-after"));
      const delay = Number.isFinite(retryAfter) && retryAfter >= 0
        ? Math.min(5000, retryAfter * 1000)
        : 250 * (2 ** attempt);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  throw lastError ?? new Error(label + ": no se obtuvo respuesta.");
}

export async function discoverArabicCollectionsOnline(options = {}, dependencies = {}) {
  const pageSize = options.pageSize ?? 100;
  const maxItems = options.maxItems ?? 600;
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 100 ||
      !Number.isSafeInteger(maxItems) || maxItems < 1 || maxItems > 2000) {
    throw new TypeError("Los límites ACO no son válidos.");
  }
  const fetchImpl = dependencies.fetchImpl ?? globalThis.fetch;
  const capturedAtUtc = options.capturedAtUtc ?? new Date().toISOString();
  if (!Number.isFinite(Date.parse(capturedAtUtc))) fail("capturedAtUtc no es válido.");
  const collectionsPayload = await fetchJson(fetchImpl, COLLECTIONS_URL, "ACO collections");
  const collectionDocs = collectionsPayload?.response?.docs;
  if (!Array.isArray(collectionDocs)) fail("La API ACO no devolvió el listado de colecciones.");
  const collections = collectionDocs.filter(item =>
    item?.code === "aco" && item?.title === ACO_TITLE &&
    validateOfficialUrl(item?.uri, "/viewer/api/v1/collections/aco:")
  );
  if (collections.length === 0) fail("No se encontró la colección oficial ACO.");
  const seen = new Set();
  const candidates = [];
  const collectionAudits = [];
  let apiItemCount = 0;
  let reportedBookCount = 0;
  let truncated = false;
  const rejectedRecordSamples = [];
  for (const collection of collections) {
    const partnerName = collection?.partners?.[0]?.name ?? collection?.partners?.[0]?.code ?? "unknown";
    let expectedTotal = null;
    let pageCount = 0;
    let scanned = 0;
    for (let start = 0; ; start += pageSize) {
      if (candidates.length >= maxItems) {
        truncated = true;
        break;
      }
      const rows = Math.min(pageSize, maxItems - candidates.length);
      const url = buildAcoObjectsPageUrl(collection.uri, rows, start);
      const payload = await fetchJson(fetchImpl, url, "ACO collection page " + start);
      const response = payload?.response;
      if (!response || !Array.isArray(response.docs) ||
          !Number.isSafeInteger(Number(response.numFound)) ||
          Number(response.numFound) < 0 ||
          (response.start !== undefined && Number(response.start) !== start)) {
        fail("La página ACO no reconcilia su total, posición o lista de recursos.", "ACO_PAGINATION_INVALID");
      }
      const currentTotal = Number(response.numFound);
      if (expectedTotal === null) expectedTotal = currentTotal;
      else if (expectedTotal !== currentTotal) fail("El total ACO cambió durante la paginación.", "ACO_TOTAL_CHANGED");
      if (start >= expectedTotal) break;
      if (response.docs.length === 0) {
        fail("ACO devolvió una página vacía antes de llegar al total comunicado.", "ACO_PAGINATION_GAP");
      }
      pageCount++;
      scanned += response.docs.length;
      apiItemCount += response.docs.length;
      for (const item of response.docs) {
        const candidate = normalizeAcoBookCandidate(collection, item);
        if (!candidate) {
          if (rejectedRecordSamples.length < 5) {
            rejectedRecordSamples.push({
              type: item?.type ?? null,
              identifier: item?.identifier ?? null,
              title: item?.title ?? null,
              keys: item && typeof item === "object" ? Object.keys(item).slice(0, 30) : [],
              itemUri: item?.uri ?? null,
              iiifPresentation: item?.iiif?.presentation ?? null,
              collectionCode: item?.collections?.code ?? null,
              partnerCodes: Array.isArray(item?.partners) ? item.partners.map(partner => partner?.code ?? null) : [],
            });
          }
          continue;
        }
        if (seen.has(candidate.candidateId)) continue;
        seen.add(candidate.candidateId);
        candidates.push(candidate);
      }
      if (start + response.docs.length >= expectedTotal) break;
      if (candidates.length >= maxItems) {
        truncated = true;
        break;
      }
    }
    reportedBookCount += expectedTotal ?? 0;
    collectionAudits.push(Object.freeze({
      partner: partnerName,
      collectionUri: collection.uri,
      discoveryEndpoint: collection.uri,
      partnerCode: collection?.partners?.[0]?.code ?? null,
      reportedResourceCount: expectedTotal ?? 0,
      resourcesRead: scanned,
      pagesRead: pageCount,
      truncated: scanned < (expectedTotal ?? 0),
    }));
    if (truncated) break;
  }
  
  let searchApiItemCount = 0;
  let searchReportedBookCount = 0;
  const searchAudits = [];
  if (apiItemCount === 0) {
    for (const [collectionIndex, collection] of collections.entries()) {
      if (candidates.length >= maxItems) {
        truncated = true;
        break;
      }
      const partner = collection?.partners?.[0];
      const partnerCode = partner?.code;
      if (typeof partnerCode !== "string" || !/^[a-z0-9-]+$/u.test(partnerCode)) {
        fail("La colección ACO no contiene un código de socio válido para búsqueda Solr.", "ACO_SEARCH_PARTNER_INVALID");
      }
      const partnerDocBudget = Math.floor(maxItems / collections.length) +
        (collectionIndex < maxItems % collections.length ? 1 : 0);
      let expectedTotal = null;
      let pageCount = 0;
      let scanned = 0;
      for (let start = 0; ; start += pageSize) {
        if (scanned >= partnerDocBudget || candidates.length >= maxItems) {
          truncated = true;
          break;
        }
        const rows = Math.min(pageSize, partnerDocBudget - scanned);
        const url = buildAcoSearchPageUrl(partnerCode, rows, start);
        const payload = await fetchJson(fetchImpl, url, "ACO Solr search " + partnerCode + " page " + start);
        const response = payload?.response ?? payload;
        if (!response || !Array.isArray(response.docs) ||
            !Number.isSafeInteger(Number(response.numFound)) ||
            Number(response.numFound) < 0 ||
            (response.start !== undefined && Number(response.start) !== start)) {
          fail("La búsqueda Solr ACO no reconcilia su total, posición o lista de recursos.", "ACO_SEARCH_PAGINATION_INVALID");
        }
        const currentTotal = Number(response.numFound);
        if (expectedTotal === null) expectedTotal = currentTotal;
        else if (expectedTotal !== currentTotal) fail("El total Solr ACO cambió durante la paginación.", "ACO_SEARCH_TOTAL_CHANGED");
        if (start >= expectedTotal) break;
        if (response.docs.length === 0) {
          fail("Solr ACO devolvió una página vacía antes del total comunicado.", "ACO_SEARCH_PAGINATION_GAP");
        }
        pageCount++;
        scanned += response.docs.length;
        searchApiItemCount += response.docs.length;
        for (const document of response.docs) {
          const candidate = normalizeAcoSearchRecord(collection, document, partnerCode);
          if (!candidate) {
            if (rejectedRecordSamples.length < 10) {
              rejectedRecordSamples.push({
                discoveryApi: "solr-search",
                partnerCode,
                bundle: document?.bundle ?? null,
                identifier: document?.ss_book_identifier ?? document?.ss_identifier ?? null,
                languageCodes: document?.sm_language_code ?? null,
                collectionCodes: document?.sm_collection_code ?? null,
                partnerCodes: document?.sm_collection_partner_code ?? null,
              });
            }
            continue;
          }
          if (seen.has(candidate.candidateId)) continue;
          seen.add(candidate.candidateId);
          candidates.push(candidate);
        }
        if (start + response.docs.length >= expectedTotal) break;
        if (scanned >= partnerDocBudget) {
          if (scanned < expectedTotal) truncated = true;
          break;
        }
      }
      searchReportedBookCount += expectedTotal ?? 0;
      searchAudits.push(Object.freeze({
        partner: partner?.name ?? partnerCode,
        partnerCode,
        queryEndpoint: SEARCH_URL,
        reportedResourceCount: expectedTotal ?? 0,
        resourcesRead: scanned,
        pagesRead: pageCount,
        truncated: scanned < (expectedTotal ?? 0),
      }));
      if (candidates.length >= maxItems) {
        truncated = true;
        break;
      }
    }
  }

  const totalApiItemCount = apiItemCount + searchApiItemCount;
  const totalReportedBookCount = apiItemCount === 0 ? searchReportedBookCount : reportedBookCount;
  candidates.sort((a, b) => a.candidateId.localeCompare(b.candidateId));
  if (totalApiItemCount === 0 || candidates.length === 0) {
    fail("Las API de colección y búsqueda ACO no produjeron candidatos normalizables; diagnóstico=" + JSON.stringify({
      collectionApiItemCount: apiItemCount,
      collectionReportedBookCount: reportedBookCount,
      searchApiItemCount,
      searchReportedBookCount,
      collections: collectionAudits,
      searchAudits,
      rejectedRecordSamples,
    }), "ACO_NO_BOOKS_RETURNED");
  }
  const result = Object.freeze({
    schemaVersion: "runtime30-aco-arabic-candidate-discovery/1.0.0",
    status: truncated ? "partial-metadata-discovery" : "metadata-discovery-complete",
    capturedAtUtc,
    source: ACO_TITLE,
    apiEndpoint: COLLECTIONS_URL,
    searchEndpoint: SEARCH_URL,
    discoveryMethod: searchApiItemCount > 0 ? "solr-search-fallback" : "collection-resources-api",
    rightsEvidenceUrl: RIGHTS_URL,
    projectLanguageBase: "ar",
    reportedResourceCount: totalReportedBookCount,
    apiItemCount: totalApiItemCount,
    searchApiItemCount,
    searchReportedBookCount,
    searchAudits: Object.freeze(searchAudits),
    candidateCount: candidates.length,
    collectionCount: collections.length,
    collections: Object.freeze(collectionAudits),
    candidates: Object.freeze(candidates),
    acquisitionPerformed: false,
    pdfDownloaded: false,
    iiifManifestsFetched: false,
    ocrPerformed: false,
    corpusImported: false,
    trainingPerformed: false,
    trainingAllowlistMutated: false,
    requiredNextGates: Object.freeze([
      "fetch and SHA-256 pin the specific IIIF manifest and PDF binary",
      "verify title, author, publication year, language and publication jurisdiction against item-level catalog evidence",
      "confirm edition/translation rights and applicable public-domain term",
      "inspect all pages or a documented sampling plan and OCR language/quality",
      "run privacy, sensitive-content and takedown screening",
      "assign each complete work wholly to training or independent holdout before import",
    ]),
    notes: Object.freeze([
      "ACO metadata discovery is not corpus acquisition or training authorization.",
      "ACO states that it selects out-of-copyright books and that NYU has researched publication-country copyright rules; each candidate still requires item-specific verification.",
      "No PDF, page image, OCR text, IIIF manifest body or training content is fetched by this script.",
    ]),
  });
  if (options.outputPath) {
    const outputPath = path.resolve(options.outputPath);
    if (isWithin(REPOSITORY_ROOT, outputPath)) {
      fail("El inventario ACO debe guardarse fuera del repositorio.", "OUTPUT_PATH_INSIDE_REPOSITORY");
    }
    await writeFile(outputPath, JSON.stringify(result, null, 2) + "\n", { encoding: "utf8", flag: "wx", mode: 0o600 });
    await realpath(path.dirname(outputPath));
  }
  return result;
}

export function usageText() {
  return [
    "Descubre metadatos públicos de Arabic Collections Online; no descarga libros ni autoriza entrenamiento.",
    "  node scripts/discover-arabic-collections-online.mjs --max-items=600 --output=RUTA_TEMPORAL",
    "El inventario debe guardarse fuera del repositorio y permanece como candidato metadata-only."
  ].join("\n");
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help")) {
    process.stdout.write(usageText() + "\n");
    return;
  }
  const options = parseAcoDiscoveryOptions(args);
  const result = await discoverArabicCollectionsOnline(options);
  process.stdout.write(JSON.stringify({
    status: result.status,
    candidateCount: result.candidateCount,
    apiItemCount: result.apiItemCount,
    reportedResourceCount: result.reportedResourceCount,
    rightsState: "candidate-only-not-authorized",
    acquisitionPerformed: false,
    trainingPerformed: false,
  }, null, 2) + "\n");
}

const isMain = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMain) main().catch(error => {
  process.stderr.write(String(error?.message ?? "ACO metadata discovery failed.") + "\n");
  process.exitCode = 1;
});
