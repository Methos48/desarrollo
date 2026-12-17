import { createHash } from "node:crypto";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGunzip } from "node:zlib";
import { assertApprovedTestValidationSource } from "./external-corpus-policy.mjs";

const MACOCU_COLUMNS = Object.freeze([
  "src_url","trg_url","src_text","trg_text","bleualign_score",
  "src_deferred_hash","trg_deferred_hash","src_paragraph_id","trg_paragraph_id",
  "src_doc_title","trg_doc_title","src_crawl_date","trg_crawl_date",
  "src_file_type","trg_file_type","src_boilerplate","trg_boilerplate",
  "src_heading_html_tag","trg_heading_html_tag","bifixer_hash","bifixer_score",
  "bicleaner_ai_score","biroamer_entities_detected","dsi","translation_direction",
  "en_document_level_variant","domain_en","en_domain_level_variant"
]);
const ALLOWED_CLARIN_HOSTS = new Set(["www.clarin.si","clarin.si"]);
const TRANSIENT_HTTP = new Set([408,425,429,500,502,503,504]);
const MIN_BICLEANER_AI = 0.85;
const MIN_BLEUALIGN = 0.70;
const MAX_RECORD_CHARS = 1_000_000;
const MIN_ACCEPTED_SAMPLE_CODE_POINTS = 6_000;
// Every malformed row is excluded. The per-file ceiling scales only from the exact
// owner-pinned upstream row count, with a 0.1% ratio rounded up to the next whole row
// (never more than one row above the fractional quota) and a 10,000-row parser hard cap.
// This avoids discarding millions of intact records because floor() rounded the quota down.
// The hard cap must not undercut the ratio-derived limit for any currently authorized source.
export const RUNTIME30_MACOCU_MAX_QUARANTINED_ROWS = 100;
export const RUNTIME30_MACOCU_MAX_QUARANTINE_RATIO = 0.001;
export const RUNTIME30_MACOCU_HARD_QUARANTINE_LIMIT = 10_000;
export const RUNTIME30_MACOCU_PARSER_POLICY_ID = "runtime30-macocu-tsv-28-column-0.1pct-10000-hard-cap-v1";
export const RUNTIME30_MACOCU_DEFAULT_MAX_CANDIDATE_ROWS = 50_000;
export const RUNTIME30_MACOCU_TURKISH_MAX_CANDIDATE_ROWS = 200_000;

/**
 * Turkish MaCoCu has a markedly lower accepted-sample yield under the same
 * strict quality/PII/direction policy. Inspect four times as many deterministic
 * hash-selected candidates for Turkish; keep Greek/Ukrainian on the 50k budget.
 * This changes sampling opportunity only, never the acceptance thresholds.
 */
export function resolveRuntime30MaCoCuMaximumCandidateRows(languageBase, expectedEntries) {
  if (!["tr","el","uk"].includes(languageBase) ||
      !Number.isSafeInteger(expectedEntries) || expectedEntries < 100_000) {
    fail("MaCoCu candidate budget requires an approved language and exact pinned row count.", "SOURCE_ARGUMENT_INVALID");
  }
  const budget = languageBase === "tr"
    ? RUNTIME30_MACOCU_TURKISH_MAX_CANDIDATE_ROWS
    : RUNTIME30_MACOCU_DEFAULT_MAX_CANDIDATE_ROWS;
  return Math.min(expectedEntries, budget);
}

export function resolveRuntime30MaCoCuQuarantineLimit(expectedEntries) {
  if (!Number.isSafeInteger(expectedEntries) || expectedEntries < 100_000) {
    fail("MaCoCu expectedEntries must be the exact owner-pinned count of at least 100,000 rows.", "SOURCE_ARGUMENT_INVALID");
  }
  return Math.min(
    RUNTIME30_MACOCU_HARD_QUARANTINE_LIMIT,
    Math.max(
      RUNTIME30_MACOCU_MAX_QUARANTINED_ROWS,
      Math.ceil(expectedEntries * RUNTIME30_MACOCU_MAX_QUARANTINE_RATIO)
    )
  );
}

function fail(message, code) {
  throw Object.assign(new Error(message), { code });
}
function validateClarinUrl(value) {
  let url;
  try { url = new URL(value); } catch { fail("MaCoCu source URL is invalid.", "SOURCE_URL_INVALID"); }
  if (url.protocol !== "https:" || !ALLOWED_CLARIN_HOSTS.has(url.hostname) ||
      url.username || url.password ||
      !url.pathname.startsWith("/repository/xmlui/bitstream/handle/11356/")) {
    fail("MaCoCu download must stay on the pinned HTTPS CLARIN.SI repository path.", "SOURCE_HOST_NOT_ALLOWLISTED");
  }
  return url;
}
function isFalseFlag(value) {
  return ["false","0","no"].includes(String(value ?? "").trim().toLowerCase());
}
function finiteScore(value) {
  const number = Number(String(value ?? "").trim());
  return Number.isFinite(number) && number >= 0 && number <= 1 ? number : null;
}
function finiteBifixerRanking(value) {
  const number = Number(String(value ?? "").trim());
  return Number.isFinite(number) && number > 0 && number <= 1_000_000 ? number : null;
}
const ACCEPTED_PARAGRAPH_QUALITY = new Set(["good","neargood"]);
const MULTI_LABEL_PUBLIC_SUFFIXES = new Set([
  "co.uk","org.uk","gov.uk","ac.uk","com.au","net.au","org.au","edu.au",
  "co.nz","com.tr","net.tr","org.tr","gov.tr","edu.tr","k12.tr",
  "com.ua","net.ua","org.ua","gov.ua","edu.ua","com.gr","net.gr","org.gr"
]);
export function auditRuntime30MaCoCuRecordCount(parsedRows, malformedRowsQuarantined, expectedEntries) {
  if (!Number.isSafeInteger(parsedRows) || parsedRows < 0 ||
      !Number.isSafeInteger(malformedRowsQuarantined) || malformedRowsQuarantined < 0 ||
      !Number.isSafeInteger(expectedEntries) || expectedEntries < 1) {
    fail("MaCoCu record-count audit requires non-negative parsed/quarantined counts and a positive owner-pinned expectedEntries value.", "SOURCE_ARGUMENT_INVALID");
  }
  const verifiedSourceRowCount = parsedRows + malformedRowsQuarantined;
  return Object.freeze({
    parsedRows,
    malformedRowsQuarantined,
    verifiedSourceRowCount,
    expectedEntries,
    difference: verifiedSourceRowCount - expectedEntries,
    matches: verifiedSourceRowCount === expectedEntries
  });
}

