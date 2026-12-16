#!/usr/bin/env node
/** Read-only, bounded ACO item metadata + IIIF manifest audit. Never fetches book content or authorizes training. */
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ORIGIN = "https://sites.dlib.nyu.edu";
const REPOSITORY_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const MAX_ITEMS = 600, MAX_CONCURRENCY = 4;
const MAX_METADATA_BYTES = 2 * 1024 * 1024, MAX_MANIFEST_BYTES = 12 * 1024 * 1024;
function fail(message, code = "ACO_ITEM_AUDIT_INVALID") { throw Object.assign(new Error(message), { code }); }
function within(parent, candidate) {
  const rel = path.relative(path.resolve(parent), path.resolve(candidate));
  return rel === "" || (rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel));
}
function officialUrl(value, prefix, id, manifest = false) {
  if (typeof value !== "string") return false;
  try {
    const u = new URL(value);
    return u.protocol === "https:" && u.origin === ORIGIN && !u.username && !u.password &&
      !u.search && !u.hash && u.pathname.startsWith(prefix) &&
      u.pathname.endsWith(id + (manifest ? "/manifest.json" : ""));
  } catch { return false; }
}
export function parseOptions(args) {
  const values = new Map();
  for (const arg of args) {
    const m = /^--(input|output|max-items|concurrency)=(.*)$/u.exec(arg);
    if (!m || values.has(m[1]) || !m[2].trim()) throw new TypeError("Invalid or duplicate ACO audit option: " + arg);
    values.set(m[1], m[2]);
  }
  if (!values.has("input") || !values.has("output")) throw new TypeError("--input and --output are required.");
  const maxItems = values.has("max-items") ? Number(values.get("max-items")) : 200;
  const concurrency = values.has("concurrency") ? Number(values.get("concurrency")) : 2;
  if (!Number.isSafeInteger(maxItems) || maxItems < 1 || maxItems > MAX_ITEMS) throw new RangeError("--max-items must be 1.." + MAX_ITEMS + ".");
  if (!Number.isSafeInteger(concurrency) || concurrency < 1 || concurrency > MAX_CONCURRENCY) throw new RangeError("--concurrency must be 1.." + MAX_CONCURRENCY + ".");
  const input = path.resolve(values.get("input")), output = path.resolve(values.get("output"));
  if (within(REPOSITORY_ROOT, output)) fail("ACO audit output must remain outside the repository.", "OUTPUT_PATH_INSIDE_REPOSITORY");
  if (input === output) fail("Input candidate inventory cannot be overwritten.", "ACO_AUDIT_INPUT_OUTPUT_COLLISION");
  return Object.freeze({ input, output, maxItems, concurrency });
}
function digest(bytes) { return createHash("sha256").update(bytes).digest("hex"); }
function validCandidate(c) {
  return Boolean(c && typeof c === "object" && !Array.isArray(c) && c.resourceType === "book" &&
    c.projectLanguageBase === "ar" && typeof c.identifier === "string" &&
    /^[a-z0-9]+_aco\d{6}$/u.test(c.identifier) &&
    (c.title == null || (typeof c.title === "string" && c.title.trim())) &&
    officialUrl(c.itemMetadataUri, "/viewer/api/v1/books/", c.identifier) &&
    officialUrl(c.iiifManifestUrl, "/viewer/api/presentation/books/", c.identifier, true));
}
async function boundedBytes(response, limit, label) {
  const declared = Number(response.headers?.get?.("content-length"));
  if (Number.isFinite(declared) && declared > limit) fail(label + " exceeds its size limit.", "ACO_RESPONSE_SIZE_INVALID");
  let bytes;
  if (response.body && typeof response.body.getReader === "function") {
    const reader = response.body.getReader(), chunks = [];
    let total = 0;
    try {
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        const chunk = Buffer.from(part.value);
        total += chunk.length;
        if (total > limit) {
          await reader.cancel().catch(() => {});
          fail(label + " exceeded its streaming size limit.", "ACO_RESPONSE_SIZE_INVALID");
        }
        chunks.push(chunk);
      }
      bytes = Buffer.concat(chunks, total);
    } finally { reader.releaseLock?.(); }
  } else bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length < 2 || bytes.length > limit) fail(label + " has an invalid response size.", "ACO_RESPONSE_SIZE_INVALID");
  return bytes;
}
async function fetchJson(fetchImpl, url, limit, label) {
  let response;
  try {
    response = await fetchImpl(url, {
      headers: { accept: "application/json", "user-agent": "RUNTIME-30-ACO-item-audit/1.0" },
      signal: AbortSignal.timeout(20_000), redirect: "manual",
    });
  } catch { fail(label + " network request failed.", "ACO_ITEM_NETWORK_FAILED"); }
  if (!response?.ok) fail(label + " returned HTTP " + String(response?.status ?? "unknown") + ".", "ACO_ITEM_HTTP_ERROR");
  const final = new URL(response.url || url), requested = new URL(url);
  if (final.origin !== ORIGIN || final.pathname !== requested.pathname || final.search || final.hash)
    fail(label + " did not remain on its exact official ACO endpoint.", "ACO_ITEM_REDIRECT_REJECTED");
  const bytes = await boundedBytes(response, limit, label);
  let json;
  try { json = JSON.parse(bytes.toString("utf8")); }
  catch { fail(label + " did not return valid JSON.", "ACO_ITEM_JSON_INVALID"); }
  if (!json || typeof json !== "object" || Array.isArray(json)) fail(label + " JSON root is not an object.", "ACO_ITEM_JSON_INVALID");
  return { json, sha256: digest(bytes) };
}
function exactIdentity(value, id, depth = 0) {
  if (depth > 12 || value == null) return false;
  if (typeof value === "string") {
    if (value === id) return true;
    try { return new URL(value).pathname.split("/").filter(Boolean).at(-1) === id; }
    catch { return false; }
  }
  if (Array.isArray(value)) return value.some(v => exactIdentity(v, id, depth + 1));
  if (typeof value === "object") return Object.values(value).some(v => exactIdentity(v, id, depth + 1));
  return false;
}
function labelText(value) {
  if (typeof value === "string" || typeof value === "number") return String(value).trim().slice(0, 400);
  if (Array.isArray(value)) return value.slice(0, 8).map(labelText).filter(Boolean).join(" | ").slice(0, 400);
  if (value && typeof value === "object") return labelText(value.en ?? value.ar ?? Object.values(value)[0]);
  return null;
}
function labeledFields(value, prefix) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 80).flatMap(item => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const key = labelText(item.label), text = labelText(item.value);
    return key && text ? [{ key: prefix + "." + key, value: text }] : [];
  });
}
function asArray(value) {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value];
}
function manifestCanvases(manifest) {
  if (Array.isArray(manifest.items)) return manifest.items;
  const seq = Array.isArray(manifest.sequences) ? manifest.sequences[0] : null;
  return Array.isArray(seq?.canvases) ? seq.canvases : [];
}
/**
 * Inventory IIIF image-resource and ImageService identifiers without resolving
 * or fetching them. This enables a later, separately authorized page-acquisition
 * step to pin an exact image source before bytes or OCR are touched.
 */
