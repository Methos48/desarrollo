import test from "node:test";
import assert from "node:assert/strict";
import {
  buildAcoObjectsPageUrl,
  buildAcoSearchPageUrl,
  discoverArabicCollectionsOnline,
  parseAcoDiscoveryOptions,
} from "../scripts/discover-arabic-collections-online.mjs";

const collection = {
  title: "Arabic Collections Online",
  code: "aco",
  partners: [{ name: "New York University Libraries", code: "nyu" }],
  uri: "https://sites.dlib.nyu.edu/viewer/api/v1/collections/aco:nyu",
};
const book = {
  type: "book",
  identifier: "nyu_aco000351",
  title: "Dīwān",
  collections: { code: "aco", name: "Arabic Collections Online" },
  partners: [{ name: "New York University Libraries", code: "nyu" }],
  iiif: { presentation: "https://sites.dlib.nyu.edu/viewer/api/presentation/books/nyu_aco000351/manifest.json" },
  uri: "https://sites.dlib.nyu.edu/viewer/api/v1/books/nyu_aco000351",
};
const response = (docs, start = 0, numFound = docs.length) => ({
  response: { numFound, start, rows: docs.length, docs },
});
function mockFetch(sequence) {
  const calls = [];
  const fetchImpl = async url => {
    calls.push(String(url));
    const item = sequence.shift();
    if (!item) throw new Error("Unexpected request: " + url);
    return {
      ok: true,
      status: 200,
      json: async () => item,
      headers: { get: () => null },
    };
  };
  fetchImpl.calls = calls;
  return fetchImpl;
}

test("builds bounded ACO pagination URLs from the official partner collection URI", () => {
  const url = new URL(buildAcoObjectsPageUrl(collection.uri, 25, 50));
  assert.equal(url.hostname, "sites.dlib.nyu.edu");
  assert.equal(url.pathname, "/viewer/api/v1/collections/aco:nyu");
  assert.equal(url.searchParams.get("rows"), "25");
  assert.equal(url.searchParams.get("start"), "50");
  assert.throws(() => buildAcoObjectsPageUrl("https://evil.example/aco:nyu", 25, 0),
    { code: "ACO_COLLECTION_URL_INVALID" });
  assert.throws(() => buildAcoObjectsPageUrl(collection.uri, 101, 0),
    { code: "ACO_COLLECTION_URL_INVALID" });
});


test("builds safe Solr search URLs filtered to ACO Arabic books and one official partner", () => {
  const url = new URL(buildAcoSearchPageUrl("nyu", 25, 50));
  assert.equal(url.hostname, "sites.dlib.nyu.edu");
  assert.equal(url.pathname, "/viewer/api/v1/search");
  assert.equal(url.searchParams.get("query"),
    "bundle:dlts_book AND sm_collection_code:aco AND sm_collection_partner_code:nyu AND sm_language_code:ara");
  assert.equal(url.searchParams.get("rows"), "25");
  assert.equal(url.searchParams.get("start"), "50");
  assert.throws(() => buildAcoSearchPageUrl("nyu?", 25, 0), { code: "ACO_SEARCH_URL_INVALID" });
  assert.throws(() => buildAcoSearchPageUrl("nyu", 101, 0), { code: "ACO_SEARCH_URL_INVALID" });
});

test("discovers ACO book metadata as candidate-only and does not fetch manifests or book content", async () => {
  const fetchImpl = mockFetch([
    response([collection], 0, 1),
    response([book, { ...book, identifier: "nyu_aco000352", type: "photo" }], 0, 2),
  ]);
  const result = await discoverArabicCollectionsOnline({
    pageSize: 25,
    maxItems: 25,
    capturedAtUtc: "2026-12-15T00:00:00.000Z",
  }, { fetchImpl });
  assert.equal(result.schemaVersion, "runtime30-aco-arabic-candidate-discovery/1.0.0");
  assert.equal(result.status, "metadata-discovery-complete");
  assert.equal(result.candidateCount, 1);
  assert.equal(result.candidates[0].candidateId, "aco-nyu-nyu_aco000351");
  assert.equal(result.candidates[0].projectLanguageBase, "ar");
  assert.equal(result.candidates[0].packageLicense, "Public domain claim by ACO; no CC0 grant asserted");
  assert.match(result.candidates[0].status, /^candidate-metadata-only/u);
  assert.equal(result.candidates[0].trainingAuthorized, false);
  assert.equal(result.acquisitionPerformed, false);
  assert.equal(result.pdfDownloaded, false);
  assert.equal(result.iiifManifestsFetched, false);
  assert.equal(result.ocrPerformed, false);
  assert.equal(result.trainingPerformed, false);
  assert.equal(fetchImpl.calls.length, 2);
  assert.ok(fetchImpl.calls.every(url => new URL(url).hostname === "sites.dlib.nyu.edu"));
  assert.equal(new URL(fetchImpl.calls[1]).pathname, "/viewer/api/v1/collections/aco:nyu");
});


