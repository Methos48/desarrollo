import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { auditRuntime30AuthorizedRegistry, RUNTIME30_BASE_LANGUAGES } from "../scripts/audit-runtime30-authorized-registry.mjs";
import { assertApprovedTestValidationSource } from "../scripts/external-corpus-policy.mjs";
import { RUNTIME30_THAI_OLDBOOK_TITLES } from "../scripts/runtime30-thai-oldbooks-manifest.mjs";

const registryUrl = new URL("../data/external-corpus/authorized-literature-sources-v1.json", import.meta.url);

test("the closed owner allowlist has exactly 347 item-level authorized sources across all 30 languages", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  const report = auditRuntime30AuthorizedRegistry(registry);
  assert.equal(report.valid, true, report.errors.join("\n"));
  assert.equal(report.languageCount, 30);
  assert.equal(report.missingLanguages.length, 0);
  assert.equal(report.sourceCount, 347);
  assert.equal(report.perLanguage.ko, 6);
  assert.deepEqual([...report.languagesBelowFourSources].sort(), []);
  assert.equal(report.perLanguage.hi, 6);
  assert.equal(report.perLanguage.id, 6);
  assert.equal(report.perLanguage.it, 6);
  assert.equal(report.perLanguage.ur, 6);
  assert.equal(report.perLanguage.ar, 6);
  assert.equal(report.perLanguage.vi, 5);
  assert.equal(report.perLanguage.ta, 6);
  assert.equal(report.perLanguage.th, 80);
  const thaiOldBooks = registry.sources.filter(source => source.sourceType === "cc0-thai-oldbooks-work");
  assert.equal(thaiOldBooks.length, 75);
  assert.deepEqual(thaiOldBooks.map(source => source.title).sort(), [...RUNTIME30_THAI_OLDBOOK_TITLES].sort());
  assert.equal(thaiOldBooks.every(source =>
    source.expectedParquetSha256 === "c9c236ab5eb0bb665528327b21bab0f8ed51092c2600bd0400fcf50ec7620314" &&
    source.expectedParquetBytes === 34710407 &&
    source.workLicense === "Public domain in Thailand" &&
    source.collectionLicense === "CC0-1.0" &&
    source.author === "verified-from-pinned-parquet-row"
  ), true);
  assert.equal(thaiOldBooks.every(source => assertApprovedTestValidationSource(source) === true), true);
  const tamperedThaiOldBook = {...thaiOldBooks[0], expectedXetHash:"0".repeat(64)};
  assert.throws(() => assertApprovedTestValidationSource(tamperedThaiOldBook), {code:"SOURCE_NOT_ALLOWLISTED"});
  assert.equal(report.perLanguage.fa, 6);
  assert.equal(report.perLanguage.bn, 43);
  assert.equal(report.perLanguage.nl, 9);
  assert.equal(report.perLanguage.ru, 6);
  assert.equal(report.perLanguage.pl, 9);
  assert.equal(report.perLanguage.es, 14);
  assert.equal(report.perLanguage.cs, 6);
  assert.equal(report.perLanguage.ro, 6);
  const farsi = registry.sources.find(source => source.sourceId === "commons-fa-chahar-maqaleh-1927");
  assert.ok(farsi);
  assert.equal(farsi.editor, "Mohammad Qazvini");
  assert.equal(farsi.creatorDeathYear, 1949);
  assert.equal(farsi.publicDomainFrom, "2020-01-01");
  assert.equal(farsi.lawProofUrl, "https://www.gesetze-im-internet.de/urhg/__64.html");
  const alteredFarsiProof = {...farsi, lawProofUrl: "https://www.gesetze-im-internet.de/urhg/BJNR012730965.html"};
  assert.throws(() => assertApprovedTestValidationSource(alteredFarsiProof), {code:"SOURCE_NOT_ALLOWLISTED"});
  assert.equal(farsi.expectedFileSha1, "37943da7b3c3ef1b260dd6dd26af98d0bc8ccee3");
  assert.equal(farsi.expectedPageCount, 139);
  assert.deepEqual(farsi.pdfPageRange, {from:7,to:139});
  assert.equal(assertApprovedTestValidationSource(farsi), true);
  const dracor = registry.sources.find(source => source.sourceId === "dracor-ro-carlanii-1849");
  assert.ok(dracor);
  assert.equal(dracor.blobSha,"a7634f1fbc02787fbf8d8448f16e6ef83a867c0c");
  assert.equal(dracor.licenseBlobSha,"0e259d42c996742e9e3cba14c677129b2c1b6311");
  assert.equal(dracor.workLicense,"Public domain in Romania");
  assert.equal(dracor.collectionLicense,"CC0-1.0");
  assert.equal(dracor.publicDomainFrom,"1939-01-01");

  assert.equal(report.perLanguage.tr, 7);
  assert.equal(report.perLanguage.el, 6);
  assert.equal(report.perLanguage.uk, 6);
  assert.equal(report.perLanguage.da, 6);
  assert.equal(report.perLanguage.el, 6);
  assert.equal(report.perLanguage.no, 7);
  assert.equal(report.perLanguage.he, 6);
  assert.equal(report.perLanguage.zh, 12);
  assert.deepEqual(Object.keys(report.perLanguage).sort(), [...RUNTIME30_BASE_LANGUAGES].sort());
  const quality = report.mcmQualityDiagnostics;
  assert.equal(quality.sourceCount, 106);
  assert.equal(quality.wordCountMetadataSourceCount, 75);
  assert.equal(quality.missingWordCountMetadataSourceCount, 31);
  assert.equal(quality.below500WordCount, 11);
  assert.equal(quality.below1500WordCount, 15);
  assert.equal(quality.qualityMarkerCounts["machine-ocr-two-engine-97-percent-unproofread"], 1);
  assert.equal(quality.qualityMarkerCounts["mixed-hanja-hangul-source-review-required"], 1);
  assert.equal(quality.thresholdsAreDiagnosticOnly, true);
  assert.equal(quality.changesAuthorization, false);
  assert.ok(quality.explicitlyMarkedSources.some(source => source.sourceId === "mcm-add-es-486a12c2"));
  assert.ok(quality.below500WordSources.some(source => source.sourceId === "mcm-add-ja-chawan-no-yu-1922"));
  const types = registry.sources.reduce((counts, source) => (counts[source.sourceType] = (counts[source.sourceType] ?? 0) + 1, counts), {});
  assert.equal(report.perLanguage.ja, 27);
  assert.deepEqual(types, {
    "cc0-repository-file": 107,
    "common-voice-sentence-collector": 31,
    "project-gutenberg": 53,
    "commons-public-domain-scan": 5,
    "commons-hindi-public-domain-scan": 2,
    "commons-urdu-public-domain-scan": 2,
    "commons-vietnamese-public-domain-scan": 1,
    "commons-tamil-public-domain-scan": 2,
    "commons-arabic-public-domain-scan": 2,
    "commons-thai-public-domain-scan": 1,
    "commons-ukrainian-public-domain-scan": 1,
    "commons-farsi-public-domain-scan": 1,
    "macocu-parallel-sentence-tsv": 3,
    "soranoha-public-domain-plaintext": 21,
    "cc0-bengali-rabichaya-work": 39,
    "cc0-thai-oldbooks-work": 75,
    "korean-expired-work-plaintext": 1
  });
  const korean=registry.sources.find(source=>source.sourceId==="kcc-ko-un-su-joeun-nal-1924");
  assert.ok(korean);
  assert.equal(korean.sourceType,"korean-expired-work-plaintext");
  assert.equal(korean.expectedFileBytes,25250);
  assert.equal(korean.expectedFileSha256,"b2263f2ada96cd4d45f557ac1c58190e692f39f996b9f7e14f77fbf6dff5fb45");
  assert.equal(assertApprovedTestValidationSource(korean),true);
  const thai=registry.sources.find(source=>source.sourceId==="commons-th-private-international-law-1936");
  assert.ok(thai);
  assert.equal(thai.workLicense,"Public domain in Thailand");
  assert.equal(thai.publicDomainFrom,"2014-01-01");
  assert.equal(thai.authorDeathDate,"1963-01-11");
  assert.equal(thai.expectedFileSha1,null);
  assert.equal(thai.expectedFileBytes,null);
  assert.equal(thai.expectedPageCount,193);
  assert.equal(thai.ocrLanguage,"tha");
  const ukrainian=registry.sources.find(source=>source.sourceId==="commons-uk-zlodii-klenovi-lystky-1928");
  assert.ok(ukrainian);
  assert.equal(ukrainian.workLicense,"Public domain in Ukraine and Brazil");
  assert.equal(ukrainian.publicDomainFrom,"2007-01-01");
  assert.equal(ukrainian.authorDeathDate,"1936-12-07");
  assert.equal(ukrainian.expectedFileSha1,null);
  assert.equal(ukrainian.expectedFileBytes,null);
  assert.equal(ukrainian.expectedPageCount,30);
  assert.deepEqual(ukrainian.pdfPageRange,{from:4,to:28});
  assert.equal(ukrainian.ocrLanguage,"ukr");
  assert.equal(assertApprovedTestValidationSource(ukrainian),true);
  const arabic=registry.sources.find(source=>source.sourceId==="commons-ar-qatf-alzuhur-1885");
  assert.ok(arabic);
  assert.equal(arabic.workLicense,"Public domain in Lebanon");
  assert.equal(arabic.publicDomainFrom,"1940-01-01");
  assert.equal(arabic.expectedFileSha1,null);
  assert.equal(arabic.expectedFileBytes,null);
  assert.equal(arabic.expectedPageCount,728);
  assert.equal(arabic.ocrLanguage,"ara");
  const vietnamese=registry.sources.find(source=>source.sourceId==="commons-vi-co-nhan-dam-luan-1929");
  assert.ok(vietnamese);
  assert.equal(vietnamese.workLicense,"Public domain in Vietnam");
  assert.equal(vietnamese.expectedFileSha1,"b386e774482367f569540b43fc142a1f63d514a4");
  assert.equal(vietnamese.expectedFileBytes,2868273);
  assert.equal(vietnamese.pdfPageRange.from,6);
  assert.equal(vietnamese.pdfPageRange.to,69);
  const tamil=registry.sources.find(source=>source.sourceId==="commons-ta-panchathanthiram-1898");
  assert.ok(tamil);
  assert.equal(tamil.workLicense,"Public domain in India and Brazil");
  assert.equal(tamil.publicDomainFrom,"1921-01-01");
  assert.equal(tamil.expectedFileSha1,"25153a9baf850a54ccb343474bd8130c5ef69ff3");
  assert.equal(tamil.expectedFileBytes,6469148);
  const thenmozhi=registry.sources.find(source=>source.sourceId==="commons-ta-thenmozhi-varalaru-1920");
  assert.ok(thenmozhi);
  assert.equal(thenmozhi.scanFormat,"djvu");
  assert.equal(thenmozhi.author,"A. Muthuthambi Pillai");
  assert.equal(thenmozhi.authorDeathDate,"1917-11-02");
  assert.equal(thenmozhi.publicDomainFrom,"1988-01-01");
  assert.equal(thenmozhi.workLicense,"Public domain in Sri Lanka and Brazil");
  assert.equal(thenmozhi.expectedFileSha1,"305929ccc99e49586a9fe07900de3ed0682ffb1c");
  assert.equal(thenmozhi.expectedFileBytes,43518910);
  assert.equal(thenmozhi.expectedPageCount,202);
  assert.equal(assertApprovedTestValidationSource(thenmozhi),true);
  const rabichaya=registry.sources.filter(source=>source.sourceType==="cc0-bengali-rabichaya-work");
  assert.equal(rabichaya.length,39);
  assert.equal(rabichaya.every(source=>source.languageBase==="bn"&&source.firstPublicationYear<1929&&source.authorDeathYear===1941),true);
  assert.equal(rabichaya.every(source=>source.workLicense==="Public domain in the United States"&&source.collectionLicense==="CC0-1.0"&&source.publicDomainVerified===true),true);
  assert.equal(rabichaya.every(source=>source.expectedParquetSha256==="edbc5c8742db043bc760d77952c31a938b72fd8b45aaa1aa5b3ccf453984855e"),true);
  assert.equal(rabichaya.some(source=>["Jogajog","Shesher Kabita","Dui Bon","Malancha","Char Adhyay","Kabuliwala","Dan-Pratidan"].includes(source.workTitleEn)),false);
  assert.equal(registry.sources.filter(source => source.languageBase === "id").length, 6);
  assert.equal(registry.sources.some(source => source.sourceId === "librivox-indonesia-metadata-train-id"), false);
});

