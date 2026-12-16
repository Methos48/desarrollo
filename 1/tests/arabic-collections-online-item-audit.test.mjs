import test from "node:test";
import assert from "node:assert/strict";
import { auditCandidates, parseOptions } from "../scripts/audit-arabic-collections-online.mjs";

const candidate = {
  candidateId: "aco-nyu-nyu_aco000511",
  projectLanguageBase: "ar",
  title: "Madrasat al-shayṭān",
  identifier: "nyu_aco000511",
  resourceType: "book",
  provider: "New York University Libraries",
  itemMetadataUri: "https://sites.dlib.nyu.edu/viewer/api/v1/books/nyu_aco000511",
  iiifManifestUrl: "https://sites.dlib.nyu.edu/viewer/api/presentation/books/nyu_aco000511/manifest.json",
};
const input = { schemaVersion: "runtime30-aco-arabic-candidate-discovery/1.0.0", candidates: [candidate] };
function response(url, json) {
  return { ok: true, status: 200, url, arrayBuffer: async () => new TextEncoder().encode(JSON.stringify(json)).buffer };
}
function mockFetch() {
  const calls = [];
  const item = { identifier: candidate.identifier, metadata: [
    { label: "Creator", value: "Tawfīq al-Ḥakīm" },
    { label: "Date", value: "1955" },
    { label: "Language", value: "Arabic" },
    { label: "Rights", value: "Needs individual review" },
  ] };
  const manifest = { id: candidate.iiifManifestUrl, type: "Manifest", label: { en: ["Madrasat al-shayṭān"] },
    metadata: [{ label: { en: ["Date"] }, value: { en: ["1955"] } }],
    items: [{ id: "canvas-1" }, { id: "canvas-2" }] };
  const fetchImpl = async url => {
    calls.push(String(url));
    if (url === candidate.itemMetadataUri) return response(url, item);
    if (url === candidate.iiifManifestUrl) return response(url, manifest);
    throw new Error("Unexpected URL " + url);
  };
  fetchImpl.calls = calls;
  return fetchImpl;
}

test("hashes ACO item metadata and IIIF but never authorizes training", async () => {
  const fetchImpl = mockFetch();
  const report = await auditCandidates(input, { concurrency: 2 }, { fetchImpl });
  assert.equal(report.candidatesAudited, 1);
  assert.equal(report.metadataAndManifestVerifiedCount, 1);
  assert.equal(report.publicDomainVerifiedCount, 0);
  assert.equal(report.trainingAuthorizedCount, 0);
  const row = report.candidates[0];
  assert.equal(row.identityVerified, true);
  assert.equal(row.manifestIdentityVerified, true);
  assert.equal(row.manifestTypeValid, true);
  assert.equal(row.canvasCount, 2);
  assert.match(row.itemMetadataSha256, /^[a-f0-9]{64}$/u);
  assert.match(row.iiifManifestSha256, /^[a-f0-9]{64}$/u);
  assert.ok(row.dateStatements.some(x => x.value === "1955"));
  assert.ok(row.languageStatements.some(x => x.value === "Arabic"));
  assert.ok(row.rightsStatements.some(x => x.value === "Needs individual review"));
  assert.equal(row.trainingAuthorized, false);
  assert.equal(row.rawBookTextFetched, false);
  assert.equal(row.imageBytesFetched, false);
  assert.equal(row.ocrPerformed, false);
  assert.equal(fetchImpl.calls.length, 2);
});

test("isolates an incorrect item identifier", async () => {
  const fetchImpl = async url => url === candidate.itemMetadataUri
    ? response(url, { identifier: "nyu_aco999999" })
    : response(url, { id: candidate.iiifManifestUrl, type: "Manifest", items: [{ id: "canvas" }] });
  const report = await auditCandidates(input, {}, { fetchImpl });
  assert.equal(report.candidates[0].identityVerified, false);
  assert.equal(report.candidates[0].metadataAndManifestVerified, false);
  assert.equal(report.trainingAuthorizedCount, 0);
});

test("rejects a IIIF-shaped payload without a Presentation Manifest type", async () => {
  const fetchImpl = async url => url === candidate.itemMetadataUri
    ? response(url, { identifier: candidate.identifier })
    : response(url, { id: candidate.iiifManifestUrl, items: [{ id: "canvas" }] });
  const report = await auditCandidates(input, {}, { fetchImpl });
  assert.equal(report.candidates[0].manifestIdentityVerified, true);
  assert.equal(report.candidates[0].manifestTypeValid, false);
  assert.equal(report.candidates[0].metadataAndManifestVerified, false);
});

test("isolates one malformed manifest without discarding another candidate", async () => {
  const second = { ...candidate, candidateId: "aco-nyu-nyu_aco000512", identifier: "nyu_aco000512",
    itemMetadataUri: "https://sites.dlib.nyu.edu/viewer/api/v1/books/nyu_aco000512",
    iiifManifestUrl: "https://sites.dlib.nyu.edu/viewer/api/presentation/books/nyu_aco000512/manifest.json" };
  const fetchImpl = async url => {
    if (url === candidate.itemMetadataUri) return response(url, { identifier: candidate.identifier });
    if (url === candidate.iiifManifestUrl) return response(url, { id: url, type: "Manifest", items: [{ id: "canvas" }] });
    if (url === second.itemMetadataUri) return response(url, { identifier: second.identifier });
    return response(url, { id: url, type: "Manifest", items: [] });
  };
  const report = await auditCandidates({ ...input, candidates: [candidate, second] }, { concurrency: 2 }, { fetchImpl });
  assert.equal(report.candidatesAudited, 2);
  assert.equal(report.metadataAndManifestVerifiedCount, 1);
  assert.equal(report.candidates[1].metadataAndManifestVerified, false);
});

test("rejects non-ACO URLs before fetching", async () => {
  let calls = 0;
  const bad = { ...candidate, itemMetadataUri: "https://evil.example/books/nyu_aco000511" };
  await assert.rejects(() => auditCandidates({ ...input, candidates: [bad] }, {}, { fetchImpl: async () => { calls++; } }),
    { code: "ACO_CANDIDATE_INVALID" });
  assert.equal(calls, 0);
});

test("rejects redirects away from the official endpoint", async () => {
  const fetchImpl = async () => ({ ok: true, status: 200, url: "https://evil.example/data.json",
    arrayBuffer: async () => new TextEncoder().encode("{}").buffer });
  const report = await auditCandidates(input, {}, { fetchImpl });
  assert.equal(report.candidates[0].status, "candidate-audit-failed");
  assert.equal(report.candidates[0].errorCode, "ACO_ITEM_REDIRECT_REJECTED");
});

test("bounds CLI selection and refuses repository output paths", () => {
  assert.equal(parseOptions(["--input=/tmp/in.json", "--output=/tmp/out.json", "--max-items=50"]).maxItems, 50);
  assert.throws(() => parseOptions(["--input=/tmp/in.json", "--output=README.md"]), { code: "OUTPUT_PATH_INSIDE_REPOSITORY" });
  assert.throws(() => parseOptions(["--input=/tmp/in.json", "--output=/tmp/out.json", "--concurrency=5"]), RangeError);
});