test("falls back to the documented Solr Discovery API when the collection endpoint reports zero resources", async () => {
  const searchPayload = { numFound:1, start:0, docs:[{"bundle":"dlts_book","ss_book_identifier":"nyu_aco000511","ss_title_long":"Madrasat al-shayṭān","sm_collection_code":["aco"],"sm_collection_partner_code":["nyu"],"sm_collection_partner_label":["New York University Libraries"],"sm_language_code":["ara"],"ss_manifest":"https://sites.dlib.nyu.edu/viewer/api/presentation/books/nyu_aco000511/manifest.json"}] };
  const fetchImpl = mockFetch([
    response([collection], 0, 1),
    response([], 0, 0),
    searchPayload,
  ]);
  const result = await discoverArabicCollectionsOnline({
    pageSize:25,maxItems:25,capturedAtUtc:"2026-12-15T00:00:00.000Z",
  },{fetchImpl});
  assert.equal(result.discoveryMethod,"solr-search-fallback");
  assert.equal(result.candidateCount,1);
  assert.equal(result.apiItemCount,1);
  assert.equal(result.searchApiItemCount,1);
  assert.equal(result.searchAudits[0].reportedResourceCount,1);
  assert.equal(result.candidates[0].identifier,"nyu_aco000511");
  assert.equal(result.candidates[0].title,"Madrasat al-shayṭān");
  assert.equal(result.candidates[0].itemMetadataUri,
    "https://sites.dlib.nyu.edu/viewer/api/v1/books/nyu_aco000511");
  assert.equal(result.candidates[0].iiifManifestUrl,
    "https://sites.dlib.nyu.edu/viewer/api/presentation/books/nyu_aco000511/manifest.json");
  assert.equal(result.candidates[0].trainingAuthorized,false);
  assert.equal(result.acquisitionPerformed,false);
  assert.equal(result.iiifManifestsFetched,false);
  assert.equal(fetchImpl.calls.length,3);
  const searchUrl=new URL(fetchImpl.calls[2]);
  assert.equal(searchUrl.pathname,"/viewer/api/v1/search");
  assert.match(searchUrl.searchParams.get("query"),/sm_language_code:ara/u);
});

test("paginates deterministically and reports a bounded partial discovery without inflating counts", async () => {
  const secondBook = { ...book, identifier: "nyu_aco000352", title: "Another Arabic title",
    iiif: { presentation: "https://sites.dlib.nyu.edu/viewer/api/presentation/books/nyu_aco000352/manifest.json" },
    uri: "https://sites.dlib.nyu.edu/viewer/api/v1/books/nyu_aco000352" };
  const fetchImpl = mockFetch([
    response([collection], 0, 1),
    response([book], 0, 2),
    response([secondBook], 1, 2),
  ]);
  const result = await discoverArabicCollectionsOnline({
    pageSize: 1, maxItems: 2, capturedAtUtc: "2026-12-15T00:00:00.000Z",
  }, { fetchImpl });
  assert.equal(result.candidateCount, 2);
  assert.equal(result.status, "metadata-discovery-complete");
  assert.equal(result.apiItemCount, 2);
  assert.equal(result.reportedResourceCount, 2);
  assert.equal(new Set(result.candidates.map(item => item.identifier)).size, 2);
});

test("rejects unstable page totals instead of silently treating a partial catalog as complete", async () => {
  const fetchImpl = mockFetch([
    response([collection], 0, 1),
    response([book], 0, 2),
    response([], 1, 3),
  ]);
  await assert.rejects(
    () => discoverArabicCollectionsOnline({
      pageSize: 1, maxItems: 2, capturedAtUtc: "2026-12-15T00:00:00.000Z",
    }, { fetchImpl }),
    { code: "ACO_TOTAL_CHANGED" },
  );
});