test("MaCoCu preflight quarantine is bound to its exact authorized checksum and parser policy",async()=>{
 const registry=JSON.parse(await readFile(registryUrl,"utf8"));
 const source=registry.sources.find(item=>item.sourceId==="macocu-uk-en-10");
 assert.ok(source?.acquisitionQuarantine);
 const record=source.acquisitionQuarantine;
 assert.equal(record.checksumVerified,true);
 assert.equal(record.expectedMd5,source.expectedMd5);
 assert.equal(record.observedMd5,source.expectedMd5);
 assert.equal(record.dataRowsSeen,record.parsedRows+record.malformedRowsQuarantined);
 assert.equal(record.malformedRowsQuarantined,record.maximumQuarantinedRows+1);
 assert.equal(auditRuntime30AuthorizedRegistry(registry).valid,true);
 const tampered=structuredClone(registry);
 tampered.sources.find(item=>item.sourceId==="macocu-uk-en-10").acquisitionQuarantine.observedMd5="0".repeat(32);
 const rejected=auditRuntime30AuthorizedRegistry(tampered);
 assert.equal(rejected.valid,false);
 assert.ok(rejected.errors.some(error=>error.includes("preflight quarantine")));
 const reassigned=structuredClone(registry);
 reassigned.sources.find(item=>item.sourceId==="macocu-tr-en-20").acquisitionQuarantine=structuredClone(record);
 const reassignedAudit=auditRuntime30AuthorizedRegistry(reassigned);
 assert.equal(reassignedAudit.valid,false);
 assert.ok(reassignedAudit.errors.some(error=>error.includes("unregistered acquisition-quarantine")));
});

