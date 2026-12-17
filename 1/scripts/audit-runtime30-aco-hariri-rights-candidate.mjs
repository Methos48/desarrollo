#!/usr/bin/env node
import { createHash } from "node:crypto";
import { execFile as execCallback } from "node:child_process";
import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { pathToFileURL } from "node:url";
const execFile = promisify(execCallback);
export const HARIRI = Object.freeze({
  candidateId: "aco-aub-aub_aco000308", identifier: "aub_aco000308", title: "Maqāmāt al-Ḥarīrī",
  author: "Ḥarīrī", authorBirthYear: 1054, authorDeathYear: 1122, publicationYear: 1903,
  place: "Bayrūt", publisher: "al-Maṭba‘ah al-Adabīyah",
  item: "https://sites.dlib.nyu.edu/viewer/api/v1/books/aub_aco000308",
  manifest: "https://sites.dlib.nyu.edu/viewer/api/presentation/books/aub_aco000308/manifest.json",
  pdf: "https://mc.dlib.nyu.edu/files/books/aub_aco000308/aub_aco000308_lo.pdf",
  authorAuthority: "https://searcharchives.bl.uk/catalog/032-003947468",
  law: "https://www.wipo.int/wipolex/en/legislation/details/2786",
});
const ALLOWED = new Set([HARIRI.item, HARIRI.manifest, HARIRI.pdf, HARIRI.authorAuthority, HARIRI.law]);
const PROOF_LIMIT = 3 * 1024 * 1024, PDF_LIMIT = 80 * 1024 * 1024, MAX_ATTEMPTS = 3, TIMEOUT_MS = 120_000;
function fail(message, code = "ACO_HARIRI_PREFLIGHT_FAILED") { throw Object.assign(new Error(message), { code }); }
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
function htmlText(value) {
  return String(value ?? "").replace(/<script\b[\s\S]*?<\/script>/giu, " ").replace(/<style\b[\s\S]*?<\/style>/giu, " ")
    .replace(/<[^>]+>/gu, " ").replace(/&nbsp;/giu, " ").replace(/&amp;/giu, "&").replace(/&quot;/giu, '"')
    .replace(/&#39;|&apos;/giu, "'").replace(/&lt;/giu, "<").replace(/&gt;/giu, ">").replace(/\s+/gu, " ").trim();
}
function norm(value) { return String(value ?? "").normalize("NFKD").replace(/\p{M}/gu, "").replace(/[’ʻ‘]/gu, "'").toLowerCase().replace(/\s+/gu, " ").trim(); }
function collectStrings(value, output = [], depth = 0) {
  if (depth > 12 || value == null) return output;
  if (typeof value === "string" || typeof value === "number") output.push(String(value));
  else if (Array.isArray(value)) for (const item of value) collectStrings(item, output, depth + 1);
  else if (typeof value === "object") for (const item of Object.values(value)) collectStrings(item, output, depth + 1);
  return output;
}
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function fetchBytes(url, label, limit, accept, deps = {}) {
  if (!ALLOWED.has(url)) fail("Unapproved exact URL: " + url, "ACO_HARIRI_URL_NOT_ALLOWLISTED");
  const fetchImpl = deps.fetchImpl ?? globalThis.fetch;
  if (typeof fetchImpl !== "function") fail("fetch implementation unavailable.", "ACO_HARIRI_FETCH_MISSING");
  let lastError;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const response = await fetchImpl(url, { method: "GET", redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { accept, "user-agent": "RUNTIME30-ACO-Hariri-rights-preflight/1.0" } });
      if ([408, 425, 429].includes(response.status) || response.status >= 500) {
        lastError = new Error(label + " HTTP " + response.status);
        if (attempt < MAX_ATTEMPTS) { await pause(attempt * 300); continue; } break;
      }
      if (!response.ok || response.status !== 200) fail(label + " HTTP " + response.status, "ACO_HARIRI_HTTP_ERROR");
      if (response.url && new URL(response.url).href !== new URL(url).href) fail(label + " redirected from exact URL.", "ACO_HARIRI_REDIRECT_REJECTED");
      const declared = Number(response.headers?.get?.("content-length"));
      if (Number.isFinite(declared) && declared > limit) fail(label + " exceeds byte limit.", "ACO_HARIRI_SIZE_INVALID");
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (!bytes.length || bytes.length > limit) fail(label + " has invalid byte length.", "ACO_HARIRI_SIZE_INVALID");
      return bytes;
    } catch (error) {
      if (String(error?.code ?? "").startsWith("ACO_HARIRI_")) throw error;
      lastError = error;
      if (attempt < MAX_ATTEMPTS) { await pause(attempt * 300); continue; }
    }
  }
  fail(label + " transport failed after " + MAX_ATTEMPTS + " attempts: " + String(lastError?.message ?? "unknown"), "ACO_HARIRI_NETWORK_RETRIES_EXHAUSTED");
}
async function fetchJson(url, label, deps) {
  const bytes = await fetchBytes(url, label, PROOF_LIMIT, "application/json", deps);
  let json;
  try { json = JSON.parse(Buffer.from(bytes).toString("utf8")); } catch { fail(label + " is not valid JSON.", "ACO_HARIRI_JSON_INVALID"); }
  if (!json || typeof json !== "object" || Array.isArray(json)) fail(label + " JSON root is invalid.", "ACO_HARIRI_JSON_INVALID");
  return { json, bytes };
}
export function calculateLebanonTerms(source = HARIRI, currentYear = 2026) {
  if (!Number.isSafeInteger(source.authorDeathYear) || !Number.isSafeInteger(source.publicationYear) || !Number.isSafeInteger(currentYear) || currentYear < 1999)
    fail("Invalid legal term inputs.", "ACO_HARIRI_DATES_INVALID");
  const authorExpiry = source.authorDeathYear + 50, publisherExpiry = source.publicationYear + 50;
  const authorPublicDomainFrom = (authorExpiry + 1) + "-01-01", publisherPublicDomainFrom = (publisherExpiry + 1) + "-01-01";
  const effectiveDate = "1999-06-13";
  return Object.freeze({
    authorTermExpiryDate: authorExpiry + "-12-31", authorPublicDomainFrom,
    publisherRightExpiryDate: publisherExpiry + "-12-31", publisherRightPublicDomainFrom: publisherPublicDomainFrom,
    lawEffectiveDate: effectiveDate, authorAlreadyPublicDomainAtEffectiveDate: authorPublicDomainFrom <= effectiveDate,
    publisherRightAlreadyExpiredAtEffectiveDate: publisherPublicDomainFrom <= effectiveDate,
    preliminaryTermScreenPassed: authorPublicDomainFrom <= effectiveDate && publisherPublicDomainFrom <= effectiveDate,
  });
}
export function verifyHaririRights(source, authorityText, lawText, currentYear = 2026) {
  if (!source || source.identifier !== HARIRI.identifier || source.authorDeathYear !== 1122 || source.authorBirthYear !== 1054 ||
      source.publicationYear !== 1903 || source.place !== "Bayrūt" || source.publisher !== HARIRI.publisher ||
      typeof authorityText !== "string" || typeof lawText !== "string")
    fail("Exact ACO edition, author authority and Lebanon statute are required.", "ACO_HARIRI_RIGHTS_INPUT_INVALID");
  const authority = norm(authorityText);
  if ((!authority.includes("al-hariri") && !authority.includes("hariri")) || !/1054\s*[-–—]{1,2}\s*1122/u.test(authorityText))
    fail("Author authority does not confirm al-Hariri and 1054–1122.", "ACO_HARIRI_AUTHOR_DATES_INVALID");
  const law = htmlText(lawText), has = (n, body) => new RegExp("(?:article\\s*)?" + n + "\\.\\s*" + body, "iu").test(law);
  const articles = [
    has(45, "Publishers of written or printed works shall have the right to authorize or prohibit the copying of such works by means of photocopying or commercial exploitation"),
    has(49, "The term of protection granted under this Law to the economic rights of the author, shall be the life of the author and 50 years after his death, to be computed from the end of the year in which the death has occurred"),
    has(57, "The term of protection granted to publishing houses shall be 50 years, to be computed from the end of the year in which the first publication has taken place"),
    has(98, "All works, whether published or not, created before the entry into force of this Law, shall enjoy the period of protection prescribed in this Law provided that they have not fallen into the public domain by the effective date of this Law"),
    has(101, "This law shall be published in the official gazette and it shall have effect two months after its publication"),
  ];
  if (!articles.every(Boolean)) fail("Lebanon statute lacks required Article 45/49/57/98/101 provisions.", "ACO_HARIRI_LEGAL_TEXT_INCOMPLETE");
  const terms = calculateLebanonTerms(source, currentYear);
  if (!terms.preliminaryTermScreenPassed) fail("Terms were not expired by statute effective date.", "ACO_HARIRI_TERM_SCREEN_FAILED");
  return Object.freeze({ status: "preliminary-legal-term-screen-passed-not-final-public-domain-certification", articlesVerified: [45,49,57,98,101], ...terms });
}
async function pdfPageCount(pdfPath, deps) {
  if (typeof deps.pdfInfoImpl === "function") return String(await deps.pdfInfoImpl(pdfPath));
  const result = await execFile("pdfinfo", [pdfPath], { encoding: "utf8", maxBuffer: 1_000_000 });
  return String(result.stdout ?? "");
}
export async function auditHaririCandidate(options = {}, deps = {}) {
  const capturedAtUtc = options.capturedAtUtc ?? new Date().toISOString();
  if (!Number.isFinite(Date.parse(capturedAtUtc))) fail("Invalid timestamp.", "ACO_HARIRI_TIMESTAMP_INVALID");
  const [item, manifest, authorBytes, lawBytes] = await Promise.all([
    fetchJson(HARIRI.item, "ACO item metadata", deps), fetchJson(HARIRI.manifest, "ACO IIIF manifest", deps),
    fetchBytes(HARIRI.authorAuthority, "British Library author authority", PROOF_LIMIT, "text/html,application/json", deps),
    fetchBytes(HARIRI.law, "WIPO Lebanon Law No. 75/1999", PROOF_LIMIT, "text/html", deps),
  ]);
  const itemText = norm(collectStrings(item.json).join(" ")), manifestText = norm(collectStrings(manifest.json).join(" "));
  for (const field of [HARIRI.title, HARIRI.author, "1054", "1122", "1903", HARIRI.place, HARIRI.publisher])
    if (!itemText.includes(norm(field)) && !manifestText.includes(norm(field)))
      fail("Metadata/manifest omitted exact edition field: " + field, "ACO_HARIRI_ITEM_IDENTITY_INVALID");
  const manifestIdentity = manifestText.includes(HARIRI.identifier) &&
    (manifest.json.type === "Manifest" || manifest.json["@type"] === "sc:Manifest" || manifest.json["@type"] === "Manifest");
  const canvases = Array.isArray(manifest.json.items) ? manifest.json.items.length :
    Array.isArray(manifest.json.sequences?.[0]?.canvases) ? manifest.json.sequences[0].canvases.length : 0;
  if (!manifestIdentity || canvases !== 568) fail("IIIF identity/page count does not match 568 canvases.", "ACO_HARIRI_MANIFEST_INVALID");
  const rights = verifyHaririRights(HARIRI, Buffer.from(authorBytes).toString("utf8"), Buffer.from(lawBytes).toString("utf8"), options.currentYear ?? 2026);
  const pdfBytes = await fetchBytes(HARIRI.pdf, "ACO low-resolution PDF", PDF_LIMIT, "application/pdf,application/octet-stream", deps);
  if (Buffer.from(pdfBytes.slice(0, 5)).toString("ascii") !== "%PDF-" || pdfBytes.length < 1024) fail("Low-resolution file is not a plausible PDF.", "ACO_HARIRI_PDF_INVALID");
  const directory = await mkdtemp(path.join(os.tmpdir(), "runtime30-aco-hariri-"));
  try {
    await chmod(directory, 0o700);
    const pdfPath = path.join(directory, "source.pdf");
    await writeFile(pdfPath, pdfBytes, { flag: "wx", mode: 0o600 });
    const info = await pdfPageCount(pdfPath, deps), pageMatch = /^Pages:\s*(\d+)/mu.exec(info);
    if (!pageMatch || Number(pageMatch[1]) !== 568) fail("PDF page count does not match IIIF 568.", "ACO_HARIRI_PDF_PAGE_COUNT_MISMATCH");
  } finally { await rm(directory, { recursive: true, force: true }); }
  return Object.freeze({
    schemaVersion: "runtime30-aco-hariri-rights-preflight/1.0.0", capturedAtUtc,
    sourceId: HARIRI.candidateId, identifier: HARIRI.identifier, title: HARIRI.title, languageBase: "ar",
    publication: Object.freeze({ author: HARIRI.author, authorBirthYear: HARIRI.authorBirthYear, authorDeathYear: HARIRI.authorDeathYear,
      place: HARIRI.place, publisher: HARIRI.publisher, year: HARIRI.publicationYear, iiifCanvasCount: 568, pdfPageCount: 568 }),
    provenance: Object.freeze({ itemMetadataSha256: sha256(item.bytes), iiifManifestSha256: sha256(manifest.bytes),
      authorAuthoritySha256: sha256(authorBytes), lawProofSha256: sha256(lawBytes), pdfSha256: sha256(pdfBytes),
      pdfBytes: pdfBytes.length, pdfPageCount: 568, pdfPersisted: false, rawBookTextExtracted: false, rawBookTextStored: false, ocrPerformed: false }),
    rights, rightsStatus: "preliminary-legal-term-screen-passed-title-page-and-editorial-review-pending",
    publicDomainVerified: false, trainingAuthorized: false, titlePageVisualReviewRequired: true, editorialContributionsReviewed: false,
  });
}
export function parseOptions(args) {
  const output = args.find(arg => arg.startsWith("--output="))?.slice("--output=".length);
  if (!output || args.length !== 1 || !output.trim()) fail("Supply one --output=FILE argument.", "ACO_HARIRI_OPTIONS_INVALID");
  const resolved = path.resolve(output);
  if (resolved === process.cwd() || resolved.split(path.sep).includes(".git") || resolved.startsWith(path.resolve("1") + path.sep))
    fail("Receipt must remain outside repository.", "ACO_HARIRI_OUTPUT_PATH_INVALID");
  return resolved;
}
async function main() {
  const output = parseOptions(process.argv.slice(2)), report = await auditHaririCandidate();
  const fs = await import("node:fs/promises");
  await fs.writeFile(output, JSON.stringify(report, null, 2) + "\n", { encoding: "utf8", flag: "wx", mode: 0o600 });
  process.stdout.write(JSON.stringify({ sourceId: report.sourceId, rightsStatus: report.rightsStatus,
    pdfSha256: report.provenance.pdfSha256, pdfBytes: report.provenance.pdfBytes, pdfPageCount: 568,
    publicDomainVerified: false, trainingAuthorized: false }) + "\n");
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url)
  main().catch(error => { process.stderr.write(JSON.stringify({ code: error?.code ?? "ACO_HARIRI_PREFLIGHT_FAILED",
    message: String(error?.message ?? error), rawTextStored: false }) + "\n"); process.exitCode = 1; });