export function collectAcoManifestImageSources(manifest) {
  const rows = [];
  const servicesByHost = new Map();
  const canvases = manifestCanvases(manifest);
  for (let canvasIndex = 0; canvasIndex < canvases.length; canvasIndex++) {
    const canvas = canvases[canvasIndex];
    const annotations = [];
    if (Array.isArray(canvas?.items)) {
      for (const page of canvas.items) annotations.push(...asArray(page?.items));
    }
    if (Array.isArray(canvas?.images)) annotations.push(...canvas.images);
    for (const annotation of annotations) {
      const bodies = asArray(annotation?.body ?? annotation?.resource);
      for (const body of bodies) {
        if (!body || typeof body !== "object" || Array.isArray(body)) continue;
        const serviceItems = asArray(body.service ?? body.services);
        const serviceIds = [];
        for (const service of serviceItems) {
          if (!service || typeof service !== "object" || Array.isArray(service)) continue;
          const uri = service.id ?? service["@id"];
          if (typeof uri !== "string" || !uri.trim()) continue;
          try {
            const parsed = new URL(uri);
            const record = Object.freeze({
              uri,
              protocol: parsed.protocol,
              host: parsed.host,
              path: parsed.pathname,
              type: typeof (service.type ?? service["@type"]) === "string"
                ? (service.type ?? service["@type"]) : null,
            });
            serviceIds.push(record);
            servicesByHost.set(parsed.host, (servicesByHost.get(parsed.host) ?? 0) + 1);
          } catch {
            serviceIds.push(Object.freeze({ uri, protocol: null, host: null, path: null, type: null }));
          }
        }
        const resourceId = body.id ?? body["@id"] ?? null;
        rows.push(Object.freeze({
          canvasIndex,
          canvasId: canvas?.id ?? canvas?.["@id"] ?? null,
          bodyId: typeof resourceId === "string" ? resourceId : null,
          bodyType: typeof (body.type ?? body["@type"]) === "string" ? (body.type ?? body["@type"]) : null,
          format: typeof body.format === "string" ? body.format : null,
          width: Number.isSafeInteger(body.width) ? body.width : null,
          height: Number.isSafeInteger(body.height) ? body.height : null,
          services: Object.freeze(serviceIds),
        }));
      }
    }
  }
  return Object.freeze({
    imageSourceCount: rows.length,
    imageServiceCount: rows.reduce((sum, row) => sum + row.services.length, 0),
    imageServiceHostCounts: Object.freeze(Object.fromEntries([...servicesByHost.entries()].sort(([a],[b]) => a.localeCompare(b)))),
    imageSources: Object.freeze(rows),
  });
}
function canvasCount(manifest) {
  if (Array.isArray(manifest.items)) return manifest.items.length;
  const seq = Array.isArray(manifest.sequences) ? manifest.sequences[0] : null;
  return Array.isArray(seq?.canvases) ? seq.canvases.length : 0;
}
export async function auditCandidates(input, options = {}, deps = {}) {
  if (!input || input.schemaVersion !== "runtime30-aco-arabic-candidate-discovery/1.0.0" ||
      !Array.isArray(input.candidates) || input.candidates.length === 0)
    fail("Input is not a non-empty ACO candidate report.", "ACO_AUDIT_INPUT_INVALID");
  const maxItems = options.maxItems ?? 200, concurrency = options.concurrency ?? 2;
  if (!Number.isSafeInteger(maxItems) || maxItems < 1 || maxItems > MAX_ITEMS ||
      !Number.isSafeInteger(concurrency) || concurrency < 1 || concurrency > MAX_CONCURRENCY)
    fail("ACO audit limits are invalid.", "ACO_AUDIT_LIMIT_INVALID");
  const capturedAtUtc = options.capturedAtUtc ?? new Date().toISOString();
  if (!Number.isFinite(Date.parse(capturedAtUtc))) fail("capturedAtUtc is invalid.", "ACO_AUDIT_TIMESTAMP_INVALID");
  const candidates = input.candidates.slice(0, maxItems);
  if (candidates.some(c => !validCandidate(c))) fail("Candidate list contains invalid or non-ACO entries.", "ACO_CANDIDATE_INVALID");
  const fetchImpl = deps.fetchImpl ?? globalThis.fetch;
  if (typeof fetchImpl !== "function") fail("A fetch implementation is required.");
  const rows = new Array(candidates.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(concurrency, candidates.length) }, async () => {
    while (true) {
      const index = next++;
      if (index >= candidates.length) return;
      const c = candidates[index];
      try {
        const [item, manifest] = await Promise.all([
          fetchJson(fetchImpl, c.itemMetadataUri, MAX_METADATA_BYTES, "ACO item " + c.identifier),
          fetchJson(fetchImpl, c.iiifManifestUrl, MAX_MANIFEST_BYTES, "ACO IIIF manifest " + c.identifier),
        ]);
        const identityVerified = exactIdentity(item.json, c.identifier);
        const manifestIdentityVerified = [manifest.json.id, manifest.json["@id"]]
          .some(v => typeof v === "string" && v.endsWith("/" + c.identifier + "/manifest.json"));
        const type = manifest.json.type ?? manifest.json["@type"] ?? null;
        const manifestTypeValid = type === "Manifest" || type === "sc:Manifest";
        const canvases = canvasCount(manifest.json);
        const imageInventory = collectAcoManifestImageSources(manifest.json);
        const fields = [
          ...labeledFields(item.json.metadata, "item.metadata"),
          ...labeledFields(item.json.description, "item.description"),
          ...labeledFields(manifest.json.metadata, "manifest.metadata"),
        ].slice(0, 80);
        const select = pattern => fields.filter(row => pattern.test(row.key)).slice(0, 20);
        const verified = identityVerified && manifestIdentityVerified && manifestTypeValid && canvases > 0 && canvases <= 20_000;
        rows[index] = Object.freeze({
          candidateId: c.candidateId, identifier: c.identifier, title: c.title ?? null, provider: c.provider ?? null,
          itemMetadataSha256: item.sha256, iiifManifestSha256: manifest.sha256,
          identityVerified, manifestIdentityVerified, manifestTypeValid, canvasCount: canvases,
          manifestVersion: typeof type === "string" ? type : null,
          manifestTitle: labelText(manifest.json.label),
          manifestProvider: labelText(manifest.json.provider ?? manifest.json.attribution),
          imageSourceCount: imageInventory.imageSourceCount,
          imageServiceCount: imageInventory.imageServiceCount,
          imageServiceHostCounts: imageInventory.imageServiceHostCounts,
          imageSources: imageInventory.imageSources,
          metadataFields: Object.freeze(fields),
          dateStatements: Object.freeze(select(/date|issued|publication/iu)),
          rightsStatements: Object.freeze(select(/rights|license|copyright/iu)),
          languageStatements: Object.freeze(select(/language/iu)),
          metadataAndManifestVerified: verified,
          status: verified ? "metadata-and-manifest-integrity-verified-not-rights-approved" : "candidate-needs-item-review",
          publicDomainVerified: false, trainingAuthorized: false,
          rawBookTextFetched: false, imageBytesFetched: false, ocrPerformed: false,
        });
      } catch (error) {
        rows[index] = Object.freeze({
          candidateId: c.candidateId, identifier: c.identifier, title: c.title ?? null,
          status: "candidate-audit-failed",
          errorCode: typeof error?.code === "string" ? error.code : "ACO_ITEM_AUDIT_FAILED",
          publicDomainVerified: false, trainingAuthorized: false,
          rawBookTextFetched: false, imageBytesFetched: false, ocrPerformed: false,
        });
      }
    }
  });
  await Promise.all(workers);
  const verifiedCount = rows.filter(row => row?.metadataAndManifestVerified === true).length;
  return Object.freeze({
    schemaVersion: "runtime30-aco-item-audit/1.1.0", source: "Arabic Collections Online", capturedAtUtc,
    candidateCountReceived: input.candidates.length, candidatesAudited: rows.filter(Boolean).length,
    metadataAndManifestVerifiedCount: verifiedCount, candidateAuditFailureCount: rows.length - verifiedCount,
    publicDomainVerifiedCount: 0, trainingAuthorizedCount: 0,
    rightsDecision: "not-performed-provider-public-domain-claim-requires-item-specific-review",
    acquisitionScope: "item metadata JSON + IIIF manifest JSON only; no PDF, page images, OCR or book text",
    maxConcurrency: concurrency, candidates: Object.freeze(rows),
    nextGates: Object.freeze([
      "verify author identity and death date with authoritative records",
      "verify edition, publication year and jurisdiction using item-level bibliographic evidence",
      "apply jurisdiction-specific public-domain term; provider collection label is not an individual rights grant",
      "only after legal review, retrieve a pinned PDF and verify exact SHA-256",
      "audit OCR, privacy, sensitive content and takedown state",
      "assign whole works to training or independent holdout before ingestion",
    ]),
  });
}
async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help")) {
    process.stdout.write("ACO item-level metadata/IIIF audit only; it never authorizes training.\n" +
      "node scripts/audit-arabic-collections-online.mjs --input=FILE --output=FILE --max-items=200 --concurrency=2\n");
    return;
  }
  const o = parseOptions(args);
  const report = await auditCandidates(JSON.parse(await readFile(o.input, "utf8")), o);
  await writeFile(o.output, JSON.stringify(report, null, 2) + "\n", { encoding: "utf8", flag: "wx", mode: 0o600 });
  process.stdout.write(JSON.stringify({
    candidatesAudited: report.candidatesAudited,
    metadataAndManifestVerified: report.metadataAndManifestVerifiedCount,
    publicDomainVerified: 0, trainingAuthorized: 0,
  }, null, 2) + "\n");
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch(error => {
    process.stderr.write(JSON.stringify({ code: error?.code ?? "ACO_ITEM_AUDIT_FAILED", message: String(error?.message ?? error) }) + "\n");
    process.exitCode = 1;
  });
}