/**
 * MaCoCu's owner-pinned expectedEntries value describes data lines in the
 * downloaded TSV, not logical TSV records. A quoted text field may span
 * physical lines; these must remain part of one training record while still
 * contributing to the source-file line-count integrity check.
 */
export function summarizeRuntime30MaCoCuSampleSelection(selection) {
  if (!selection || typeof selection !== "object" || Array.isArray(selection)) {
    fail("MaCoCu sample diagnostics require a selection summary.", "SOURCE_ARGUMENT_INVALID");
  }
  const countFields = [
    "sourceRows","maximumCandidateRows","candidateStride","sampledCandidateRows","eligibleSampledRecords",
    "uniqueSampledRecords","sampledCodePoints","uniqueDomainCount",
    "sampleCodePointLimit","selectedReservoirReplacements"
  ];
  for (const key of countFields) {
    if (!Number.isSafeInteger(selection[key]) || selection[key] < 0) {
      fail("MaCoCu sample diagnostics contain an invalid count for " + key + ".", "SOURCE_ARGUMENT_INVALID");
    }
  }
  if(selection.candidateStride<1||selection.maximumCandidateRows<1){
    fail("MaCoCu sample diagnostics contain an invalid candidate-selection bound.", "SOURCE_ARGUMENT_INVALID");
  }
  const rejectedByReason = selection.rejectedByReason;
  if (!rejectedByReason || typeof rejectedByReason !== "object" || Array.isArray(rejectedByReason)) {
    fail("MaCoCu sample diagnostics require rejection counts grouped by reason.", "SOURCE_ARGUMENT_INVALID");
  }
  const rejected = {};
  for (const [reason,count] of Object.entries(rejectedByReason)) {
    if (!/^[a-z][a-z0-9-]{0,63}$/u.test(reason) || !Number.isSafeInteger(count) || count < 0) {
      fail("MaCoCu sample diagnostics contain an invalid rejection counter.", "SOURCE_ARGUMENT_INVALID");
    }
    rejected[reason] = count;
  }
  return Object.freeze({
    sourceRows:selection.sourceRows,
    maximumCandidateRows:selection.maximumCandidateRows,
    candidateStride:selection.candidateStride,
    sampledCandidateRows:selection.sampledCandidateRows,
    eligibleSampledRecords:selection.eligibleSampledRecords,
    uniqueSampledRecords:selection.uniqueSampledRecords,
    sampledCodePoints:selection.sampledCodePoints,
    uniqueDomainCount:selection.uniqueDomainCount,
    sampleCodePointLimit:selection.sampleCodePointLimit,
    selectedReservoirReplacements:selection.selectedReservoirReplacements,
    rejectedByReason:Object.freeze(rejected)
  });
}

export function auditRuntime30MaCoCuPhysicalLineCount(
  parsedRows,
  malformedRowsQuarantined,
  quotedLineBreaks,
  blankPhysicalRowsSkipped,
  expectedEntries
) {
  if (!Number.isSafeInteger(parsedRows) || parsedRows < 0 ||
      !Number.isSafeInteger(malformedRowsQuarantined) || malformedRowsQuarantined < 0 ||
      !Number.isSafeInteger(quotedLineBreaks) || quotedLineBreaks < 0 ||
      !Number.isSafeInteger(blankPhysicalRowsSkipped) || blankPhysicalRowsSkipped < 0 ||
      !Number.isSafeInteger(expectedEntries) || expectedEntries < 1) {
    fail(
      "MaCoCu physical-line audit requires non-negative parser counts and a positive owner-pinned expectedEntries value.",
      "SOURCE_ARGUMENT_INVALID"
    );
  }
  const verifiedSourceRowCount = parsedRows + malformedRowsQuarantined;
  const verifiedPhysicalDataLineCount =
    verifiedSourceRowCount + quotedLineBreaks + blankPhysicalRowsSkipped;
  return Object.freeze({
    parsedRows,
    malformedRowsQuarantined,
    verifiedSourceRowCount,
    quotedLineBreaks,
    blankPhysicalRowsSkipped,
    verifiedPhysicalDataLineCount,
    expectedEntries,
    difference: verifiedPhysicalDataLineCount - expectedEntries,
    matches: verifiedPhysicalDataLineCount === expectedEntries
  });
}

function siteKeyFromHost(hostname) {
  const labels=String(hostname??"").toLowerCase().replace(/\.$/u,"").replace(/^www\./u,"").split(".").filter(Boolean);
  if(labels.length<2)return "";
  const suffix=labels.slice(-2).join(".");
  const take= MULTI_LABEL_PUBLIC_SUFFIXES.has(suffix)?3:2;
  return labels.slice(-take).join(".");
}
function siteKeyFromUrl(value) {
  try{return siteKeyFromHost(new URL(String(value)).hostname);}
  catch{return "";}
}
function countCodePoints(value) {
  let count = 0;
  for (const _character of value) count++;
  return count;
}
function fnv1a32(value) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}
function createDeterministicRandom(seed) {
  let state = fnv1a32(seed) || 0x9e3779b9;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x1_0000_0000;
  };
}
function hasExpectedScript(text, languageBase) {
  let letters = 0, expected = 0;
  for (const character of text) {
    if (!/\p{L}/u.test(character)) continue;
    letters++;
    if (languageBase === "el" && /\p{Script=Greek}/u.test(character)) expected++;
    else if (languageBase === "uk" && /\p{Script=Cyrillic}/u.test(character)) expected++;
    else if (languageBase === "tr" && /\p{Script=Latin}/u.test(character)) expected++;
  }
  if (letters < 8) return false;
  const ratio = expected / letters;
  if (languageBase === "el") return ratio >= 0.55;
  if (languageBase === "uk") return ratio >= 0.70 && /[іїєґІЇЄҐ]/u.test(text);
  return ratio >= 0.75;
}

/**
 * Read the exact 28-column sentence-level MaCoCu TSV schema.
 * Quoted tabs, doubled quotes and quoted newlines are handled across stream chunks.
 * Quote handling mirrors the upstream Hugging Face Python csv.reader contract
 * (delimiter="\\t", quotechar='"', strict=False), including a non-delimiter suffix
 * after a closing quote. Exact pinned MD5, 28-column width and row-quality filters
 * remain mandatory before any source text can enter training.
 */