test("the added Hindi literary scan is source-, author-, PDF-, and Section-22-pinned", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  const source = registry.sources.find(item => item.sourceId === "commons-hi-hindi-sahitya-ka-itihas-1929");
  assert.ok(source);
  assert.equal(source.languageBase, "hi");
  assert.equal(source.workLicense, "Public domain in India");
  assert.equal(source.authorDeathYear, 1941);
  assert.equal(source.publicationYear, 1929);
  assert.equal(source.publicDomainFrom, "2002-01-01");
  assert.equal(source.expectedFileSha1, "3bb26fb4780ab64086628310fb942f961b81f41a");
  assert.equal(source.expectedFileBytes, 35678790);
  assert.deepEqual(source.pdfPageRange, { from: 1, to: 90 });
  assert.equal(source.ocrLanguage, "hin");
  assert.equal(source.ocrDpi, 150);
});

test("the authorized Indonesian scan windows are individually pinned", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  const scan = registry.sources.find(item => item.sourceId === "commons-id-si-djamin-dan-si-djohan-1918");
  assert.ok(scan);
  assert.deepEqual(scan.pdfPageRange, {from:15,to:22});
  assert.equal(scan.ocrLanguage, "ind");
  assert.equal(scan.rightsJurisdiction, "Indonesia");
  const bweeHoa = registry.sources.find(item => item.sourceId === "commons-id-bwee-hoa-1940");
  assert.ok(bweeHoa);
  assert.equal(bweeHoa.title,"Bwee Hoa");
  assert.equal(bweeHoa.author,"Chen Wen Zwan");
  assert.equal(bweeHoa.publicationYear,1940);
  assert.equal(bweeHoa.authorDeathYear,1952);
  assert.equal(bweeHoa.publicDomainFrom,"2023-01-01");
  assert.equal(bweeHoa.publicDomainVerified,true);
  assert.equal(bweeHoa.workLicense,"Public domain in Indonesia");
  assert.equal(bweeHoa.expectedFileSha1,"02a372fc6fd1f139629fa91dce80e290cfb248ad");
  assert.equal(bweeHoa.expectedFileBytes,53285947);
  assert.equal(bweeHoa.expectedPageCount,148);
  assert.deepEqual(bweeHoa.pdfPageRange,{from:1,to:148});
  assert.equal(bweeHoa.ocrLanguage,"ind");
  assert.equal(assertApprovedTestValidationSource(bweeHoa),true);
  const manoesia = registry.sources.find(item => item.sourceId === "commons-id-manoesia-1930");
  assert.ok(manoesia);
  assert.equal(manoesia.title,"Manoesia");
  assert.equal(manoesia.author,"Liem Khing Hoo");
  assert.equal(manoesia.publicationYear,1930);
  assert.equal(manoesia.authorDeathYear,1945);
  assert.equal(manoesia.publicDomainFrom,"2016-01-01");
  assert.equal(manoesia.publicDomainVerified,true);
  assert.equal(manoesia.workLicense,"Public domain in Indonesia");
  assert.equal(manoesia.expectedFileSha1,null);
  assert.equal(manoesia.expectedFileBytes,null);
  assert.equal(manoesia.expectedPageCount,70);
  assert.deepEqual(manoesia.pdfPageRange,{from:1,to:70});
  assert.equal(manoesia.ocrLanguage,"ind");
  const sair = registry.sources.find(item => item.sourceId === "commons-id-sair-rempah-rempah-1918");
  assert.ok(sair);
  assert.deepEqual(sair.pdfPageRange,{from:10,to:54});
  assert.equal(sair.ocrLanguage,"ind");
  assert.match(sair.sourceVariety,/Historical Low Malay/iu);
  assert.equal(sair.publicDomainProofBasis,"commons-pd-mark-origin-country-life-70-plus-indonesia-article-58");

});

