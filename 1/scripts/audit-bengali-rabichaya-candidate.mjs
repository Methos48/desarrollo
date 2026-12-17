#!/usr/bin/env node
/**
 * Candidate-only audit for a pinned Bengali Tagore prose Parquet corpus.
 * This script never authorizes training, creates checkpoints, or emits source text.
 * Raw OCR is held in memory only and the temporary Parquet file is removed.
 */
import { createHash } from "node:crypto";
import { mkdtemp, chmod, writeFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { asyncBufferFromFile, parquetReadObjects } from "hyparquet";
import { compressors } from "hyparquet-compressors";

export const RABICHAYA_CANDIDATE = Object.freeze({
  repository: "protibimbo/RabiChaya",
  revision: "b38ce1a508bd1ba3cd5b52b9dd1d7a376248e8ad",
  relativePath: "data/train-00000-of-00001.parquet",
  parquetUrl: "https://huggingface.co/datasets/protibimbo/RabiChaya/resolve/b38ce1a508bd1ba3cd5b52b9dd1d7a376248e8ad/data/train-00000-of-00001.parquet",
  readmeUrl: "https://huggingface.co/datasets/protibimbo/RabiChaya/resolve/b38ce1a508bd1ba3cd5b52b9dd1d7a376248e8ad/README.md",
  parquetSha256: "edbc5c8742db043bc760d77952c31a938b72fd8b45aaa1aa5b3ccf453984855e",
  maximumFileBytes: 4 * 1024 * 1024,
  maximumReadmeBytes: 64 * 1024,
  expectedRows: 348,
  expectedWorks: 46,
  expectedEligibleWorks: 41,
  expectedExcludedWorks: 5
});

const ALLOWED_HOSTS = new Set([
  "huggingface.co", "hf.co", "cdn-lfs.huggingface.co",
  "us.aws.cdn.hf.co", "cas-bridge.xethub.hf.co",
  "transfer.xethub.hf.co", "raw.githubusercontent.com"
]);
const REQUIRED_COLUMNS = Object.freeze([
  "id", "text", "author_bn", "author_en", "work_id", "work_bn", "work_en",
  "collection_bn", "collection_en", "unit_type", "unit_index", "unit_title",
  "n_chars", "n_words", "language", "script", "first_published",
  "edition_year", "publisher", "source", "source_pdf", "source_url",
  "ia_identifier", "rights", "ocr_engine", "ocr_params", "ocr_source",
  "conf_mean", "conf_p10", "low_conf_word_frac", "pages", "pipeline_version"
]);

const SAFE_WORKS = Object.freeze({
  "Gora": 1910,
  "Noukadubi": 1906,
  "Chokher Bali": 1903,
  "Ghare-Baire": 1916,
  "Bouthakuranir Haat": 1883,
  "Rajarshi": 1887,
  "Prajapatir Nirbandha": 1901,
  "Chaturanga": 1916,
  "Samapti": 1893,
  "Madhyabartini": 1892,
  "Jibito O Mrito": 1892,
  "Swarnamrigo": 1892,
  "Shasti": 1893,
  "Ghater Katha": 1884,
  "Jaya-Parajaya": 1892,
  "Sampatti-Samarpan": 1891,
  "Muktir Upay": 1891,
  "Kabuliwala": 1892,
  "Dalia": 1891,
  "Ekta Asharhe Galpo": 1892,
  "Asambhab Katha": 1892,
  "Kankal": 1891,
  "Mahamaya": 1892,
  "Khokababur Pratyabartan": 1891,
  "Tyag": 1892,
  "Taraprasanner Kirti": 1891,
  "Dan-Pratidan": 1892,
  "Chhuti": 1892,
  "Ekratri": 1892,
  "Denapaona": 1891,
  "Subha": 1892,
  "Samasyapuran": 1893,
  "Postmaster": 1891,
  "Khata": 1893,
  "Ramkanaiyer Nirbuddhita": 1891,
  "Byabadhan": 1891,
  "Rajpather Katha": 1884,
  "Sampadak": 1892,
  "Ritimato Novel": 1892,
  "Ginni": 1891,
  "Ekti Kshudra Puratan Galpo": 1893
});
const EXCLUDED_US_RESTORATION_RISK = Object.freeze({
  "Jogajog": 1929,
  "Shesher Kabita": 1929,
  "Dui Bon": 1932,
  "Malancha": 1934,
  "Char Adhyay": 1934
});
const MIN_PAGE_CONFIDENCE = 70;
const MIN_WORK_CODE_POINTS = 1_000;
const TAGORE_BN = "রবীন্দ্রনাথ ঠাকুর";
const AUTHOR_EN = "Rabindranath Tagore";
const NOVEL_ARCHIVE = "in.ernet.dli.2015.455797";
const STORY_ARCHIVE = "in.ernet.dli.2015.300327";

function fail(message, code = "RABICHAYA_CANDIDATE_AUDIT_FAILED") {
  throw Object.assign(new Error(message), { code });
}
function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}
function validatePinnedHttpsUrl(value) {
  let url;
  try { url = new URL(value); }
  catch { fail("Candidate URL is malformed.", "RABICHAYA_URL_INVALID"); }
  if (url.protocol !== "https:" || !ALLOWED_HOSTS.has(url.hostname) ||
      url.username || url.password || (url.port && url.port !== "443")) {
    fail("Candidate acquisition URL escaped the HTTPS host allowlist.", "RABICHAYA_HOST_NOT_ALLOWLISTED");
  }
  return url;
}
async function readBoundedBody(response, maximumBytes) {
  const advertised = Number(response.headers.get("content-length"));
  if (Number.isFinite(advertised) && advertised > maximumBytes) {
    fail("Candidate response exceeds its byte budget.", "RABICHAYA_SIZE_LIMIT_EXCEEDED");
  }
  if (!response.body?.getReader) fail("Candidate response has no readable body.", "RABICHAYA_BODY_MISSING");
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      const chunk = Buffer.from(part.value.buffer, part.value.byteOffset, part.value.byteLength);
      total += chunk.length;
      if (total > maximumBytes) {
        await reader.cancel().catch(() => {});
        fail("Candidate response exceeded its byte budget while streaming.", "RABICHAYA_SIZE_LIMIT_EXCEEDED");
      }
      chunks.push(chunk);
    }
  } finally {
    reader.releaseLock?.();
  }
  return Buffer.concat(chunks, total);
}
export async function fetchPinnedRabiChayaFile({
  url, fetchImpl = globalThis.fetch, maximumBytes, minimumBytes = 1,
  expectedSha256 = null, signal = AbortSignal.timeout(120_000)
} = {}) {
  if (typeof fetchImpl !== "function" || !Number.isSafeInteger(maximumBytes) ||
      maximumBytes < 1 || !Number.isSafeInteger(minimumBytes) || minimumBytes < 0) {
    fail("Candidate downloader configuration is invalid.", "RABICHAYA_DOWNLOADER_CONFIG_INVALID");
  }
  let current = validatePinnedHttpsUrl(url);
  for (let redirectCount = 0; redirectCount <= 6; redirectCount++) {
    const response = await fetchImpl(current.href, {
      method: "GET", redirect: "manual", signal,
      headers: { "user-agent": "RUNTIME-30-Bengali-candidate-audit/1.0" }
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      if (!location || redirectCount === 6) {
        fail("Candidate redirect chain is invalid or too long.", "RABICHAYA_REDIRECT_INVALID");
      }
      current = validatePinnedHttpsUrl(new URL(location, current).href);
      continue;
    }
    if (response.status !== 200) {
      fail("Pinned candidate endpoint returned HTTP " + response.status + ".", "RABICHAYA_HTTP_STATUS_INVALID");
    }
    const bytes = await readBoundedBody(response, maximumBytes);
    if (bytes.length < minimumBytes) fail("Pinned candidate file is unexpectedly small.", "RABICHAYA_SIZE_INVALID");
    const digest = sha256(bytes);
    if (expectedSha256 && digest !== expectedSha256) {
      fail("Pinned candidate SHA-256 does not match the reviewed revision.", "RABICHAYA_SHA256_MISMATCH");
    }
    return Object.freeze({
      bytes, sha256: digest, finalUrl: current.href, byteLength: bytes.length
    });
  }
  fail("Candidate redirect chain did not resolve.", "RABICHAYA_REDIRECT_INVALID");
}

export function verifyRabiChayaDatasetCard(readmeText, options = {}) {
  if (typeof readmeText !== "string") {
    fail("Pinned dataset README is not UTF-8 text.", "RABICHAYA_CARD_UNVERIFIED");
  }
  const checks = [
    ["license_cc0_1_0", /^license:\s*cc0-1\.0\s*$/imu.test(readmeText)],
    ["tagore_name_and_death_year", readmeText.includes("Rabindranath Tagore (1861-1941)")],
    ["348_records", /\brecords\s*\|\s*348\b/iu.test(readmeText)],
    ["46_works", readmeText.includes("46 (13 long-form, 33 short stories)")],
    ["character_total", readmeText.includes("3,947,665")],
    ["word_total", readmeText.includes("657,070")],
    ["mean_ocr_confidence", /mean OCR confidence\s*\|\s*83\.8\s*\/\s*100/iu.test(readmeText)],
    ["novel_archive_item", readmeText.includes("in.ernet.dli.2015.455797")],
    ["stories_archive_item", readmeText.includes("in.ernet.dli.2015.300327")],
    ["per_page_confidence_schema", readmeText.includes("conf_mean") && readmeText.includes("char_start") && readmeText.includes("char_end")],
    ["page_confidence_threshold", readmeText.includes("floor=70.0") && readmeText.includes(">= floor")],
    ["indian_term_life_plus_60", /life\s*\+\s*60/iu.test(readmeText)],
    ["exclude_jogajog_1929", readmeText.includes("Jogajog (1929)")],
    ["exclude_shesher_kabita_1929", readmeText.includes("Shesher Kabita (1929)")],
    ["exclude_dui_bon_1932", readmeText.includes("Dui Bon (1932)")],
    ["exclude_malancha_1934", readmeText.includes("Malancha (1934)")],
    ["exclude_char_adhyay_1934", readmeText.includes("Char Adhyay (1934)")],
    ["mid_century_scans_disclosed", readmeText.includes("mid-century printed editions")],
    ["editorial_matter_excluded", readmeText.includes("Editorial matter")]
  ];
  const missing = checks.filter(([, passed]) => !passed).map(([name]) => name);
  if (missing.length) {
    fail("Pinned RabiChaya card is missing or changed reviewed evidence: " + missing.join(", "),
      "RABICHAYA_CARD_UNVERIFIED");
  }
  const safeCatalogue = options.workCatalogue ?? SAFE_WORKS;
  const excludedCatalogue = options.excludedCatalogue ?? EXCLUDED_US_RESTORATION_RISK;
  for (const [title, year] of Object.entries({ ...safeCatalogue, ...excludedCatalogue })) {
    if (!readmeText.includes(title + " | " + year) && !readmeText.includes(title + " (" + year + ")")) {
      fail("Pinned dataset card is missing an expected work/date row: " + title, "RABICHAYA_WORK_CATALOG_MISMATCH");
    }
  }
  return Object.freeze({
    license: "CC0-1.0",
    records: 348,
    works: 46,
    author: AUTHOR_EN,
    authorDeathYear: 1941,
    firstPublicationRange: Object.freeze([1883, 1934]),
    scanItems: Object.freeze([NOVEL_ARCHIVE, STORY_ARCHIVE]),
    pageConfidenceFloor: MIN_PAGE_CONFIDENCE,
    datasetCardSha256: sha256(Buffer.from(readmeText, "utf8")),
    trainingAuthorized: false
  });
}

function finiteBetween(value, lower, upper) {
  return typeof value === "number" && Number.isFinite(value) && value >= lower && value <= upper;
}
function optionalFiniteBetween(value, lower, upper) {
  return value === null || value === undefined || finiteBetween(value, lower, upper);
}
function hasIndiaPublicDomainRights(value) {
  if (typeof value !== "string") return false;
  const normalized = value.normalize("NFKC").toLocaleLowerCase("en").replace(/[_-]+/gu, " ");
  return /public\s+domain/iu.test(normalized) && /\bindia\b/iu.test(normalized);
}
function validateRabiChayaPageSpans(row) {
  if (!Array.isArray(row.pages) || row.pages.length === 0) return null;
  const points = Array.from(row.text);
  let cursor = 0;
  const kept = [];
  let discardedPages = 0;
  for (const page of row.pages) {
    if (!page || !Number.isSafeInteger(page.char_start) ||
        !Number.isSafeInteger(page.char_end) ||
        page.char_start !== cursor || page.char_end <= page.char_start ||
        page.char_end > points.length ||
        !optionalFiniteBetween(page.conf_mean, 0, 100) ||
        !optionalFiniteBetween(page.low_conf_word_frac, 0, 1)) {
      fail("A pinned RabiChaya page span/confidence row is malformed or does not tile the record.", "RABICHAYA_PAGE_SPAN_INVALID");
    }
    const text = points.slice(page.char_start, page.char_end).join("");
    if (finiteBetween(page.conf_mean, MIN_PAGE_CONFIDENCE, 100)) kept.push(text);
    else discardedPages++;
    cursor = page.char_end;
  }
  if (cursor !== points.length) {
    fail("RabiChaya page spans do not cover the entire source record.", "RABICHAYA_PAGE_SPAN_INCOMPLETE");
  }
  return { keptText: kept.join("\n\n"), keptPages: kept.length, discardedPages };
}

export function auditRabiChayaParquetRows(rows, overrides = {}) {
  const expectedRows = overrides.expectedRows ?? 348;
  const expectedWorks = overrides.expectedWorks ?? 46;
  const workCatalogue = overrides.workCatalogue ?? SAFE_WORKS;
  const excludedCatalogue = overrides.excludedCatalogue ?? EXCLUDED_US_RESTORATION_RISK;
  const minimumWorkCodePoints = overrides.minimumWorkCodePoints ?? MIN_WORK_CODE_POINTS;
  if (!Array.isArray(rows) || rows.length !== expectedRows ||
      !Number.isSafeInteger(expectedRows) || expectedRows < 1 ||
      !Number.isSafeInteger(expectedWorks) || expectedWorks < 1 ||
      !(workCatalogue instanceof Object) || !(excludedCatalogue instanceof Object)) {
    fail("Pinned Parquet row/work count or audit configuration is invalid.", "RABICHAYA_ROW_COUNT_MISMATCH");
  }
  const allowedWorks = new Map(Object.entries(workCatalogue));
  const excludedWorks = new Map(Object.entries(excludedCatalogue));
  const seenRecordIds = new Set();
  const seenWorkUnits = new Set();
  const workState = new Map();
  const rightsValues = new Set();
  const publishers = new Set();
  const editionYears = new Set();
  const sourcePdfValues = new Set();
  const iaIdentifiers = new Set();
  const rejectedPageCountByWork = new Map();
  let acceptedRecords = 0;
  let rejectedRecords = 0;
  let totalCharacters = 0;
  let keptCharacters = 0;
  let discardedPages = 0;
  let pageCount = 0;
  let invalidRows = 0;

  for (const row of rows) {
    if (!row || typeof row !== "object" ||
        typeof row.id !== "string" || row.id.length === 0 ||
        typeof row.text !== "string" || row.text.length === 0 ||
        typeof row.work_id !== "string" || row.work_id.length === 0 ||
        typeof row.work_en !== "string" || row.work_en.length === 0 ||
        typeof row.work_bn !== "string" || row.work_bn.length === 0 ||
        typeof row.author_en !== "string" || typeof row.author_bn !== "string" ||
        row.language !== "bn" || row.script !== "Beng" ||
        !Number.isSafeInteger(row.first_published) ||
        !Number.isSafeInteger(row.unit_index) || row.unit_index < 1 ||
        !["chapter", "story"].includes(row.unit_type)) {
      fail("RabiChaya contains a missing, malformed, or non-Bengali record.", "RABICHAYA_ROW_INVALID");
    }
    if (seenRecordIds.has(row.id)) fail("RabiChaya contains a duplicate record ID.", "RABICHAYA_DUPLICATE_RECORD");
    seenRecordIds.add(row.id);
    if (row.author_en !== AUTHOR_EN || row.author_bn !== TAGORE_BN) {
      fail("RabiChaya author identity differs from the pinned single-author record.", "RABICHAYA_AUTHOR_MISMATCH");
    }
    if (!allowedWorks.has(row.work_en) && !excludedWorks.has(row.work_en)) {
      fail("RabiChaya contains an unreviewed/unlisted work: " + row.work_en, "RABICHAYA_WORK_NOT_ALLOWLISTED");
    }
    const expectedYear = allowedWorks.get(row.work_en) ?? excludedWorks.get(row.work_en);
    if (row.first_published !== expectedYear) {
      fail("RabiChaya work publication year differs from the owner-reviewed table: " + row.work_en, "RABICHAYA_WORK_YEAR_MISMATCH");
    }
    if (allowedWorks.has(row.work_en) && row.first_published >= 1929) {
      fail("A post-1928 work entered the candidate-eligible set.", "RABICHAYA_US_RIGHTS_EXCLUSION_BREACHED");
    }
    if (excludedWorks.has(row.work_en) && row.first_published < 1929) {
      fail("A post-1928 exclusion has inconsistent source metadata.", "RABICHAYA_WORK_YEAR_MISMATCH");
    }
    const identityKey = row.work_en;
    const current = workState.get(identityKey) ?? {
      workId: row.work_id,
      titleBn: row.work_bn,
      firstPublished: row.first_published,
      unitType: row.unit_type,
      units: new Set(),
      rows: 0,
      pagesKept: 0,
      pagesDiscarded: 0,
      codePoints: 0,
      recordConfidenceSum: 0,
      recordConfidenceCount: 0,
      pagesConfidenceSum: 0,
      pagesConfidenceCount: 0,
      rights: new Set(),
      publishers: new Set(),
      editionYears: new Set()
    };
    if (current.workId !== row.work_id || current.titleBn !== row.work_bn ||
        current.firstPublished !== row.first_published || current.unitType !== row.unit_type) {
      fail("One RabiChaya work title maps to conflicting IDs/titles/dates/types.", "RABICHAYA_WORK_IDENTITY_CONFLICT");
    }
    if (current.units.has(row.unit_index)) {
      fail("RabiChaya repeats a chapter/story unit index within a work.", "RABICHAYA_DUPLICATE_WORK_UNIT");
    }
    current.units.add(row.unit_index);
    current.rows++;
    if (!optionalFiniteBetween(row.conf_mean, 0, 100) ||
        !optionalFiniteBetween(row.conf_p10, 0, 100) ||
        !optionalFiniteBetween(row.low_conf_word_frac, 0, 1)) {
      fail("RabiChaya contains out-of-range OCR confidence metadata.", "RABICHAYA_OCR_CONFIDENCE_INVALID");
    }
    if (!hasIndiaPublicDomainRights(row.rights)) {
      fail("RabiChaya row lacks its explicit India public-domain rights field.", "RABICHAYA_ROW_RIGHTS_UNVERIFIED");
    }
    if (typeof row.source_url !== "string" || !row.source_url.startsWith("https://archive.org/") ||
        typeof row.ia_identifier !== "string" || !row.source_url.includes(row.ia_identifier)) {
      fail("RabiChaya Internet Archive item provenance is missing or mismatched.", "RABICHAYA_SOURCE_PROVENANCE_INVALID");
    }
    const expectedArchive = row.unit_type === "chapter" ? NOVEL_ARCHIVE : STORY_ARCHIVE;
    const expectedPdf = row.unit_type === "chapter" ? "Upanyas-Samagra.pdf" : "Galpoguccha.pdf";
    if (row.ia_identifier !== expectedArchive ||
        typeof row.source_pdf !== "string" || !row.source_pdf.includes(expectedPdf)) {
      fail("RabiChaya record is not in its individually pinned scanned collection.", "RABICHAYA_SOURCE_PROVENANCE_INVALID");
    }
    if (typeof row.text !== "string" || row.text.includes("\u0000") ||
        row.text.includes("\uFFFD") || row.text.normalize("NFC") !== row.text) {
      fail("RabiChaya text is malformed or not NFC.", "RABICHAYA_TEXT_ENCODING_INVALID");
    }
    const points = Array.from(row.text);
    if (!Number.isSafeInteger(row.n_chars) || row.n_chars !== points.length ||
        !Number.isSafeInteger(row.n_words) || row.n_words < 1) {
      fail("RabiChaya character/word counts disagree with the text field.", "RABICHAYA_TEXT_LENGTH_INVALID");
    }
    if (row.unit_type === "story" && row.unit_index !== 1) {
      fail("A short story must remain a single complete story record.", "RABICHAYA_STORY_SEGMENT_INVALID");
    }
    const spans = validateRabiChayaPageSpans(row);
    if (!spans) fail("RabiChaya page confidence evidence is absent.", "RABICHAYA_PAGE_SPAN_INVALID");
    current.pagesKept += spans.keptPages;
    current.pagesDiscarded += spans.discardedPages;
    current.codePoints += Array.from(spans.keptText).length;
    if (finiteBetween(row.conf_mean, 0, 100)) {
      current.recordConfidenceSum += row.conf_mean;
      current.recordConfidenceCount++;
    }
    for (const page of row.pages) {
      if (finiteBetween(page.conf_mean, 0, 100)) {
        current.pagesConfidenceSum += page.conf_mean;
        current.pagesConfidenceCount++;
      }
    }
    current.rights.add(row.rights);
    if (typeof row.publisher === "string" && row.publisher.length) current.publishers.add(row.publisher);
    if (Number.isSafeInteger(row.edition_year)) current.editionYears.add(row.edition_year);
    workState.set(identityKey, current);
    rightsValues.add(row.rights);
    if (typeof row.publisher === "string") publishers.add(row.publisher);
    if (Number.isSafeInteger(row.edition_year)) editionYears.add(row.edition_year);
    sourcePdfValues.add(row.source_pdf);
    iaIdentifiers.add(row.ia_identifier);
    pageCount += row.pages.length;
    discardedPages += spans.discardedPages;
    totalCharacters += points.length;
    keptCharacters += Array.from(spans.keptText).length;
    acceptedRecords++;
  }

  if (workState.size !== expectedWorks) {
    fail("RabiChaya distinct work count differs from the pinned card.", "RABICHAYA_WORK_COUNT_MISMATCH");
  }
  const actualSafe = new Set([...workState.keys()].filter(title => allowedWorks.has(title)));
  const actualExcluded = new Set([...workState.keys()].filter(title => excludedWorks.has(title)));
  if (actualSafe.size !== allowedWorks.size || actualExcluded.size !== excludedWorks.size ||
      [...allowedWorks.keys()].some(title => !actualSafe.has(title)) ||
      [...excludedWorks.keys()].some(title => !actualExcluded.has(title))) {
    fail("RabiChaya work catalogue does not exactly match the 41 eligible + 5 excluded work ledger.", "RABICHAYA_WORK_CATALOG_MISMATCH");
  }

  const perWork = [];
  let eligibleCodePoints = 0;
  let eligiblePageCount = 0;
  for (const title of [...allowedWorks.keys()].sort()) {
    const work = workState.get(title);
    if (!work || work.units.size !== work.rows ||
        work.rows < 1 || work.codePoints < minimumWorkCodePoints) {
      fail("An eligible RabiChaya work has duplicate/missing units or insufficient high-confidence text: " + title,
        "RABICHAYA_WORK_QUALITY_GATE_FAILED");
    }
    const indices = [...work.units].sort((a,b)=>a-b);
    if (indices[0] !== 1 || indices.some((value,index)=>value !== index+1)) {
      fail("RabiChaya chapter indices are not complete and contiguous for " + title, "RABICHAYA_WORK_UNITS_INCOMPLETE");
    }
    if (work.rights.size !== 1 || !hasIndiaPublicDomainRights([...work.rights][0])) {
      fail("A work contains conflicting or unverified rights labels: " + title, "RABICHAYA_ROW_RIGHTS_UNVERIFIED");
    }
    eligibleCodePoints += work.codePoints;
    eligiblePageCount += work.pagesKept;
    perWork.push(Object.freeze({
      work: title,
      firstPublished: work.firstPublished,
      rows: work.rows,
      unitType: work.unitType,
      highConfidencePages: work.pagesKept,
      lowConfidencePagesDiscarded: work.pagesDiscarded,
      highConfidenceCodePoints: work.codePoints,
      meanRecordOcrConfidence: Number((work.recordConfidenceSum / work.recordConfidenceCount).toFixed(2)),
      meanPageOcrConfidence: Number((work.pagesConfidenceSum / work.pagesConfidenceCount).toFixed(2)),
      editionYears: Object.freeze([...work.editionYears].sort((a,b)=>a-b)),
      publisherCount: work.publishers.size
    }));
  }
  for (const title of excludedWorks.keys()) {
    const work = workState.get(title);
    if (!work || work.firstPublished < 1929) {
      fail("A known US-restoration-risk work is not excluded from the training candidate set.", "RABICHAYA_US_RIGHTS_EXCLUSION_BREACHED");
    }
  }
  return Object.freeze({
    candidateStatus: "candidate-audit-passed-not-authorized-not-trained",
    repository: RABICHAYA_CANDIDATE.repository,
    revision: RABICHAYA_CANDIDATE.revision,
    parquetSha256: RABICHAYA_CANDIDATE.parquetSha256,
    inputRows: rows.length,
    distinctWorks: workState.size,
    eligibleWorks: actualSafe.size,
    excludedUSRestorationRiskWorks: actualExcluded.size,
    eligibleWorkCountByKind: Object.freeze({
      longForm: perWork.filter(item => item.unitType === "chapter").length,
      shortStory: perWork.filter(item => item.unitType === "story").length
    }),
    eligibleRows: perWork.reduce((sum,item)=>sum+item.rows,0),
    totalCharacters: totalCharacters,
    highConfidenceTrainingCandidateCodePoints: eligibleCodePoints,
    pageCount,
    highConfidencePages: eligiblePageCount,
    lowConfidencePagesDiscarded: discardedPages,
    highConfidenceRetention: Number((eligibleCodePoints / totalCharacters).toFixed(6)),
    rightsValues: Object.freeze([...rightsValues].sort()),
    publishers: Object.freeze([...publishers].sort()),
    editionYears: Object.freeze([...editionYears].sort((a,b)=>a-b)),
    sourcePdfFiles: Object.freeze([...sourcePdfValues].sort()),
    internetArchiveItems: Object.freeze([...iaIdentifiers].sort()),
    perWork: Object.freeze(perWork),
    author: AUTHOR_EN,
    authorDeathYear: 1941,
    publicDomainEvidence: Object.freeze({
      indiaTerm: "life-plus-60; public-domain from 2002-01-01",
      brazilTerm: "life-plus-70; public-domain from 2012-01-01",
      usFilter: "exclude first publication 1929 or later",
      editionRightsReview: "mid-century reprint edition/typographical rights still require explicit review before training authorization"
    }),
    trainingAuthorized: false,
    registryEntryCreated: false,
    parametersChanged: false
  });
}

async function readParquetRows(filePath) {
  const file = await asyncBufferFromFile(filePath);
  return parquetReadObjects({file, columns: REQUIRED_COLUMNS, compressors});
}
async function runAudit({fetchImpl = globalThis.fetch} = {}) {
  const readmeFile = await fetchPinnedRabiChayaFile({
    url: RABICHAYA_CANDIDATE.readmeUrl, fetchImpl,
    maximumBytes: RABICHAYA_CANDIDATE.maximumReadmeBytes,
    minimumBytes: 100
  });
  const card = verifyRabiChayaDatasetCard(readmeFile.bytes.toString("utf8"));
  const parquetFile = await fetchPinnedRabiChayaFile({
    url: RABICHAYA_CANDIDATE.parquetUrl, fetchImpl,
    maximumBytes: RABICHAYA_CANDIDATE.maximumFileBytes,
    minimumBytes: 2_000_000,
    expectedSha256: RABICHAYA_CANDIDATE.parquetSha256
  });
  if (parquetFile.bytes.subarray(0,4).toString("ascii") !== "PAR1" ||
      parquetFile.bytes.subarray(-4).toString("ascii") !== "PAR1") {
    fail("Pinned RabiChaya payload is not a valid Parquet file.", "RABICHAYA_PARQUET_MAGIC_INVALID");
  }
  const directory = await mkdtemp(path.join(os.tmpdir(), "rabi-chaya-candidate-"));
  try {
    await chmod(directory, 0o700);
    const filePath = path.join(directory, "candidate.parquet");
    await writeFile(filePath, parquetFile.bytes, {flag:"wx", mode:0o600});
    const rows = await readParquetRows(filePath);
    const audit = auditRabiChayaParquetRows(rows);
    return Object.freeze({
      ...audit,
      parquetBytes: parquetFile.byteLength,
      parquetSha256: parquetFile.sha256,
      datasetCardSha256: card.datasetCardSha256,
      license: card.license,
      cardRecords: card.records,
      cardWorks: card.works,
      rawTextPersisted: false,
      rawTextPrinted: false,
      rawTextUploaded: false,
      rawTextCommitted: false
    });
  } finally {
    await rm(directory, {recursive:true, force:true});
  }
}
function renderSummary(result) {
  return [
    "## RabiChaya Bengali corpus candidate audit",
    "",
    "- Status: **" + result.candidateStatus + "**",
    "- Source: " + result.repository + "@" + result.revision,
    "- License declaration: " + result.license + " (candidate only; not yet in RUNTIME-30 allowlist)",
    "- Parquet: " + result.parquetBytes + " bytes; SHA-256 " + result.parquetSha256,
    "- Records / works: " + result.inputRows + " / " + result.distinctWorks,
    "- Eligible pre-1929 works: " + result.eligibleWorks + "; excluded US-restoration-risk works: " + result.excludedUSRestorationRiskWorks,
    "- High-confidence candidate text: " + result.highConfidenceTrainingCandidateCodePoints + " Unicode code points",
    "- High-confidence pages kept / low-confidence pages discarded: " + result.highConfidencePages + " / " + result.lowConfidencePagesDiscarded,
    "- Source editions: " + result.editionYears.join(", ") + "; publishers: " + result.publishers.join(", "),
    "- Rights note: the underlying Tagore works have expired Indian/Brazilian terms, but the card identifies mid-century reprint scans; edition-specific rights remain unapproved.",
    "- No source text was written, printed, uploaded, or committed. No registry entry, training run, or checkpoint was created."
  ].join("\n");
}
async function main() {
  const result = await runAudit();
  const json = JSON.stringify(result, null, 2);
  process.stdout.write(json + "\n");
  if (process.env.GITHUB_STEP_SUMMARY) {
    const {appendFile} = await import("node:fs/promises");
    await appendFile(process.env.GITHUB_STEP_SUMMARY, renderSummary(result) + "\n");
  }
}
if (process.argv[1] && import.meta.url === "file://" + path.resolve(process.argv[1])) {
  main().catch(error => {
    process.stderr.write(JSON.stringify({
      candidateStatus: "audit-failed",
      code: String(error?.code ?? "UNKNOWN"),
      message: String(error?.message ?? "RabiChaya candidate audit failed.").slice(0,300)
    }) + "\n");
    process.exitCode = 1;
  });
}