export async function* parseRuntime30MaCoCuTsvRecords(readable, options = {}) {
  if (!readable || typeof readable[Symbol.asyncIterator] !== "function") {
    fail("MaCoCu parser requires an async-readable byte stream.", "SOURCE_ARGUMENT_INVALID");
  }
  if (!options || typeof options !== "object" || Array.isArray(options) ||
      (options.onMalformedRow !== undefined && typeof options.onMalformedRow !== "function") ||
      (options.onParserStatistics !== undefined && typeof options.onParserStatistics !== "function") ||
      (options.onProgress !== undefined && typeof options.onProgress !== "function") ||
      (options.progressEveryRows !== undefined &&
        (!Number.isSafeInteger(options.progressEveryRows) || options.progressEveryRows < 1 || options.progressEveryRows > 1_000_000)) ||
      (options.maxQuarantinedRows !== undefined &&
        (!Number.isSafeInteger(options.maxQuarantinedRows) ||
         options.maxQuarantinedRows < 1 ||
         options.maxQuarantinedRows > RUNTIME30_MACOCU_HARD_QUARANTINE_LIMIT))) {
    fail("MaCoCu parser options require a valid optional observer and a quarantine limit no greater than the hard ceiling.", "SOURCE_ARGUMENT_INVALID");
  }
  const onMalformedRow = options.onMalformedRow;
  const onParserStatistics = options.onParserStatistics;
  const onProgress = options.onProgress;
  const progressEveryRows = options.progressEveryRows ?? 50_000;
  const maxQuarantinedRows = options.maxQuarantinedRows ?? RUNTIME30_MACOCU_MAX_QUARANTINED_ROWS;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let field = "";
  let row = [];
  let inQuotes = false;
  let quotePending = false;
  let afterQuote = false;
  let headerSeen = false;
  let headerMatches = false;
  let totalRecords = 0;
  let dataRowsSeen = 0;
  let malformedRowsQuarantined = 0;
  const malformedRowColumnCounts = Object.create(null);
  let blankPhysicalRowsSkipped = 0;
  let recordSeparatorsCRLF = 0;
  let recordSeparatorsLF = 0;
  let recordSeparatorsCROnly = 0;
  let quotedNewlineCharacters = 0;
  let quotedLineBreaks = 0;
  let quotedSkipLFAfterCR = false;
  let skipLFAfterCR = false;
  let pendingCRWasBlank = false;
  let trailingRecordWithoutSeparator = false;
  let parseError = null;
  let discardRecords = false;
  let decodingFailed = false;

  const markInvalid = (message, code = "SOURCE_FORMAT_INVALID") => {
    if (parseError === null) parseError = Object.assign(new Error(message), { code });
    discardRecords = true;
    field = "";
    row = [];
    inQuotes = false;
    quotePending = false;
    afterQuote = false;
  };
  const finishField = () => {
    row.push(field);
    field = "";
    afterQuote = false;
  };
  const finishRow = output => {
    finishField();
    if (!headerSeen) {
      headerSeen = true;
      // The official Hugging Face MaCoCu loader discards row 0 and maps
      // every subsequent row by numeric index (0..27); it does not validate
      // the header labels. Require the exact 28-field header before reading data.
      headerMatches = row.length === MACOCU_COLUMNS.length;
      if (!headerMatches) {
        markInvalid("MaCoCu TSV header does not contain exactly 28 positional fields.");
      }
    } else if (!headerMatches) {
      // A proxy/error page may have a completely different row shape. Keep
      // draining it without treating its rows as candidate training examples.
      totalRecords++;
    } else {
      dataRowsSeen++;
      if (row.length !== MACOCU_COLUMNS.length) {
        // Never repair, pad, truncate or realign a malformed data row. Exact
        // pinned-file MD5, the exact 28-column header, a combined quarantine
        // ceiling and the downstream minimum-sample/quality filters remain
        // mandatory. Only intact 28-column rows reach the positional selector.
        malformedRowsQuarantined++;
        const observedWidth=String(row.length);
        malformedRowColumnCounts[observedWidth]=(malformedRowColumnCounts[observedWidth]??0)+1;
        try {
          onMalformedRow?.(Object.freeze({
            rowNumber: dataRowsSeen,
            observedColumns: row.length,
            expectedColumns: MACOCU_COLUMNS.length,
            quarantinedRows: malformedRowsQuarantined
          }));
        } catch {
          // Progress observers cannot change corpus acceptance.
        }
        if (malformedRowsQuarantined > maxQuarantinedRows) {
          markInvalid(
            "MaCoCu TSV exceeded the maximum of " + maxQuarantinedRows + " quarantined wrong-width data rows.",
            "SOURCE_QUARANTINE_LIMIT_EXCEEDED"
          );
        }
      } else if (!discardRecords) {
        totalRecords++;
        output.push(row);
      }
    }
    if (headerSeen && headerMatches && dataRowsSeen > 0 && dataRowsSeen % progressEveryRows === 0) {
      try {
        onProgress?.(Object.freeze({
          dataRowsSeen,
          parsedRows:Math.max(0, dataRowsSeen - malformedRowsQuarantined),
          malformedRowsQuarantined
        }));
      } catch {
        // Progress observers are diagnostic-only and cannot alter parser acceptance.
      }
    }
    row = [];
  };
  const consume = text => {
    const output = [];
    for (let index = 0; index < text.length; index++) {
      const character = text[index];
      // CR closes a record immediately. If the next code point is LF, count
      // one CRLF delimiter rather than a second empty physical row. This state
      // survives chunk boundaries.
      if (skipLFAfterCR) {
        skipLFAfterCR = false;
        if (character === "\n") {
          recordSeparatorsCRLF++;
          if (pendingCRWasBlank) blankPhysicalRowsSkipped++;
          pendingCRWasBlank = false;
          continue;
        }
        recordSeparatorsCROnly++;
        if (pendingCRWasBlank) blankPhysicalRowsSkipped++;
        pendingCRWasBlank = false;
      }
      if (discardRecords) continue;
      if (!headerSeen && row.length === 0 && field.length === 0 && !inQuotes && character === "\uFEFF") continue;
      if (inQuotes) {
        if (quotePending) {
          quotePending = false;
          quotedSkipLFAfterCR = false;
          if (character === "\"") {
            field += "\"";
            continue;
          }
          inQuotes = false;
          afterQuote = true;
        } else if (character === "\"") {
          quotedSkipLFAfterCR = false;
          quotePending = true;
          continue;
        } else {
          if (character === "\r" || character === "\n") quotedNewlineCharacters++;
          if (character === "\r") {
            quotedLineBreaks++;
            quotedSkipLFAfterCR = true;
          } else if (character === "\n") {
            if (!quotedSkipLFAfterCR) quotedLineBreaks++;
            quotedSkipLFAfterCR = false;
          } else {
            quotedSkipLFAfterCR = false;
          }
          field += character;
          if (field.length > MAX_RECORD_CHARS) {
            markInvalid("MaCoCu TSV field exceeds the bounded record limit.", "SOURCE_RECORD_TOO_LARGE");
          }
          continue;
        }
      }
      if (afterQuote) {
        if (character === "\t") { finishField(); continue; }
        if (character === "\n") {
          recordSeparatorsLF++;
          finishRow(output);
          continue;
        }
        if (character === "\r") {
          skipLFAfterCR = true;
          pendingCRWasBlank = false;
          finishRow(output);
          continue;
        }
        // Python csv.reader defaults to strict=False and appends a non-delimiter
        // suffix after a closing quote to the same field. Mirror that upstream
        // behavior; source MD5, positional width and quality filters still gate
        // every row eligible for the training selector.
        field += character;
        afterQuote = false;
        if (field.length > MAX_RECORD_CHARS) {
          markInvalid("MaCoCu TSV field exceeds the bounded record limit.", "SOURCE_RECORD_TOO_LARGE");
        }
        continue;
      }
      if (character === "\"" && field.length === 0) {
        inQuotes = true;
        continue;
      }
      if (character === "\t") {
        finishField();
      } else if (character === "\n") {
        recordSeparatorsLF++;
        if (field.length || row.length) finishRow(output);
        else blankPhysicalRowsSkipped++;
      } else if (character === "\r") {
        pendingCRWasBlank = field.length === 0 && row.length === 0;
        skipLFAfterCR = true;
        if (field.length || row.length) finishRow(output);
      } else {
        field += character;
        if (field.length > MAX_RECORD_CHARS) {
          markInvalid("MaCoCu TSV field exceeds the bounded record limit.", "SOURCE_RECORD_TOO_LARGE");
        }
      }
    }
    // Do not expose any rows from a chunk that later proved malformed.
    return discardRecords ? [] : output;
  };

  try {
    for await (const chunk of readable) {
      if (decodingFailed) continue;
      let text;
      try {
        text = typeof chunk === "string" ? chunk : decoder.decode(chunk, { stream: true });
      } catch {
        decodingFailed = true;
        markInvalid("MaCoCu TSV is not valid UTF-8.", "SOURCE_ENCODING_INVALID");
        continue;
      }
      for (const record of consume(text)) yield record;
    }
    if (!decodingFailed) {
      let tail = "";
      try {
        tail = decoder.decode();
      } catch {
        markInvalid("MaCoCu TSV is not valid UTF-8.", "SOURCE_ENCODING_INVALID");
      }
      for (const record of consume(tail)) yield record;
    }
  } catch (error) {
    if (error?.code?.startsWith?.("SOURCE_")) throw error;
    fail("MaCoCu TSV stream could not be read completely.", "SOURCE_STREAM_READ_FAILED");
  }

  if (skipLFAfterCR) {
    recordSeparatorsCROnly++;
    if (pendingCRWasBlank) blankPhysicalRowsSkipped++;
    skipLFAfterCR = false;
    pendingCRWasBlank = false;
  }
  if (!discardRecords && quotePending) {
    quotePending = false;
    inQuotes = false;
    afterQuote = true;
  }
  if (!discardRecords && inQuotes) {
    markInvalid("MaCoCu TSV ended inside a quoted field.");
  }
  if (!discardRecords && (field.length || row.length)) {
    trailingRecordWithoutSeparator = true;
    const output = [];
    finishRow(output);
    for (const record of output) yield record;
  }
  try {
    onParserStatistics?.(Object.freeze({
      headerColumns:headerSeen ? (headerMatches ? MACOCU_COLUMNS.length : row.length) : 0,
      dataRowsSeen,
      parsedRows:Math.max(0, dataRowsSeen - malformedRowsQuarantined),
      malformedRowsQuarantined,
      malformedRowColumnCounts:Object.freeze(Object.fromEntries(Object.entries(malformedRowColumnCounts).sort((a,b)=>Number(a[0])-Number(b[0])))),
      blankPhysicalRowsSkipped,
      recordSeparators:Object.freeze({
        crlf:recordSeparatorsCRLF,
        lf:recordSeparatorsLF,
        crOnly:recordSeparatorsCROnly,
        total:recordSeparatorsCRLF + recordSeparatorsLF + recordSeparatorsCROnly
      }),
      quotedNewlineCharacters,
      quotedLineBreaks,
      trailingRecordWithoutSeparator,
      parseErrorCode:parseError?.code ?? null
    }));
  } catch {
    // Diagnostic observers cannot change the corpus parser's outcome.
  }
  if (parseError !== null) throw parseError;
  if (!headerSeen) fail("MaCoCu TSV is empty or has no header.", "SOURCE_FORMAT_INVALID");
  if (!headerMatches) fail("MaCoCu TSV header does not contain exactly 28 positional fields.", "SOURCE_FORMAT_INVALID");
  if (dataRowsSeen === 0) fail("MaCoCu TSV contains no data records.", "SOURCE_TEXT_TOO_SHORT");
}