test("the fifty-three authorized Project Gutenberg works remain individually pinned with exact territorial evidence", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  const expected = [
    "project-gutenberg-ro-nuvele-64597",
    "project-gutenberg-cs-citanka-skoly-59765",
    "project-gutenberg-cs-cviceni-malickych-16843",
    "project-gutenberg-cs-sto-jisker-ethickych-68828",
    "project-gutenberg-ro-povesti-62916",
    "project-gutenberg-ro-tara-mea-65565",
    "project-gutenberg-da-hans-raaskov-41956",
    "project-gutenberg-fr-voyage-centre-terre-4791",
    "project-gutenberg-fa-five-selected-short-stories-46740",
    "project-gutenberg-es-don-quijote-2000",
    "project-gutenberg-es-la-regenta-17073",
    "project-gutenberg-es-el-abuelo-66488",
    "project-gutenberg-es-niebla-49836",
    "project-gutenberg-es-azul-52894",
    "project-gutenberg-es-fortunata-jacinta-17013",
    "project-gutenberg-es-tradiciones-peruanas-21282",
    "project-gutenberg-pt-papeis-avulsos-57001",
    "project-gutenberg-it-divina-commedia-1012",
    "project-gutenberg-it-cosi-parlarono-due-imbecilli-79683",
    "project-gutenberg-nl-mei-droom-26530",
    "project-gutenberg-nl-klimop-59353",
    "project-gutenberg-nl-onder-de-mooren-36973",
    "project-gutenberg-nl-hilda-van-suylenburg-65536",
    "project-gutenberg-nl-majoor-frans-20794",
    "project-gutenberg-nl-specialiteiten-10664",
    "project-gutenberg-da-det-graa-hus-12987",
    "project-gutenberg-da-stuk-12698",
    "project-gutenberg-el-erga-poiimata-pez-34169",
    "project-gutenberg-el-ai-dyo-diathikai-32796",
    "project-gutenberg-no-sult-30027",
    "project-gutenberg-da-pelle-eroboreren-76563",
    "project-gutenberg-da-samlede-vaerker-24486",
    "project-gutenberg-el-poios-fo-34133",
    "project-gutenberg-ro-poezii-35323",
    "project-gutenberg-sv-mor-i-sutre-17015",
    "project-gutenberg-sv-elsa-52966",
    "project-gutenberg-sv-nyarsafton-50112",
    "project-gutenberg-sv-forvillelser-21862",
    "project-gutenberg-zh-zhao-hua-xi-shi-25271",
    "project-gutenberg-zh-xia-pian-qi-wen-27768",
    "project-gutenberg-he-bet-nekhot-ha-alakhot-43740",
    "project-gutenberg-he-hazofe-lebeit-israel-45252",
    "project-gutenberg-no-vildanden-13041",
    "project-gutenberg-no-styggen-34183",
    "project-gutenberg-no-markens-grode-43724",
    "project-gutenberg-zh-yu-li-hun-25521",
    "project-gutenberg-ru-duhovnye-ody-14741",
    "project-gutenberg-ru-krasavitse-tabak-5316",
    "project-gutenberg-pl-jeden-miesiac-28014",
    "project-gutenberg-pl-moja-beatrice-27871",
    "project-gutenberg-pl-pobudka-27928",
    "project-gutenberg-pl-threny-34708",
    "project-gutenberg-pl-wieslaw-27835"
  ];
  assert.deepEqual(registry.sources.filter(source => source.sourceType === "project-gutenberg").map(source => source.sourceId).sort(), expected.sort());
  const citanka=registry.sources.find(source=>source.sourceId==="project-gutenberg-cs-citanka-skoly-59765");
  assert.equal(citanka.authorshipType,"coauthored-indivisible");
  assert.deepEqual(citanka.authorDeathYears,[
    {author:"Jan Stastný",deathYear:1913},
    {author:"Jan Lepar",deathYear:1902},
    {author:"Josef Sokol",deathYear:1912}
  ]);
  for (const source of registry.sources.filter(item => item.sourceType === "project-gutenberg")) {
    assert.equal(source.rightsJurisdiction, "United States");
    assert.equal(source.workLicense, "Public domain in the USA");
    assert.equal(source.sourceUrl, source.ebookId === 4791
      ? "https://www.gutenberg.org/ebooks/4791.txt.utf-8"
      : `https://www.gutenberg.org/cache/epub/${source.ebookId}/pg${source.ebookId}.txt`);
    assert.equal(source.rightsProofUrl, `https://www.gutenberg.org/ebooks/${source.ebookId}`);
  }
  const taraMea=registry.sources.find(source=>source.sourceId==="project-gutenberg-ro-tara-mea-65565");
  assert.ok(taraMea);
  assert.equal(taraMea.authorDeathYear,1938);
  assert.deepEqual(taraMea.additionalRightsHolders,[{name:"Nicolae Iorga",role:"translator",deathYear:1940}]);
  assert.equal(taraMea.additionalRightsEvidence.article,41);
  assert.equal(taraMea.additionalRightsEvidence.publicDomainFrom,"2011-01-01");
  const lucatelli=registry.sources.find(source=>source.sourceId==="project-gutenberg-it-cosi-parlarono-due-imbecilli-79683");
  assert.ok(lucatelli);
  assert.equal(lucatelli.title,"Così parlarono due imbecilli");
  assert.equal(lucatelli.author,"Luigi Lucatelli");
  assert.equal(lucatelli.authorDeathYear,1915);
  assert.equal(lucatelli.releaseDate,"2026-09-29");
  assert.equal(lucatelli.ebookId,79683);
  assert.equal(lucatelli.additionalRightsEvidence.article,41);
  assert.equal(lucatelli.additionalRightsEvidence.publicDomainFrom,"1986-01-01");
  assert.equal(lucatelli.translator,undefined);
  const expanded = registry.sources.filter(source =>
    source.sourceType === "project-gutenberg" && source.additionalRightsEvidence?.jurisdiction === "Brazil");
  assert.equal(expanded.length, 53);
  for (const source of expanded) {
    assert.equal(source.additionalRightsEvidence.jurisdiction, "Brazil");
    assert.equal(source.additionalRightsEvidence.law, "Lei 9.610/1998");
    assert.equal(source.additionalRightsEvidence.article, source.authorDeathYears?.length > 1 ? 42 : 41);
    assert.equal(source.additionalRightsEvidence.termYears, 70);
    assert.equal(source.additionalRightsEvidence.proofUrl, "https://www.planalto.gov.br/ccivil_03/leis/l9610.htm");
    const primaryDeathYear = source.authorDeathYears?.length > 0
      ? Math.max(...source.authorDeathYears.map(item => item.deathYear))
      : (source.creatorDeathYear ?? source.authorDeathYear);
    const latestRightsholderDeathYear = Math.max(primaryDeathYear,
      ...(source.additionalRightsHolders ?? []).map(item => item.deathYear));
    assert.equal(source.additionalRightsEvidence.publicDomainFrom, `${latestRightsholderDeathYear+71}-01-01`);
    assert.ok(Date.parse(source.additionalRightsEvidence.publicDomainFrom+"T00:00:00.000Z") < Date.UTC(2026,0,1));
    if (source.releaseDate !== undefined) assert.match(source.releaseDate, /^\d{4}-\d{2}-\d{2}$/u);
  }
});