test("Solr discovery validates Arabic language at record level and spreads the bounded sample across partners", async () => {
  const aub = {
    title:"Arabic Collections Online",code:"aco",
    partners:[{name:"American University of Beirut",code:"aub"}],
    uri:"https://sites.dlib.nyu.edu/viewer/api/v1/collections/aco:aub",
  };
  const nyuBook = id => ({
    bundle:"dlts_book",ss_book_identifier:"nyu_aco"+id,ss_title_long:"Arabic NYU "+id,
    sm_collection_code:["aco"],sm_collection_partner_code:["nyu"],
    sm_collection_partner_label:["New York University Libraries"],sm_language_code:["ara"],
    ss_manifest:"https://sites.dlib.nyu.edu/viewer/api/presentation/books/nyu_aco"+id+"/manifest.json",
  });
  const aubBook = id => ({
    bundle:"dlts_book",ss_book_identifier:"aub_aco"+id,ss_title_long:"Arabic AUB "+id,
    sm_collection_code:["aco"],sm_collection_partner_code:["aub"],
    sm_collection_partner_label:["American University of Beirut"],sm_language_code:["ara"],
    ss_manifest:"https://sites.dlib.nyu.edu/viewer/api/presentation/books/aub_aco"+id+"/manifest.json",
  });
  const fetchImpl = mockFetch([
    response([collection,aub],0,2),
    response([],0,0),
    response([],0,0),
    {numFound:10,start:0,docs:[nyuBook("000511"),{...nyuBook("000512"),sm_language_code:["fra"]}]},
    {numFound:10,start:0,docs:[aubBook("000611"),aubBook("000612")]},
  ]);
  const result = await discoverArabicCollectionsOnline({
    pageSize:25,maxItems:4,capturedAtUtc:"2026-12-15T00:00:00.000Z",
  },{fetchImpl});
  assert.equal(result.candidateCount,3);
  assert.equal(result.searchAudits.length,2);
  assert.deepEqual(result.searchAudits.map(item=>item.partnerCode),["nyu","aub"]);
  assert.deepEqual(result.candidates.map(item=>item.sourceLanguageCode),["ara","ara","ara"]);
  assert.deepEqual(result.candidates.map(item=>item.provider),[
    "American University of Beirut","American University of Beirut","New York University Libraries"
  ]);
  assert.equal(result.candidates.some(item=>item.title==="Arabic NYU 000512"),false);
  assert.equal(result.acquisitionPerformed,false);
  assert.equal(result.trainingPerformed,false);
});

test("rejects an empty collection and empty Solr search result rather than producing a false success", async () => {
  const fetchImpl = mockFetch([
    response([collection], 0, 1),
    response([], 0, 0),
    { numFound:0, start:0, docs:[] },
  ]);
  await assert.rejects(
    () => discoverArabicCollectionsOnline({
      capturedAtUtc:"2026-12-15T00:00:00.000Z",
    }, { fetchImpl }),
    { code:"ACO_NO_BOOKS_RETURNED" },
  );
  assert.equal(fetchImpl.calls.length,3);
});

test("rejects item records that do not belong to ACO or point to non-ACO endpoints", async () => {
  const badBook = { ...book, iiif: { presentation: "https://evil.example/manifest.json" } };
  const fetchImpl = mockFetch([
    response([collection], 0, 1),
    response([badBook], 0, 1),
  ]);
  await assert.rejects(
    () => discoverArabicCollectionsOnline({
      capturedAtUtc: "2026-12-15T00:00:00.000Z",
    }, { fetchImpl }),
    { code: "ACO_NO_BOOKS_RETURNED" },
  );
});

test("parses conservative size limits and keeps candidate inventory outside Git", () => {
  assert.deepEqual(parseAcoDiscoveryOptions(["--page-size=50", "--max-items=500"]), {
    pageSize: 50, maxItems: 500, outputPath: null,
  });
  assert.throws(() => parseAcoDiscoveryOptions(["--page-size=101"]), RangeError);
  assert.throws(() => parseAcoDiscoveryOptions(["--max-items=2001"]), RangeError);
  assert.throws(() => parseAcoDiscoveryOptions(["--output=README.md"]), {
    code: "OUTPUT_PATH_INSIDE_REPOSITORY",
  });
});