export function verifyRuntime30MaCoCuRightsProof(source, pageHtml) {
  assertApprovedTestValidationSource(source);
  if (source?.sourceType !== "macocu-parallel-sentence-tsv") {
    fail("MaCoCu rights verification requires an individually allowlisted source.", "SOURCE_NOT_ALLOWLISTED");
  }
  const proof = String(pageHtml)
    .replace(/<script\b[\s\S]*?<\/script>/giu, " ")
    .replace(/<style\b[\s\S]*?<\/style>/giu, " ")
    .replace(/<[^>]+>/gu, " ")
    .replace(/&nbsp;/giu, " ")
    .replace(/&amp;/giu, "&")
    .replace(/&quot;/giu, "\"")
    .replace(/&#39;|&apos;/giu, "'")
    .replace(/&lt;/giu, "<")
    .replace(/&gt;/giu, ">")
    .replace(/\s+/gu, " ")
    .trim();
  const cc0 = /CC0[-\s]*No Rights Reserved/iu.test(proof) ||
    /Creative Commons Zero(?:\s+1\.0)?/iu.test(proof) ||
    /CC0\s*1\.0/iu.test(proof);
  if (!proof.includes(source.title) ||
      !proof.includes(source.path) ||
      !proof.toLowerCase().includes(String(source.expectedMd5).toLowerCase()) ||
      !cc0) {
    fail("Official CLARIN.SI item page does not prove the exact MaCoCu title, sentence-file MD5 and CC0 license.", "SOURCE_LICENSE_UNVERIFIED");
  }
  return Object.freeze({
    verified:true,
    license:"CC0-1.0",
    proofUrl:source.licenseProofUrl,
    sourceId:source.sourceId,
    title:source.title,
    file:source.path,
    expectedMd5:source.expectedMd5
  });
}

function hasOnlyAcceptedParagraphQuality(value) {
  const labels = String(value ?? "").split("+").map(label => label.trim().toLowerCase());
  return labels.length > 0 &&
    labels.every(label => label.length > 0 && ACCEPTED_PARAGRAPH_QUALITY.has(label));
}

export function evaluateRuntime30MaCoCuRow(row, source) {
  if (!Array.isArray(row) || row.length !== MACOCU_COLUMNS.length) {
    return Object.freeze({ accepted: false, reason: "schema" });
  }
  const language = source?.languageBase;
  if (!["tr","el","uk"].includes(language)) return Object.freeze({ accepted:false, reason:"language-policy" });
  if (!isFalseFlag(row[22])) return Object.freeze({ accepted:false, reason:"personal-information-or-unknown" });
  // Multi-paragraph segments serialize one quality label per paragraph,
  // joined with "+". Preserve the normalized values in evidence while checking
  // every component independently; a short/unknown component rejects the row.
  const sourceParagraphQuality=String(row[15]??"").trim().toLowerCase();
  const targetParagraphQuality=String(row[16]??"").trim().toLowerCase();
  if (!hasOnlyAcceptedParagraphQuality(sourceParagraphQuality) ||
      !hasOnlyAcceptedParagraphQuality(targetParagraphQuality)) {
    return Object.freeze({ accepted:false, reason:"paragraph-quality" });
  }
  // MaCoCu direction labels describe which side is original and whether the
  // opposite side was human- or machine-translated. The registered corpora
  // store the target language in src_text and English in trg_text, so only
  // source-original / target-human-translation pairs are retained.
  if (String(row[24]??"").trim().toLowerCase() !== "first-orig-second-ht") {
    return Object.freeze({ accepted:false, reason:"non-native-or-machine-translation-direction" });
  }
  const bleualign = finiteScore(row[4]);
  const bifixerRanking = finiteBifixerRanking(row[20]);
  const bicleaner = finiteScore(row[21]);
  if (bleualign === null || bleualign < MIN_BLEUALIGN ||
      bifixerRanking === null ||
      bicleaner === null || bicleaner < MIN_BICLEANER_AI) {
    return Object.freeze({ accepted:false, reason:"quality-threshold" });
  }
  const text = String(row[2] ?? "").normalize("NFC").trim();
  if (text.length < 20 || text.length > 20_000 || !hasExpectedScript(text, language)) {
    return Object.freeze({ accepted:false, reason:"language-or-length" });
  }
  const pairHash = String(row[19] ?? "").trim();
  if (!/^[a-f0-9]{16,128}$/iu.test(pairHash)) {
    return Object.freeze({ accepted:false, reason:"missing-pair-hash" });
  }
  const sourceSite=siteKeyFromUrl(row[0]);
  const targetSite=siteKeyFromUrl(row[1]);
  const englishDomain=siteKeyFromHost(row[26]);
  if (!sourceSite || !targetSite || !englishDomain) {
    return Object.freeze({ accepted:false, reason:"source-domain-invalid" });
  }
  if (sourceSite !== targetSite || targetSite !== englishDomain) {
    return Object.freeze({ accepted:false, reason:"cross-domain-alignment" });
  }
  return Object.freeze({
    accepted:true,
    text,
    pairHash,
    domain:targetSite,
    quality:Object.freeze({ bleualign, bifixerRanking, bicleaner, sourceParagraphQuality, targetParagraphQuality })
  });
}

function sampleMacocuTextEvenly(value, maximum) {
  const total = countCodePoints(value);
  if (total <= maximum) return value;
  const windows = 8;
  const contentBudget = maximum - (windows - 1);
  const baseWindowSize = Math.floor(contentBudget / windows);
  const remainder = contentBudget % windows;
  const gapBudget = total - contentBudget;
  const ranges = [];
  let consumed = 0;
  for (let index = 0; index < windows; index++) {
    const size = baseWindowSize + (index < remainder ? 1 : 0);
    const gap = Math.floor(index * gapBudget / (windows - 1));
    const start = consumed + gap;
    ranges.push([start, start + size]);
    consumed += size;
  }
  const output = [];
  let windowIndex = 0;
  let parts = [];
  let pointIndex = 0;
  for (const character of value) {
    const [start, end] = ranges[windowIndex];
    if (pointIndex >= start && pointIndex < end) parts.push(character);
    if (pointIndex + 1 === end && windowIndex < windows - 1) {
      output.push(parts.join(""));
      parts = [];
      windowIndex++;
    }
    pointIndex++;
  }
  output.push(parts.join(""));
  return output.join("\n");
}

function createSampleSelector(source, maxSampleCodePoints) {
  const maximumRecords = 10_000;
  const maximumCandidateRows = resolveRuntime30MaCoCuMaximumCandidateRows(source.languageBase,source.expectedEntries);
  const reservoir = [];
  const selectedByHash = new Map();
  const seenEligibleHashes = new Set();
  const random = createDeterministicRandom(source.sourceId + "|" + source.expectedMd5);
  const stride = Math.max(1, Math.ceil(source.expectedEntries / maximumCandidateRows));
  const hashOffset = fnv1a32(source.sourceId + "|" + source.expectedMd5) % stride;
  let eligibleRecords = 0;
  let selectedReservoirReplacements = 0;
  const seenHashes = new Set();
  const domainCounts = new Map();
  const maximumPerDomain = 20;
  let rejectedByReason = Object.create(null);

  const sampleCodePointLimit = Math.min(500_000, Math.max(12_000, Math.floor(maxSampleCodePoints * 4)));
  let sourceRows = 0;
  let sampledCandidateRows = 0;

  const observe = row => {
    sourceRows++;
    const rowHash=String(row?.[19]??"").trim();
    if (!/^[a-f0-9]{16,128}$/iu.test(rowHash)) return;
    if (fnv1a32(rowHash) % stride !== hashOffset) return;
    sampledCandidateRows++;
    const result = evaluateRuntime30MaCoCuRow(row, source);
    if (!result.accepted) {
      rejectedByReason[result.reason] = (rejectedByReason[result.reason] ?? 0) + 1;
      return;
    }
    const existingIndex=selectedByHash.get(result.pairHash);
    if(existingIndex!==undefined){
      const previous=reservoir[existingIndex];
      if(result.quality.bifixerRanking>previous.quality.bifixerRanking){
        reservoir[existingIndex]={...result};
      }
      return;
    }
    // Count each eligible alignment hash once, whether or not it entered the
    // bounded reservoir. Otherwise duplicates omitted from the reservoir would
    // inflate the replacement denominator and receive extra sampling chances.
    if(seenEligibleHashes.has(result.pairHash))return;
    seenEligibleHashes.add(result.pairHash);
    eligibleRecords++;
    const candidate = { ...result };
    if (reservoir.length < maximumRecords) {
      const index=reservoir.length;
      reservoir.push(candidate);
      selectedByHash.set(candidate.pairHash,index);
      return;
    }
    const replacementIndex = Math.floor(random() * eligibleRecords);
    if (replacementIndex < maximumRecords) {
      const removed=reservoir[replacementIndex];
      selectedByHash.delete(removed.pairHash);
      reservoir[replacementIndex] = candidate;
      selectedByHash.set(candidate.pairHash,replacementIndex);
      selectedReservoirReplacements++;
    }
  };

  const finish = () => {
    const unique = [];
    for (const candidate of reservoir) {
      if (seenHashes.has(candidate.pairHash)) continue;
      seenHashes.add(candidate.pairHash);
      const domainCount = domainCounts.get(candidate.domain) ?? 0;
      if (domainCount >= maximumPerDomain) continue;
      domainCounts.set(candidate.domain, domainCount + 1);
      unique.push(candidate.text);
    }
    const combined = unique.join("\n");
    const text = sampleMacocuTextEvenly(combined, sampleCodePointLimit);
    const points = countCodePoints(text);
    return {
      text,
      sourceRows,
      maximumCandidateRows,
      candidateStride:stride,
      sampledCandidateRows,
      eligibleSampledRecords:eligibleRecords,
      uniqueSampledRecords:unique.length,
      sampledCodePoints:points,
      uniqueDomainCount:domainCounts.size,
      rejectedByReason:Object.freeze({ ...rejectedByReason }),
      sampleCodePointLimit,
      selectedReservoirReplacements
    };
  };
  return { observe, finish };
}

function retryableStreamError(error) {
  if (TRANSIENT_HTTP.has(Number(error?.httpStatus))) return true;
  if (error?.name === "TypeError") return true;
  const code = String(error?.code ?? "");
  return ["ECONNRESET","ECONNREFUSED","ETIMEDOUT","EPIPE","UND_ERR_SOCKET","UND_ERR_CONNECT_TIMEOUT","TimeoutError","AbortError"].includes(code);
}

/**
 * Stream and validate the official CLARIN.SI MaCoCu sentence-level TSV.
 * Compressed bytes are MD5/SHA-256 checked while streaming into gunzip; raw
 * text is never written to disk. Only native-original, non-PII, non-boilerplate,
 * high-quality native-language segments are retained transiently in memory.
 */
export async function acquireRuntime30MaCoCuParallelCorpus(source, deps = {}) {
  assertApprovedTestValidationSource(source);
  validateClarinUrl(source.sourceUrl);
  if (source.sourceType !== "macocu-parallel-sentence-tsv") {
    fail("MaCoCu acquisition requires an individually allowlisted MaCoCu source.", "SOURCE_NOT_ALLOWLISTED");
  }
  const fetchImpl = deps.fetchImpl ?? fetch;
  const maxAttempts = deps.maxAttempts ?? 3;
  const requestTimeoutMs = deps.requestTimeoutMs ?? 900_000;
  const maxCompressedBytes = source.maxCompressedBytes;
  const maxUncompressedBytes = source.maxUncompressedBytes;
  const maximumQuarantinedRows = resolveRuntime30MaCoCuQuarantineLimit(source.expectedEntries);
  if (!Number.isSafeInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 3 ||
      !Number.isSafeInteger(requestTimeoutMs) || requestTimeoutMs < 10_000 || requestTimeoutMs > 900_000 ||
      !Number.isSafeInteger(maxCompressedBytes) || maxCompressedBytes < 1 ||
      !Number.isSafeInteger(maxUncompressedBytes) || maxUncompressedBytes < 1) {
    fail("MaCoCu streaming limits are invalid or exceed the bounded policy.", "SOURCE_ARGUMENT_INVALID");
  }
  const maxSampleCodePoints = Number.isSafeInteger(deps.maxSampleCodePoints)
    ? Math.max(4_000, Math.min(250_000, deps.maxSampleCodePoints))
    : 30_000;
  const sleep = deps.sleepImpl ?? (milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds)));
  let lastError = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (deps.signal?.aborted) fail("MaCoCu acquisition cancelled.", "SOURCE_ACQUISITION_ABORTED");
    let response = null;
    let requestUrl = source.sourceUrl;
    try {
      for (let redirects = 0; redirects <= 5; redirects++) {
        validateClarinUrl(requestUrl);
        const timeoutSignal = AbortSignal.timeout(requestTimeoutMs);
        const signal = deps.signal ? AbortSignal.any([deps.signal, timeoutSignal]) : timeoutSignal;
        response = await fetchImpl(requestUrl, {
          redirect:"manual",
          signal,
          headers:{ accept:"application/gzip, application/octet-stream", "user-agent":"MotorLiterario-RUNTIME30/1.0" }
        });
        if (![301,302,303,307,308].includes(response.status)) break;
        if (redirects === 5) fail("MaCoCu download exceeded the five-redirect limit.", "SOURCE_REDIRECT_INVALID");
        const location = response.headers?.get?.("location");
        if (typeof location !== "string" || !location) fail("MaCoCu redirect omitted its location.", "SOURCE_REDIRECT_INVALID");
        requestUrl = new URL(location, requestUrl).href;
        validateClarinUrl(requestUrl);
      }
      if (!response?.ok) {
        const status = Number(response?.status ?? 0);
        const error = Object.assign(new Error("CLARIN.SI returned HTTP " + status + "."), { httpStatus:status, code:"SOURCE_HTTP_" + status });
        if (TRANSIENT_HTTP.has(status) && attempt < maxAttempts) {
          await sleep(Math.min(1000 * attempt * attempt, 10_000));
          continue;
        }
        throw error;
      }
      const announcedLength = Number(response.headers?.get?.("content-length"));
      if (Number.isFinite(announcedLength) && announcedLength > maxCompressedBytes) {
        fail("MaCoCu compressed object exceeds its pinned size ceiling.", "SOURCE_SIZE_LIMIT_EXCEEDED");
      }
      if (!response.body) fail("CLARIN.SI response did not provide a streaming body.", "SOURCE_STREAM_MISSING");

      const compressedStream = response.body instanceof Readable
        ? response.body
        : Readable.fromWeb(response.body);
      const md5 = createHash("md5");
      const sha256 = createHash("sha256");
      let compressedBytes = 0;
      let uncompressedBytes = 0;
      const compressedMeter = new Transform({
        transform(chunk, encoding, callback) {
          compressedBytes += chunk.length;
          if (compressedBytes > maxCompressedBytes) {
            callback(Object.assign(new Error("MaCoCu compressed stream exceeded its pinned size ceiling."), { code:"SOURCE_SIZE_LIMIT_EXCEEDED" }));
            return;
          }
          md5.update(chunk);
          sha256.update(chunk);
          callback(null, chunk);
        }
      });
      const decompressedMeter = new Transform({
        transform(chunk, encoding, callback) {
          uncompressedBytes += chunk.length;
          if (uncompressedBytes > maxUncompressedBytes) {
            callback(Object.assign(new Error("MaCoCu decompressed stream exceeded its pinned expansion ceiling."), { code:"SOURCE_DECOMPRESSION_LIMIT_EXCEEDED" }));
            return;
          }
          callback(null, chunk);
        }
      });
      const gunzip = createGunzip();
      const selector = createSampleSelector(source, maxSampleCodePoints);
      let malformedRowsQuarantined = 0;
      let parserStatistics = null;
      const pipePromise = pipeline(compressedStream, compressedMeter, gunzip, decompressedMeter, {
        ...(deps.signal ? { signal:deps.signal } : {})
      });
      try {
        for await (const row of parseRuntime30MaCoCuTsvRecords(decompressedMeter, {
          maxQuarantinedRows:maximumQuarantinedRows,
          onMalformedRow: detail => {
            malformedRowsQuarantined = detail.quarantinedRows;
          },
          onProgress: statistics => {
            deps.onProgress?.(Object.freeze({
              event:"macocu-parser-progress",
              sourceId:source.sourceId,
              ...statistics,
              expectedEntries:source.expectedEntries,
              maximumQuarantinedRows
            }));
          },
          onParserStatistics: statistics => {
            parserStatistics = statistics;
            deps.onProgress?.(Object.freeze({
              event:"macocu-parser-statistics",
              sourceId:source.sourceId,
              ...statistics
            }));
          }
        })) selector.observe(row);
        await pipePromise;
      } catch (error) {
        await pipePromise.catch(() => {});
        const checksumDiagnosableCodes = [
          "SOURCE_FORMAT_INVALID","SOURCE_QUARANTINE_LIMIT_EXCEEDED",
          "SOURCE_ENCODING_INVALID","SOURCE_RECORD_TOO_LARGE",
          "SOURCE_STREAM_READ_FAILED","Z_DATA_ERROR","Z_BUF_ERROR"
        ];
        if (checksumDiagnosableCodes.includes(error?.code)) {
          // Structural errors and gzip truncation can be caused by an upstream
          // proxy serving a partial/error object. The compressed meter has
          // hashed every byte received, so retry when its digest differs from
          // the exact CLARIN object pin. If the digest matches, the bad format
          // belongs to the pinned source itself and remains a fatal rejection.
          const observedMd5 = md5.digest("hex");
          if (observedMd5 !== source.expectedMd5) {
            lastError = Object.assign(
              new Error("CLARIN.SI response bytes differ from the exact owner-pinned MaCoCu file checksum."),
              { code:"SOURCE_NETWORK_RETRIES_EXHAUSTED" }
            );
            deps.onProgress?.(Object.freeze({
              event:"macocu-upstream-payload-checksum-mismatch",
              sourceId:source.sourceId,
              attempt,
              maximumAttempts:maxAttempts,
              expectedMd5:source.expectedMd5,
              observedMd5,
              acquisitionErrorCode:error.code,
              action:attempt < maxAttempts ? "retry-same-pinned-url" : "quarantine-source"
            }));
            if (attempt < maxAttempts) {
              await sleep(Math.min(1000 * attempt * attempt, 10_000));
              continue;
            }
            break;
          }
        }
        if (error?.code === "SOURCE_STREAM_READ_FAILED" ||
            error?.code === "Z_DATA_ERROR" || error?.code === "Z_BUF_ERROR") {
          fail("MaCoCu gzip stream is corrupt, truncated or cannot be read.", "SOURCE_ARCHIVE_INVALID");
        }
        if (error?.code?.startsWith?.("SOURCE_")) throw error;
        throw error;
      }
      if (compressedBytes < 1 || uncompressedBytes < 1 ||
          compressedBytes > maxCompressedBytes || uncompressedBytes > maxUncompressedBytes) {
        fail("MaCoCu stream sizes are outside the pinned bounds.", "SOURCE_SIZE_LIMIT_EXCEEDED");
      }
      const actualMd5 = md5.digest("hex");
      if (actualMd5 !== source.expectedMd5) {
        // Keep byte-integrity enforcement strict while allowing bounded retries
        // for a stale proxy/object response. A non-matching copy is never passed
        // to the sample selector as accepted training data.
        lastError = Object.assign(
          new Error("CLARIN.SI response bytes differ from the exact owner-pinned MaCoCu file checksum."),
          { code:"SOURCE_NETWORK_RETRIES_EXHAUSTED" }
        );
        deps.onProgress?.(Object.freeze({
          event:"macocu-upstream-payload-checksum-mismatch",
          sourceId:source.sourceId,
          attempt,
          maximumAttempts:maxAttempts,
          expectedMd5:source.expectedMd5,
          observedMd5:actualMd5,
          action:attempt < maxAttempts ? "retry-same-pinned-url" : "quarantine-source"
        }));
        if (attempt < maxAttempts) {
          await sleep(Math.min(1000 * attempt * attempt, 10_000));
          continue;
        }
        break;
      }
      const actualSha256 = sha256.digest("hex");
      const selection = selector.finish();
      const recordCountAudit = auditRuntime30MaCoCuRecordCount(
        selection.sourceRows,
        malformedRowsQuarantined,
        source.expectedEntries
      );
      const physicalLineCountAudit = auditRuntime30MaCoCuPhysicalLineCount(
        recordCountAudit.parsedRows,
        recordCountAudit.malformedRowsQuarantined,
        parserStatistics?.quotedLineBreaks ?? -1,
        parserStatistics?.blankPhysicalRowsSkipped ?? -1,
        source.expectedEntries
      );
      deps.onProgress?.(Object.freeze({
        event:"macocu-record-count-audited",
        sourceId:source.sourceId,
        ...recordCountAudit,
        ...physicalLineCountAudit,
        physicalRowsIncludingBlankLines:physicalLineCountAudit.verifiedPhysicalDataLineCount,
        physicalRowsIncludingBlankLinesMatchOfficial:physicalLineCountAudit.matches,
        recordSeparators:parserStatistics?.recordSeparators ?? null,
        quotedNewlineCharacters:parserStatistics?.quotedNewlineCharacters ?? null
      }));
      const verifiedSourceRowCount = recordCountAudit.verifiedSourceRowCount;
      const sampleSelectionDiagnostics = summarizeRuntime30MaCoCuSampleSelection(selection);
      deps.onProgress?.(Object.freeze({
        event:"macocu-sample-selection-audited",
        sourceId:source.sourceId,
        minimumAcceptedSampleCodePoints:MIN_ACCEPTED_SAMPLE_CODE_POINTS,
        accepted:sampleSelectionDiagnostics.sampledCodePoints >= MIN_ACCEPTED_SAMPLE_CODE_POINTS,
        ...sampleSelectionDiagnostics
      }));
      if (!physicalLineCountAudit.matches) {
        fail(
          "MaCoCu physical-line-count mismatch for " + source.sourceId +
          ": parsed=" + physicalLineCountAudit.parsedRows +
          ", quarantined=" + physicalLineCountAudit.malformedRowsQuarantined +
          ", quotedLineBreaks=" + physicalLineCountAudit.quotedLineBreaks +
          ", blankPhysicalRowsSkipped=" + physicalLineCountAudit.blankPhysicalRowsSkipped +
          ", observedPhysicalDataLines=" + physicalLineCountAudit.verifiedPhysicalDataLineCount +
          ", ownerPinnedExpected=" + physicalLineCountAudit.expectedEntries +
          ", difference=" + physicalLineCountAudit.difference + ".",
          "SOURCE_PHYSICAL_LINE_COUNT_MISMATCH"
        );
      }
      if (selection.sampledCodePoints < MIN_ACCEPTED_SAMPLE_CODE_POINTS) {
        fail("MaCoCu high-quality, native-original, non-PII sample is too small after strict filtering.", "SOURCE_TEXT_TOO_SHORT");
      }
      const text = selection.text;
      const textSha256 = createHash("sha256").update(new TextEncoder().encode(text)).digest("hex");
      deps.onProgress?.(Object.freeze({
        event:"macocu-stream-acquisition-completed",
        sourceId:source.sourceId,
        compressedBytes,
        uncompressedBytes,
        records:verifiedSourceRowCount,
        parsedRows:selection.sourceRows,
        malformedRowsQuarantined,
        sampledCandidateRows:selection.sampledCandidateRows,
        eligibleSampledRecords:selection.eligibleSampledRecords,
        selectedUniqueRecords:selection.uniqueSampledRecords,
        selectedCodePoints:selection.sampledCodePoints,
        selectedDomains:selection.uniqueDomainCount,
        rejectedByReason:selection.rejectedByReason,
        rawMd5Verified:true,
        rawSha256:actualSha256,
        textSha256
      }));
      return {
        text,
        rawSha256:actualSha256,
        textSha256,
        rawBytes:compressedBytes,
        recordCount:selection.uniqueSampledRecords,
        license:"CC0-1.0",
        sourceUrl:source.sourceUrl,
        proofUrl:source.licenseProofUrl,
        sourceProofUrl:source.sourceProofUrl,
        licenseProofSha256:deps.licenseProofSha256??null,
        acquisitionRoute:"clarin-macocu-streamed-gzip-tsv",
        macocu:{
          version:source.sourceCommit,
          expectedEntries:source.expectedEntries,
          malformedRowsQuarantined,
          compressedMd5:actualMd5,
          uncompressedBytes,
          sampledCandidateRows:selection.sampledCandidateRows,
          eligibleSampledRecords:selection.eligibleSampledRecords,
          selectedUniqueRecords:selection.uniqueSampledRecords,
          selectedCodePoints:selection.sampledCodePoints,
          selectedDomains:selection.uniqueDomainCount,
          rejectedByReason:selection.rejectedByReason,
          qualityThresholds:Object.freeze({
            bifixerRanking:"positive-finite; higher-is-better; duplicate-resolution-only; not-a-normalized-probability",
            paragraphQuality:["good","neargood"],
            bleualign:MIN_BLEUALIGN,
            nativeTranslationDirection:"first-orig-second-ht",
            sourceTargetSameRegistrableSite:true,
            personalInformationDetected:false
          })
        }
      };
    } catch (error) {
      if (deps.signal?.aborted || error?.code === "SOURCE_ACQUISITION_ABORTED") {
        fail("MaCoCu acquisition cancelled.", "SOURCE_ACQUISITION_ABORTED");
      }
      if (error?.code?.startsWith?.("SOURCE_") && !retryableStreamError(error)) throw error;
      lastError = error;
      if (attempt >= maxAttempts || !retryableStreamError(error)) break;
      await sleep(Math.min(1000 * attempt * attempt, 10_000));
    }
  }
  fail("MaCoCu streaming acquisition failed after bounded retries: " + String(lastError?.name ?? "network failure"),
    "SOURCE_NETWORK_RETRIES_EXHAUSTED");
}