test("the seven new Russian and Polish Project Gutenberg works are individually pinned with Brazil term evidence",async()=>{
 const registry=JSON.parse(await readFile(registryUrl,"utf8"));
 const rows=[
  ["project-gutenberg-ru-duhovnye-ody-14741","ru","Russian","Духовные оды","Gavriil Romanovich Derzhavin",1816,14741,"1887-01-01","2005-01-20","2020-12-19"],
  ["project-gutenberg-ru-krasavitse-tabak-5316","ru","Russian","Красавице, которая нюхала табак","Aleksandr Sergeevich Pushkin",1837,5316,"1908-01-01","2004-03-01","2020-12-28"],
  ["project-gutenberg-pl-jeden-miesiac-28014","pl","Polish","Jeden miesiąc życia: utwory prozą","Ludwik Bruner",1913,28014,"1984-01-01","2009-02-07","2021-01-04"],
  ["project-gutenberg-pl-moja-beatrice-27871","pl","Polish","Moja Beatrice","Zygmunt Krasiński",1859,27871,"1930-01-01","2009-01-22","2021-01-04"],
  ["project-gutenberg-pl-pobudka-27928","pl","Polish","Pobudka: zbiorek poezji","Adam Asnyk",1897,27928,"1968-01-01","2009-01-29","2021-01-25"],
  ["project-gutenberg-pl-threny-34708","pl","Polish","Threny","Jan Kochanowski",1584,34708,"1655-01-01","2008-11-09","2021-01-04"],
  ["project-gutenberg-pl-wieslaw-27835","pl","Polish","Wiesław","Kazimierz Brodziński",1835,27835,"1906-01-01","2009-01-19","2021-01-04"]
 ];
 const byId=new Map(registry.sources.map(source=>[source.sourceId,source]));
 for(const [id,language,languageName,title,author,deathYear,ebookId,pdFrom,release,lastUpdate] of rows){
  const source=byId.get(id);
  assert.ok(source,id);
  assert.equal(source.languageBase,language,id);
  assert.equal(source.locale,language,id);
  assert.equal(source.languageName,languageName,id);
  assert.equal(source.expectedLanguage,languageName,id);
  assert.equal(source.title,title,id);
  assert.equal(source.author,author,id);
  assert.equal(source.authorDeathYear,deathYear,id);
  assert.equal(source.ebookId,ebookId,id);
  assert.equal(source.sourceType,"project-gutenberg",id);
  assert.equal(source.workLicense,"Public domain in the USA",id);
  assert.equal(source.rightsJurisdiction,"United States",id);
  assert.equal(source.sourceUrl,`https://www.gutenberg.org/cache/epub/${ebookId}/pg${ebookId}.txt`,id);
  assert.equal(source.rightsProofUrl,`https://www.gutenberg.org/ebooks/${ebookId}`,id);
  assert.equal(source.releaseDate,release,id);
  assert.equal(source.lastUpdateDate,lastUpdate,id);
  assert.deepEqual(source.additionalRightsEvidence,{
   jurisdiction:"Brazil",law:"Lei 9.610/1998",article:41,termYears:70,
   publicDomainFrom:pdFrom,proofUrl:"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"
  });
  assert.equal(source.additionalRightsEvidence.publicDomainFrom,`${deathYear+71}-01-01`,id);
 }
 assert.equal(auditRuntime30AuthorizedRegistry(registry).valid,true);
});

