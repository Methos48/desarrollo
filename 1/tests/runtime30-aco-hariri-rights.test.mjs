import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  HARIRI, calculateLebanonTerms, verifyHaririRights, auditHaririCandidate,
} from "../scripts/audit-runtime30-aco-hariri-rights-candidate.mjs";

const authority = "The Assemblies of al-Hariri. Abu Muhammad al-Qasim ibn Ali al-Hariri (1054--1122) was an Arab philologist and poet.";
const law = [
  "45. Publishers of written or printed works shall have the right to authorize or prohibit the copying of such works by means of photocopying or commercial exploitation.",
  "49. The term of protection granted under this Law to the economic rights of the author, shall be the life of the author and 50 years after his death, to be computed from the end of the year in which the death has occurred.",
  "57. The term of protection granted to publishing houses shall be 50 years, to be computed from the end of the year in which the first publication has taken place.",
  "98. All works, whether published or not, created before the entry into force of this Law, shall enjoy the period of protection prescribed in this Law provided that they have not fallen into the public domain by the effective date of this Law.",
  "101. This law shall be published in the official gazette and it shall have effect two months after its publication.",
].join(" ");

function response(body, contentType = "application/json") {
  const bytes = Buffer.from(body);
  return new Response(bytes, { status: 200, headers: {
    "content-type": contentType, "content-length": String(bytes.length),
  }});
}
function fixture() {
  const pdf = Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(4096, 0x41)]);
  const item = {
    identifier: HARIRI.identifier,
    title: HARIRI.title,
    metadata: [
      { label: "Author/Contributor", value: "Ḥarīrī, 1054-1122, author." },
      { label: "Date of publication", value: "1903" },
      { label: "Place of publication", value: "Bayrūt" },
      { label: "Publisher", value: HARIRI.publisher },
    ],
  };
  const manifest = {
    id: HARIRI.manifest,
    type: "Manifest",
    items: Array.from({ length: 568 }, (_, index) => ({ id: "canvas-" + index })),
  };
  const values = new Map([
    [HARIRI.item, response(JSON.stringify(item))],
    [HARIRI.manifest, response(JSON.stringify(manifest))],
    [HARIRI.authorAuthority, response(authority, "text/html")],
    [HARIRI.law, response(law, "text/html")],
    [HARIRI.pdf, response(pdf, "application/pdf")],
  ]);
  return { pdf, fetchImpl: async url => values.get(String(url)) };
}

test("Lebanon author and publisher terms expired before the 1999 law took effect", () => {
  const terms = calculateLebanonTerms(HARIRI, 2026);
  assert.equal(terms.authorTermExpiryDate, "1172-12-31");
  assert.equal(terms.authorPublicDomainFrom, "1173-01-01");
  assert.equal(terms.publisherRightExpiryDate, "1953-12-31");
  assert.equal(terms.publisherRightPublicDomainFrom, "1954-01-01");
  assert.equal(terms.lawEffectiveDate, "1999-06-13");
  assert.equal(terms.preliminaryTermScreenPassed, true);
});

test("exact author authority and statute pass only a preliminary legal-term screen", () => {
  const result = verifyHaririRights(HARIRI, authority, law, 2026);
  assert.equal(result.status, "preliminary-legal-term-screen-passed-not-final-public-domain-certification");
  assert.deepEqual(result.articlesVerified, [45, 49, 57, 98, 101]);
  assert.throws(
    () => verifyHaririRights(HARIRI, authority.replace("1122", "1888"), law, 2026),
    { code: "ACO_HARIRI_AUTHOR_DATES_INVALID" },
  );
  assert.throws(
    () => verifyHaririRights(HARIRI, authority, law.replace("50 years", "70 years"), 2026),
    { code: "ACO_HARIRI_LEGAL_TEXT_INCOMPLETE" },
  );
});

test("exact source hashes create a receipt without storing PDF or authorizing training", async () => {
  const { pdf, fetchImpl } = fixture();
  const calls = [];
  const trackedFetch = async (url, options) => {
    calls.push(String(url));
    assert.equal(options.redirect, "manual");
    assert.ok(options.signal instanceof AbortSignal);
    return fetchImpl(url);
  };
  const report = await auditHaririCandidate(
    { currentYear: 2026 },
    { fetchImpl: trackedFetch, pdfInfoImpl: async () => "Title: Maqamat al-Hariri\nPages: 568\n" },
  );
  assert.equal(calls.length, 5);
  assert.equal(report.schemaVersion, "runtime30-aco-hariri-rights-preflight/1.0.0");
  assert.equal(report.rightsStatus, "preliminary-legal-term-screen-passed-title-page-and-editorial-review-pending");
  assert.equal(report.publicDomainVerified, false);
  assert.equal(report.trainingAuthorized, false);
  assert.equal(report.titlePageVisualReviewRequired, true);
  assert.equal(report.editorialContributionsReviewed, false);
  assert.equal(report.provenance.pdfSha256, createHash("sha256").update(pdf).digest("hex"));
  assert.equal(report.provenance.pdfBytes, pdf.length);
  assert.equal(report.provenance.pdfPageCount, 568);
  assert.equal(report.provenance.pdfPersisted, false);
  assert.equal(report.provenance.rawBookTextExtracted, false);
  assert.equal(report.provenance.rawBookTextStored, false);
  assert.equal(report.provenance.ocrPerformed, false);
});

test("rejects page-count mismatches and redirects away from exact official URLs", async () => {
  const { fetchImpl } = fixture();
  await assert.rejects(
    auditHaririCandidate({}, { fetchImpl, pdfInfoImpl: async () => "Pages: 567\n" }),
    { code: "ACO_HARIRI_PDF_PAGE_COUNT_MISMATCH" },
  );
  await assert.rejects(
    auditHaririCandidate({}, {
      fetchImpl: async url => String(url) === HARIRI.item
        ? { ok: true, status: 200, url: "https://evil.example/item", headers: new Headers(),
            arrayBuffer: async () => Buffer.from("{}") }
        : fetchImpl(url),
      pdfInfoImpl: async () => "Pages: 568\n",
    }),
    { code: "ACO_HARIRI_REDIRECT_REJECTED" },
  );
});
