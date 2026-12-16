import { createHash } from "node:crypto";
import { appendFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const WORK_ID = "9002094";
const METADATA_URL =
  "https://gongu.copyright.or.kr/gongu/wrt/wrt/view.do?menuNo=200030&wrtSn=" + WORK_ID;
const DOWNLOAD_BASE =
  "https://gongu.copyright.or.kr/gongu/wrt/cmmn/wrtFileDownload.do";
const TITLE = "운수 좋은 날";
const AUTHOR = "현진건";
const FILE_NAME = "현진건-운수_좋은_날+B3356-개벽.txt";
const MAX_BYTES = 20 * 1024 * 1024;
const MIN_TRAINING_CODE_POINTS = 4_000;
const RECEIPT_PATH = path.join(
  process.env.RUNNER_TEMP ?? os.tmpdir(),
  "runtime30-ko-source-preflight.json",
);

/** Resolve the exact filename from RFC 6266 Content-Disposition headers. */
export function resolveKoreanPreflightDispositionFilename(value) {
  if (typeof value !== "string" || value.length === 0) return null;
  const extended = /(?:^|;)\s*filename\*\s*=\s*(?:"([^"]*)"|([^;]*))/iu.exec(value);
  if (extended) {
    const encoded = (extended[1] ?? extended[2] ?? "").trim().replace(/^UTF-8''/iu, "");
    try {
      return decodeURIComponent(encoded);
    } catch {
      return null;
    }
  }
  const plain = /(?:^|;)\s*filename\s*=\s*(?:"([^"]*)"|([^;]*))/iu.exec(value);
  return (plain?.[1] ?? plain?.[2] ?? "").trim() || null;
}

async function fetchOfficial(url) {
  return fetch(url, {
    redirect: "follow",
    headers: {
      "user-agent": "RUNTIME-30-source-rights-preflight/1.0",
      "accept": "text/html, text/plain, application/octet-stream, */*",
    },
    signal: AbortSignal.timeout(25_000),
  });
}

function decodeText(bytes) {
  for (const encoding of ["utf-8", "euc-kr"]) {
    try {
      const decoded = new TextDecoder(encoding, { fatal: true }).decode(bytes);
      if (decoded.includes(TITLE) && decoded.includes(AUTHOR)) {
        return { text: decoded.replace(/^\uFEFF/u, ""), encoding };
      }
    } catch {
      // Try the second supported Korean encoding.
    }
  }
  return null;
}

function countMatches(text, expression) {
  return [...text.matchAll(expression)].length;
}

async function writeResult(result) {
  const markdown =
    "### RUNTIME-30 Korean expired-work source preflight\n\n" +
    JSON.stringify(result, null, 2) + "\n\n" +
    "Metadata/integrity probe only: no source authorization, persistence or training.";
  // The receipt contains only provenance, sizes, hashes and quality metrics.
  // The acquired source text is never written to a file or workflow artifact.
  await writeFile(RECEIPT_PATH, JSON.stringify(result, null, 2) + "\n", {
    encoding: "utf8",
    mode: 0o600,
  });
  const summary = process.env.GITHUB_STEP_SUMMARY;
  if (typeof summary === "string" && summary.length > 0) {
    await appendFile(summary, markdown + "\n", "utf8");
  }
}