test("five new Dutch Project Gutenberg works have distinct authors and item-level Brazil public-domain evidence",async()=>{
 const registry=JSON.parse(await readFile(registryUrl,"utf8"));
 const rows=[  ["project-gutenberg-nl-mei-droom-26530","Mei-droom: Een feestelijk verbeeldingsspel in acht tooneelen","Carel Steven Adama van Scheltema",1924,26530,"2008-09-04","2021-01-04","1995-01-01"],
  ["project-gutenberg-nl-klimop-59353","Klimop: Drie verhalen voor jongens en meisjes","Suze (Suzanna Maria) Andriessen",1924,59353,"2019-04-25",undefined,"1995-01-01"],
  ["project-gutenberg-nl-onder-de-mooren-36973","Onder de Mooren: Avontuurlijke reizen door alle werelddeelen","J. Hendrik van Balen",1921,36973,"2011-08-04","2021-01-08","1992-01-01"],
  ["project-gutenberg-nl-hilda-van-suylenburg-65536","Hilda van Suylenburg","C. Goekoop-de Jong van Beek en Donk",1944,65536,"2021-06-05","2024-10-18","2015-01-01"],
  ["project-gutenberg-nl-majoor-frans-20794","Majoor Frans","A. L. G. Bosboom-Toussaint",1886,20794,"2007-03-10","2020-01-27","1957-01-01"]];
 const authors=new Set();const byId=new Map(registry.sources.map(source=>[source.sourceId,source]));
 for(const [id,title,author,death,ebook,release,last,pdFrom] of rows){
  const source=byId.get(id);assert.ok(source,id);authors.add(source.author);
  assert.equal(source.languageBase,"nl",id);assert.equal(source.locale,"nl",id);
  assert.equal(source.languageName,"Dutch",id);assert.equal(source.expectedLanguage,"Dutch",id);
  assert.equal(source.title,title,id);assert.equal(source.author,author,id);assert.equal(source.authorDeathYear,death,id);
  assert.equal(source.ebookId,ebook,id);assert.equal(source.sourceType,"project-gutenberg",id);
  assert.equal(source.workLicense,"Public domain in the USA",id);assert.equal(source.rightsJurisdiction,"United States",id);
  assert.equal(source.sourceUrl,"https://www.gutenberg.org/cache/epub/"+ebook+"/pg"+ebook+".txt",id);
  assert.equal(source.rightsProofUrl,"https://www.gutenberg.org/ebooks/"+ebook,id);
  assert.equal(source.releaseDate,release,id);assert.equal(source.lastUpdateDate,last,id);
  assert.equal(source.sourceScope,"Project Gutenberg plain-text transcription only; illustrations and page images excluded",id);
  assert.deepEqual(source.additionalRightsEvidence,{jurisdiction:"Brazil",law:"Lei 9.610/1998",article:41,termYears:70,publicDomainFrom:pdFrom,proofUrl:"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"});
  assert.equal(pdFrom,(death+71)+"-01-01",id);
 }
 assert.equal(rows.length,5);assert.equal(authors.size,5);
 assert.equal(auditRuntime30AuthorizedRegistry(registry).valid,true);
});

test("three modern Chinese Project Gutenberg works have exact individual U.S. and Brazil rights metadata", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  const byId = new Map(registry.sources.map(source => [source.sourceId, source]));
  const expected = [
    ["project-gutenberg-zh-zhao-hua-xi-shi-25271",25271,"朝花夕拾","Xun Lu",1936,"2007-01-01","2008-05-01","2021-01-03","Republican-era written Chinese; traditional characters"],
    ["project-gutenberg-zh-yu-li-hun-25521",25521,"玉梨魂","Zhenya Xu",1937,"2008-01-01","2008-05-19",undefined,"Early twentieth-century Chinese fiction; traditional characters"],
    ["project-gutenberg-zh-xia-pian-qi-wen-27768",27768,"瞎騙奇聞","Jianren Wu",1910,"1981-01-01","2009-01-11","2021-01-04","Late Qing Chinese fiction; traditional characters"]
  ];
  const authors = new Set();
  for (const [id,ebookId,title,author,deathYear,publicDomainFrom,releaseDate,lastUpdateDate,sourceVariety] of expected) {
    const source = byId.get(id);
    assert.ok(source,id);
    assert.equal(source.languageBase,"zh",id);
    assert.equal(source.locale,"zh-Hant",id);
    assert.equal(source.ebookId,ebookId,id);
    assert.equal(source.title,title,id);
    assert.equal(source.author,author,id);
    assert.equal(source.authorDeathYear,deathYear,id);
    assert.equal(source.expectedLanguage,"Chinese",id);
    assert.equal(source.workLicense,"Public domain in the USA",id);
    assert.equal(source.rightsJurisdiction,"United States",id);
    assert.equal(source.sourceUrl,`https://www.gutenberg.org/cache/epub/${ebookId}/pg${ebookId}.txt`,id);
    assert.equal(source.rightsProofUrl,`https://www.gutenberg.org/ebooks/${ebookId}`,id);
    assert.equal(source.releaseDate,releaseDate,id);
    assert.equal(source.lastUpdateDate,lastUpdateDate,id);
    assert.equal(source.additionalRightsEvidence.jurisdiction,"Brazil",id);
    assert.equal(source.additionalRightsEvidence.law,"Lei 9.610/1998",id);
    assert.equal(source.additionalRightsEvidence.article,41,id);
    assert.equal(source.additionalRightsEvidence.termYears,70,id);
    assert.equal(source.additionalRightsEvidence.publicDomainFrom,publicDomainFrom,id);
    assert.equal(source.additionalRightsEvidence.proofUrl,"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm",id);
    assert.equal(source.sourceVariety,sourceVariety,id);
    assert.ok(Date.parse(publicDomainFrom+"T00:00:00.000Z")<Date.UTC(2026,0,1),id);
    authors.add(author);
  }
  assert.equal(authors.size,3);
  assert.equal(auditRuntime30AuthorizedRegistry(registry).valid,true);
});

test("rejects any extra source ID even when its metadata otherwise resembles a pinned CC0 source", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  const copy = structuredClone(registry);
  const source = copy.sources.find(item => item.sourceType === "cc0-repository-file");
  copy.sources.push({...source, sourceId:"unauthorized-extra-source"});
  const report = auditRuntime30AuthorizedRegistry(copy);
  assert.equal(report.valid, false);
  assert.ok(report.errors.some(error => error.includes("347-item owner authorization snapshot")));
});

test("rejects sources without individual license evidence", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  const copy = structuredClone(registry);
  copy.sources[0].cc0Verified = false;
  const report = auditRuntime30AuthorizedRegistry(copy);
  assert.equal(report.valid, false);
  assert.ok(report.errors.some(error => error.includes("individual work/collection verification")));
});

test("rejects unsupported license classes and public corpus text fields", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  const copy = structuredClone(registry);
  copy.sources[0].workLicense = "CC-BY-4.0";
  copy.sources[0].rawText = "must never be committed";
  const report = auditRuntime30AuthorizedRegistry(copy);
  assert.equal(report.valid, false);
  assert.ok(report.errors.some(error => error.includes("individual work/collection verification")));
  assert.ok(report.errors.some(error => error.includes("raw corpus text")));
});

test("rejects duplicate IDs, malformed source hashes and incomplete language coverage", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  const copy = structuredClone(registry);
  copy.sources[1].sourceId = copy.sources[0].sourceId;
  copy.sources[0].blobSha = "not-a-git-blob";
  copy.sources = copy.sources.filter(source => source.languageBase !== "ta");
  const report = auditRuntime30AuthorizedRegistry(copy);
  assert.equal(report.valid, false);
  assert.ok(report.errors.some(error => error.includes("duplicates sourceId")));
  assert.ok(report.errors.some(error => error.includes("invalid Git blob SHA-1")));
  assert.ok(report.missingLanguages.includes("ta"));
});