async function main() {
  const metadataResponse = await fetchOfficial(METADATA_URL);
  if (!metadataResponse.ok) {
    throw Object.assign(new Error("Official metadata request failed"), {
      code: "KOREAN_METADATA_HTTP_" + metadataResponse.status,
    });
  }
  const metadataHtml = await metadataResponse.text();
  const metadataChecks = Object.freeze({
    pinnedRecord: metadataHtml.includes("wrtSn=" + WORK_ID) || metadataHtml.includes(WORK_ID),
    exactTitle: metadataHtml.includes(TITLE),
    exactAuthor: metadataHtml.includes(AUTHOR),
    officialCommission: metadataHtml.includes("한국저작권위원회"),
    expiredWorksSection: metadataHtml.includes("만료 저작물") || metadataHtml.includes("자유이용 만료"),
    originalPublication1924: metadataHtml.includes("1924.6") || metadataHtml.includes("1924. 6"),
    exactTextFileListed: metadataHtml.includes(FILE_NAME),
  });
  if (Object.values(metadataChecks).some(value => value !== true)) {
    throw Object.assign(new Error("Official work metadata did not match the pinned record"), {
      code: "KOREAN_METADATA_MISMATCH",
      metadataChecks,
    });
  }

  const attempts = [];
  for (let fileSn = 1; fileSn <= 8; fileSn++) {
    const url = DOWNLOAD_BASE + "?wrtSn=" + WORK_ID + "&fileSn=" + fileSn + "&wrtFileTy=01";
    const response = await fetchOfficial(url);
    if (!response.ok) {
      attempts.push({ fileSn, status: response.status, result: "http-rejected" });
      continue;
    }
    const contentDisposition = response.headers.get("content-disposition");
    const contentDispositionFilename =
      resolveKoreanPreflightDispositionFilename(contentDisposition);
    if (contentDispositionFilename !== FILE_NAME) {
      attempts.push({
        fileSn,
        status: response.status,
        contentDispositionFilename,
        result: "content-disposition-filename-mismatch",
      });
      continue;
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength < 1 || bytes.byteLength > MAX_BYTES) {
      attempts.push({ fileSn, status: response.status, byteLength: bytes.byteLength, result: "outside-byte-budget" });
      continue;
    }
    const signature = Buffer.from(bytes.slice(0, 8)).toString("hex");
    if (signature.startsWith("25504446") || signature.startsWith("d0cf11e0") ||
        signature.startsWith("504b0304")) {
      attempts.push({ fileSn, status: response.status, byteLength: bytes.byteLength, result: "binary-nontext-file" });
      continue;
    }
    const decoded = decodeText(bytes);
    if (!decoded) {
      attempts.push({ fileSn, status: response.status, byteLength: bytes.byteLength, result: "not-the-pinned-title-and-author-text" });
      continue;
    }

    const text = decoded.text;
    const codePoints = [...text].length;
    const hangulCodePoints = countMatches(text, /[\u1100-\u11FF\u3130-\u318F\uAC00-\uD7A3]/gu);
    const hanjaCodePoints = countMatches(text, /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/gu);
    const lettersAndNumbers = countMatches(text, /[\p{L}\p{N}]/gu);
    const hanjaShare = lettersAndNumbers === 0 ? 1 : hanjaCodePoints / lettersAndNumbers;
    const hangulShare = lettersAndNumbers === 0 ? 0 : hangulCodePoints / lettersAndNumbers;
    const result = Object.freeze({
      status: "official-bytes-and-metadata-verified; not-authorized-for-training",
      workId: WORK_ID,
      title: TITLE,
      author: AUTHOR,
      originalPublication: "1924-06",
      fileSn,
      expectedFileName: FILE_NAME,
      contentDisposition,
      contentDispositionFilename,
      contentType: response.headers.get("content-type"),
      encoding: decoded.encoding,
      rawByteLength: bytes.byteLength,
      codePoints,
      hangulCodePoints,
      hanjaCodePoints,
      hangulShareOfLettersAndNumbers: Number(hangulShare.toFixed(6)),
      hanjaShareOfLettersAndNumbers: Number(hanjaShare.toFixed(6)),
      rawSha256: createHash("sha256").update(bytes).digest("hex"),
      decodedUtf8Sha256: createHash("sha256").update(Buffer.from(text, "utf8")).digest("hex"),
      minimumTrainingSampleMet: codePoints >= MIN_TRAINING_CODE_POINTS,
      metadataChecks,
      sourceUrl: url,
      metadataUrl: METADATA_URL,
      brazilianRightsProofUrl: "https://www.planalto.gov.br/ccivil_03/leis/l9610.htm",
      qualityDisposition: hanjaShare > 0.05
        ? "mixed-hanja-hangul-requires-linguistic-review"
        : "hangul-dominant-candidate-still-requires-content-review",
      attempts,
    });
    await writeResult(result);
    process.stdout.write("RUNTIME30_KO_SOURCE_PREFLIGHT " + JSON.stringify(result) + "\n");
    return;
  }

  const result = Object.freeze({
    status: "not-retrieved",
    workId: WORK_ID,
    title: TITLE,
    author: AUTHOR,
    metadataChecks,
    attempts,
    reason: "No fileSn from 1 to 8 returned the exact official plain-text title and author.",
    sourceUrl: METADATA_URL,
  });
  await writeResult(result);
  process.stdout.write("RUNTIME30_KO_SOURCE_PREFLIGHT " + JSON.stringify(result) + "\n");
}

try {
  await main();
} catch (error) {
  const code = typeof error?.code === "string" ? error.code : "KOREAN_SOURCE_PREFLIGHT_FAILED";
  const result = {
    status: "not-verified",
    code,
    message: "Official Korean source metadata or bytes could not be verified. No source was authorized or trained.",
    ...(error?.metadataChecks ? { metadataChecks: error.metadataChecks } : {}),
  };
  await writeResult(result);
  process.stdout.write("RUNTIME30_KO_SOURCE_PREFLIGHT " + JSON.stringify(result) + "\n");
}