test("rejects registry identity drift and modified source identities", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  const changedPolicy = structuredClone(registry);
  changedPolicy.policyId = "UNAPPROVED-POLICY";
  assert.equal(auditRuntime30AuthorizedRegistry(changedPolicy).valid, false);

  const changedSource = structuredClone(registry);
  changedSource.sources[0].sourceCommit = "main";
  const report = auditRuntime30AuthorizedRegistry(changedSource);
  assert.equal(report.valid, false);
  assert.ok(report.errors.some(error => error.includes("canonical source allowlist policy")));
});


test("Turkish story segments increase the independent work inventory without aliasing the retired anthology ID",async()=>{
 const registry=JSON.parse(await readFile(registryUrl,"utf8"));
 const tr=registry.sources.filter(source=>source.languageBase==="tr");
 assert.equal(tr.length,7);
 const stories=tr.filter(source=>source.sourceId.startsWith("mcm-tr-story-"));
 assert.equal(stories.length,5);
 assert.equal(new Set(stories.map(source=>source.segmentTitle)).size,5);
 assert.deepEqual(stories.map(source=>source.segmentTitle).sort(),["Başını Vermeyen Şehit","Diyet","Falaka","Kaşağı","Pembe İncili Kaftan"].sort());
 assert.equal(registry.sources.some(source=>source.sourceId==="mcm-tr-se-me-hik-yeler"),false);
 const report=auditRuntime30AuthorizedRegistry(registry);
 assert.equal(report.valid,true,report.errors.join("\\n"));
 assert.equal(report.perLanguage.tr,7);
});


test("nine additional Japanese Soranoha works are individually pinned as public domain, with CC-BY catalog metadata excluded from training", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  const expected = [
    "soranoha-ja-002522_000129",
    "soranoha-ja-050306_000158",
    "soranoha-ja-000775_000148",
    "soranoha-ja-001087_000050",
    "soranoha-ja-000132_000879",
    "soranoha-ja-057350_000305",
    "soranoha-ja-000668_000885",
    "soranoha-ja-055675_000064",
    "soranoha-ja-043243_000038"
  ];
  const rows = registry.sources.filter(source => expected.includes(source.sourceId));
  assert.equal(rows.length, expected.length);
  assert.deepEqual(rows.map(source => source.sourceId).sort(), [...expected].sort());
  assert.equal(new Set(rows.map(source => source.author)).size, 9);
  for (const source of rows) {
    assert.equal(source.languageBase, "ja");
    assert.equal(source.sourceType, "soranoha-public-domain-plaintext");
    assert.equal(source.workLicense, "Public domain in Japan");
    assert.equal(source.collectionLicense, "CC0-1.0");
    assert.equal(source.publicDomainVerified, true);
    assert.equal(source.rightsJurisdiction, "Japan");
    assert.equal(source.catalogLicense, "CC-BY-4.0");
    assert.match(source.metadataAttribution, /catalog metadata only; excluded from training/u);
    assert.equal(source.sourceRepo, "borh/soranoha-chain");
    assert.equal(source.sourceCommit, "db0366c8fe211a16fc15053b0a581d456fa1101e");
    assert.equal(source.releaseId, "c373bb085971c6a88d8aa1c164788c53ebf304ab501a6f5188c3077ac5482916");
    assert.match(source.blobSha256, /^[a-f0-9]{64}$/u);
    assert.ok(source.blobBytes >= 4000);
    assert.ok(source.firstPublicationYear <= 1930);
    assert.ok(source.authorDeathYear <= 1955);
    assert.match(source.licenseProofUrl, /docs\/rights\.md$/u);
    assert.match(source.sourceProofUrl, /releases\/c373bb085971c6a88d8aa1c164788c53ebf304ab501a6f5188c3077ac5482916\.json$/u);
  }
  const report = auditRuntime30AuthorizedRegistry(registry);
  assert.equal(report.valid, true, report.errors.join("\n"));
  assert.equal(report.perLanguage.ja, 27);
});

test("Urdu scan is pinned to Commons, Sir Syed and India's Section 22 term",async()=>{
 const registry=JSON.parse(await readFile(registryUrl,"utf8")),source=registry.sources.find(item=>item.sourceId==="commons-ur-asbab-e-baghawat-e-hind-1864");
 assert.ok(source);assert.equal(source.languageBase,"ur");assert.equal(source.workLicense,"Public domain in India");
 assert.equal(source.author,"Sir Syed Ahmad Khan");assert.equal(source.authorDeathYear,1898);assert.equal(source.publicationYear,1864);
 assert.equal(source.publicDomainFrom,"1959-01-01");assert.equal(source.expectedFileSha1,"7ddf4c20cef4620835023515d3014cb39c3a6fc3");
 assert.equal(source.expectedFileBytes,4653472);assert.deepEqual(source.pdfPageRange,{from:1,to:65});assert.equal(source.expectedPageCount,65);assert.equal(source.ocrLanguage,"urd");
});
