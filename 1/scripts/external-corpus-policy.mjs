import {RUNTIME30_THAI_OLDBOOKS_SOURCE,RUNTIME30_THAI_OLDBOOK_SOURCE_SCOPE,RUNTIME30_THAI_OLDBOOK_WORKS} from "./runtime30-thai-oldbooks-manifest.mjs";
/**
 * Owner authorization for RUNTIME-30 statistical and private neural training
 * from the exact 350-item, individually verified CC0/public-domain source allowlist.
 * Raw source text remains transient; generic and legacy corpus adapters remain blocked.
 */
export const EXTERNAL_CORPUS_POLICY_ID = "OWNER-CC0-PD-TRAINING-2026-12-11";
// Tatoeba's historical registry is a separate reference-only authorization snapshot.
// Never couple that frozen deny-policy ID to the newer literature-training permission.
export const TATOEBA_REFERENCE_ONLY_POLICY_ID = "OWNER-CC0-PD-TRAINING-2026-12-05";
export const LEGACY_REFERENCE_ONLY_POLICY_ID = "OWNER-COPYRIGHT-REFERENCE-ONLY-2026-12-03";

export const RUNTIME30_KCC_KOREAN_EXPIRED_WORK = Object.freeze({
  "sourceId": "kcc-ko-un-su-joeun-nal-1924",
  "sourceType": "korean-expired-work-plaintext",
  "languageBase": "ko",
  "languageName": "Korean",
  "iso6393": "kor",
  "locale": "ko",
  "title": "운수 좋은 날",
  "author": "현진건",
  "authorBirthYear": 1900,
  "authorBirthDate": "1900-08-09",
  "authorDeathYear": 1943,
  "authorDeathDate": "1943-04-25",
  "publicationYear": 1924,
  "firstPublicationDate": "1924-06",
  "kccWorkId": "9002094",
  "workLicense": "Public domain in South Korea and Brazil",
  "rightsJurisdiction": "South Korea and Brazil",
  "publicDomainVerified": true,
  "publicDomainFrom": "2014-01-01",
  "expectedTermExpiryDate": "2013-12-31",
  "publicDomainProofBasis": "South Korea Copyright Act Articles 39 and 44: economic rights subsist for the author's life and 70 years after death, with the term commencing on 1 January of the year following death. The Korea Copyright Commission author record 2118 records Hyun Jin-geon (현진건), born 1900-08-09 and died 1943-04-25. Brazil Law No. 9.610/1998 Article 41 separately measures 70 years from 1 January of the year following death; the term expires 2013-12-31. The later common territorial public-domain date is 2014-01-01. KCC expired-work record 9002094 identifies the exact June 1924 title and its text attachment.",
  "sourceUrl": "https://gongu.copyright.or.kr/gongu/wrt/cmmn/wrtFileDownload.do?wrtSn=9002094&fileSn=4&wrtFileTy=01",
  "rightsProofUrl": "https://gongu.copyright.or.kr/gongu/wrt/wrt/view.do?menuNo=200030&wrtSn=9002094",
  "authorProofUrl": "https://gongu.copyright.or.kr/gongu/authr/authr/viewWrtrPage.do?authrSn=2118&menuNo=200186",
  "secondaryAuthorProofUrl": "https://library.ltikorea.or.kr/writer/200096?currentLanguageCd=CO-LAN-ENG",
  "lawProofUrl": "https://www.copyright.or.kr/eng/laws-and-treaties/copyright-law/chapter02/section04.do",
  "brazilLawProofUrl": "https://www.planalto.gov.br/ccivil_03/leis/l9610.htm",
  "expectedFileName": "현진건-운수_좋은_날+B3356-개벽.txt",
  "expectedFileBytes": 25250,
  "expectedFileSha256": "b2263f2ada96cd4d45f557ac1c58190e692f39f996b9f7e14f77fbf6dff5fb45",
  "expectedCodePoints": 10834,
  "expectedHangulCodePoints": 7038,
  "expectedHanjaCodePoints": 14,
  "textEncoding": "utf-8",
  "maxBytes": 1000000,
  "sourceVariety": "Early twentieth-century Korean prose in the pre-standardized orthography of the June 1924 Kaebyeok publication; preserve the Hangul/Hanja mixture, original spacing and period-specific lexical forms without modernization.",
  "sourceScope": "Only Korean Copyright Commission work record 9002094 and its exact fileSn=4 plain-text attachment 현진건-운수_좋은_날+B3356-개벽.txt. Verify exact KCC work and author records, LTI author identity, Korean Copyright Act Articles 39 and 44, Brazilian Law 9.610/1998 Article 41, exact Content-Disposition filename, 25,250-byte size and SHA-256 b2263f2ada96cd4d45f557ac1c58190e692f39f996b9f7e14f77fbf6dff5fb45. UTF-8 payload is transient; never persist, print, upload or commit raw text. Script counts are pinned quality gates; orthography remains historical and subject to editorial review."
});

const DENIED_LICENSES = new Set([
  "CC-BY-2.0","CC-BY-2.0-FR","CC-BY-3.0","CC-BY-4.0",
  "CC-BY-SA","CC-BY-NC","CC-BY-ND","PROBLEM","unknown","unverified"
]);
const CC0_REPOSITORY = "tideswellgroup/multilingual-classics-markdown";
const CC0_COMMIT = "9b46e42725b2a7409d057eed93498682a3801099";
const DRACOR_REPOSITORY = "dracor-org/rodracor";
const DRACOR_COMMIT = "973767c79485fc66d27c13cb0b87b798c6481dfc";
const DRACOR_PATH = "tei/negruzzi-carlanii.xml";
const DRACOR_BLOB_SHA1 = "a7634f1fbc02787fbf8d8448f16e6ef83a867c0c";
const DRACOR_BLOB_BYTES = 57124;
const DRACOR_LICENSE_BLOB_SHA1 = "0e259d42c996742e9e3cba14c677129b2c1b6311";
const DRACOR_LICENSE_BLOB_BYTES = 7048;
const DRACOR_RAW_URL = "https://raw.githubusercontent.com/dracor-org/rodracor/973767c79485fc66d27c13cb0b87b798c6481dfc/tei/negruzzi-carlanii.xml";
const DRACOR_TEI_PROOF_URL = "https://github.com/dracor-org/rodracor/blob/973767c79485fc66d27c13cb0b87b798c6481dfc/tei/negruzzi-carlanii.xml";
const DRACOR_LICENSE_PROOF_URL = "https://github.com/dracor-org/rodracor/blob/973767c79485fc66d27c13cb0b87b798c6481dfc/LICENSE";
const DRACOR_RIGHTS_PROOF_URL = "https://www.wipo.int/wipolex/en/legislation/details/3578";
const DRACOR_AUTHOR_PROOF_URL = "https://www.clrm.unifi.it/index.php?func=viewpage&module=CMpro&newlang=ron&pageid=501";
const DRACOR_WORKS = new Map([
 ["dracor-ro-carlanii-1849",Object.freeze({
  title:"Cârlanii",author:"Constantin Negruzzi",languageBase:"ro",locale:"ro",iso6393:"ron",
  firstPublicationYear:1849,authorDeathDate:"1868-08-24",authorDeathYear:1868,publicDomainFrom:"1939-01-01"
 })]
]);

const SORANOHA_REPOSITORY = "borh/soranoha-chain";
const SORANOHA_COMMIT = "db0366c8fe211a16fc15053b0a581d456fa1101e";
const SORANOHA_RELEASE = "c373bb085971c6a88d8aa1c164788c53ebf304ab501a6f5188c3077ac5482916";
const SORANOHA_CATALOG_SHA256 = "2ee50a2c19cfa3edad5040654c16b48fa6610eabbc41064ae75f2d52d659cc89";
const SORANOHA_RIGHTS_URL = "https://github.com/borh/soranoha/blob/a14db35a69b81c3cefa088ecc4967be056f6dfd2/docs/rights.md";
const SORANOHA_WORKS = new Map([
  ["soranoha-ja-000773_000148",Object.freeze({slug:"000773_000148",title:"こころ",author:"夏目 漱石",authorDeathYear:1916,firstPublicationYear:1914,blobSha256:"4f2d714a3494c2d590c99f7befb627be56df124669ace015c39330d83993447e",blobBytes:484087})],
  ["soranoha-ja-000789_000148",Object.freeze({slug:"000789_000148",title:"吾輩は猫である",author:"夏目 漱石",authorDeathYear:1916,firstPublicationYear:1905,blobSha256:"9b857afbda3d88570ab598c104866e7732e27e03ef7a0d4337a736c10ac4bcb2",blobBytes:958154})],
  ["soranoha-ja-056041_000064",Object.freeze({slug:"056041_000064",title:"たけくらべ",author:"樋口 一葉",authorDeathYear:1896,firstPublicationYear:1895,blobSha256:"ba1be332fa5e660551e6f3e496e5f554c551fa3f0e9eb63ced29d0e35ba79d39",blobBytes:86053})],
  ["soranoha-ja-056042_000064",Object.freeze({slug:"056042_000064",title:"にごりえ",author:"樋口 一葉",authorDeathYear:1896,firstPublicationYear:1895,blobSha256:"452b88f5b43290f9514a7c7d8ee9bdb119abbb095da362bfe6b2e4dd76e359c1",blobBytes:60420})],
  ["soranoha-ja-000069_000879",Object.freeze({slug:"000069_000879",title:"河童",author:"芥川 竜之介",authorDeathYear:1927,firstPublicationYear:1927,blobSha256:"52a19a09a61c850112ffbcfdabfa584ea83141b6aa62d4530dba79a8be578681",blobBytes:112774})],
  ["soranoha-ja-000031_000879",Object.freeze({slug:"000031_000879",title:"偸盗",author:"芥川 竜之介",authorDeathYear:1927,firstPublicationYear:1917,blobSha256:"5202409b68719364fe02c4fb5dc4cc9e5fda44d81adef28c30052fb1be3fdcce",blobBytes:147324})],
  ["soranoha-ja-045224_000129",Object.freeze({slug:"045224_000129",title:"雁",author:"森 鴎外",authorDeathYear:1922,firstPublicationYear:1911,blobSha256:"5f641be8d6b5cd27cb42cd3e9c60c3e17247ec9f5f601cde362a8afc9483b0b1",blobBytes:221702})],
  ["soranoha-ja-043537_000305",Object.freeze({slug:"043537_000305",title:"病牀六尺",author:"正岡 子規",authorDeathYear:1902,firstPublicationYear:1902,blobSha256:"6147b5439d7da410d1e9c3acd89860a0c6007f6b81380e325262aa5f8937d916",blobBytes:263875})],
  ["soranoha-ja-004565_000050",Object.freeze({slug:"004565_000050",title:"日本橋",author:"泉 鏡花",authorDeathYear:1939,firstPublicationYear:1914,blobSha256:"404d1d5fd445203715af94ffa7cd65b9df3ea06859eff72934a9d96c933b6566",blobBytes:268133})],
  ["soranoha-ja-051307_000885",Object.freeze({slug:"051307_000885",title:"みだれ髪",author:"与謝野 晶子",authorDeathYear:1942,firstPublicationYear:1901,blobSha256:"71dbac9a9753212ae63858323d82eb1f06d0ba836e31067db5d9bab3022435c9",blobBytes:32514})],
  ["soranoha-ja-001502_000158",Object.freeze({slug:"001502_000158",title:"破戒",author:"島崎 藤村",authorDeathYear:1943,firstPublicationYear:1906,blobSha256:"8469c6d6b5587f7efd99d8f820b3981c040bda8081af5584632a73d172076748",blobBytes:609981})],
  ["soranoha-ja-001409_000038",Object.freeze({slug:"001409_000038",title:"忘れえぬ人々",author:"国木田 独歩",authorDeathYear:1908,firstPublicationYear:1898,blobSha256:"8e7228978db7aaa080c776608bb05ff5709375b9d88ba10947b788e6a29e10bf",blobBytes:28202})],
  ["soranoha-ja-002522_000129",Object.freeze({slug:"002522_000129",title:"青年",author:"森 鴎外",authorDeathYear:1922,firstPublicationYear:1910,blobSha256:"342e7a93f4d7b613069ca76360d89265425916567ee2b488e4edc336102be389",blobBytes:367461})],
  ["soranoha-ja-050306_000158",Object.freeze({slug:"050306_000158",title:"桜の実の熟する時",author:"島崎 藤村",authorDeathYear:1943,firstPublicationYear:1913,blobSha256:"5f7ffe4fd87ae5484de7aaca0796b70546ecf40c1738ccea16ad2bfb2791fb7a",blobBytes:334347})],
  ["soranoha-ja-000775_000148",Object.freeze({slug:"000775_000148",title:"行人",author:"夏目 漱石",authorDeathYear:1916,firstPublicationYear:1912,blobSha256:"d5ec9734e0bc924d8ceae48d49284680700e52f99a316ce4070326f28de46cf4",blobBytes:676714})],
  ["soranoha-ja-001087_000050",Object.freeze({slug:"001087_000050",title:"婦系図",author:"泉 鏡花",authorDeathYear:1939,firstPublicationYear:1907,blobSha256:"71ea769c21a7ae0e605bc2d93f9cbf732053179e8e62ece10cd0705513c9f9c2",blobBytes:521933})],
  ["soranoha-ja-000132_000879",Object.freeze({slug:"000132_000879",title:"路上",author:"芥川 竜之介",authorDeathYear:1927,firstPublicationYear:1919,blobSha256:"9af824af6ab2695328f4c91492fbdb8578b590f268d2ebefe65c787d500135e8",blobBytes:130893})],
  ["soranoha-ja-057350_000305",Object.freeze({slug:"057350_000305",title:"俳諧大要",author:"正岡 子規",authorDeathYear:1902,firstPublicationYear:1895,blobSha256:"356978748cd146cbb3ca20676614a6955aa0c3e3ba51be007e80ddba5952fde6",blobBytes:135776})],
  ["soranoha-ja-000668_000885",Object.freeze({slug:"000668_000885",title:"私の生ひ立ち",author:"与謝野 晶子",authorDeathYear:1942,firstPublicationYear:1915,blobSha256:"40a0e06f94995207f9eab1d7b0c2e2555df671f2d97931ccc8f736ba36ced733",blobBytes:101659})],
  ["soranoha-ja-055675_000064",Object.freeze({slug:"055675_000064",title:"われから",author:"樋口 一葉",authorDeathYear:1896,firstPublicationYear:1896,blobSha256:"1b5af9b5ac29dbefa5051bead4e57e32de2401dbdfe9ef219d8e5f84c36ae624",blobBytes:67142})],
  ["soranoha-ja-043243_000038",Object.freeze({slug:"043243_000038",title:"女難",author:"国木田 独歩",authorDeathYear:1908,firstPublicationYear:1903,blobSha256:"417dd20b166ec905089c9aac3148ef296c981b098ad30a763b069785def804bb",blobBytes:68215})]
]);

const MCM_TURKISH_STORY_SEGMENTS = new Map([
  ["mcm-tr-story-diyet-1918",Object.freeze({
    title:"Diyet",repositoryBookTitle:"Seçme Hikâyeler",author:"Ömer Seyfettin",languageBase:"tr",locale:"tr",
    path:"books/tr/Ömer Seyfettin/Seçme Hikâyeler.md",
    firstPublication:"Yeni Mecmua, volume 2, issue 27, 10 January 1918, pages 16–19",firstPublicationDate:"1918-01-10",
    publicationProofUrl:"https://www.tdk.gov.tr/wp-content/uploads/2018/08/11_%C3%82dem-CEYHAN-_-De%C4%9Ferler-E%C4%9Fitimi-Y%C3%B6n%C3%BCnden-%C3%96mer-Seyfeddin%E2%80%99in-Birka%C3%A7-Hik%C3%A2yesi-1.pdf#page=10",authorDeathYear:1920,expectedSegmentCodePoints:17609
  })],
  ["mcm-tr-story-falaka-1917",Object.freeze({
    title:"Falaka",repositoryBookTitle:"Seçme Hikâyeler",author:"Ömer Seyfettin",languageBase:"tr",locale:"tr",
    path:"books/tr/Ömer Seyfettin/Seçme Hikâyeler.md",
    firstPublication:"Yeni Mecmua, volume 1, issue 2, 19 July 1917, page 38",firstPublicationDate:"1917-07-19",
    publicationProofUrl:"https://openaccess.marmara.edu.tr/server/api/core/bitstreams/5df837f6-2f35-448f-a086-db415c31b2f5/content#page=27",authorDeathYear:1920,expectedSegmentCodePoints:11546
  })],
  ["mcm-tr-story-pembe-incili-kaftan-1917",Object.freeze({
    title:"Pembe İncili Kaftan",repositoryBookTitle:"Seçme Hikâyeler",
    author:"Ömer Seyfettin",languageBase:"tr",locale:"tr",
    path:"books/tr/Ömer Seyfettin/Seçme Hikâyeler.md",
    firstPublication:"Yeni Mecmua, volume 1, issue 17, 1 November 1917, pages 333–337",
    firstPublicationDate:"1917-11-01",
    publicationProofUrl:"https://search.trdizin.gov.tr/tr/yayin/detay/1113216/pembe-incili-kaftan-ekseninde-suleyman-sevket-tanlinin-yayinlarinda-tarihi-kisiliklere-mudahale",
    authorDeathYear:1920
  })],
  ["mcm-tr-story-basini-vermeyen-sehit-1917",Object.freeze({
    title:"Başını Vermeyen Şehit",repositoryBookTitle:"Seçme Hikâyeler",
    author:"Ömer Seyfettin",languageBase:"tr",locale:"tr",
    path:"books/tr/Ömer Seyfettin/Seçme Hikâyeler.md",
    firstPublication:"Yeni Mecmua, volume 1, issue 20, 22 November 1917, pages 395–398",
    firstPublicationDate:"1917-11-22",
    publicationProofUrl:"https://dergipark.org.tr/tr/download/issue-full-file/62728#page=106",
    authorDeathYear:1920
  })],
  ["mcm-tr-story-kasagi-1919",Object.freeze({
    title:"Kaşağı",repositoryBookTitle:"Seçme Hikâyeler",
    author:"Ömer Seyfettin",languageBase:"tr",locale:"tr",
    path:"books/tr/Ömer Seyfettin/Seçme Hikâyeler.md",
    firstPublication:"İfham (Haftalık Edebî İlave), 22 September 1919",
    firstPublicationDate:"1919-09-22",
    publicationProofUrl:"https://acikerisim.erdogan.edu.tr/server/api/core/bitstreams/9c3acdc2-2b2f-4bfe-afe3-529661d1dc3d/content#page=86",
    authorDeathYear:1920
  })]
]);


const RABI_CHAYA_REPOSITORY = "protibimbo/RabiChaya";
const RABI_CHAYA_COMMIT = "b38ce1a508bd1ba3cd5b52b9dd1d7a376248e8ad";
const RABI_CHAYA_PARQUET_PATH = "data/train-00000-of-00001.parquet";
const RABI_CHAYA_PARQUET_SHA256 = "edbc5c8742db043bc760d77952c31a938b72fd8b45aaa1aa5b3ccf453984855e";
const RABI_CHAYA_XET_HASH = "3114b1e3ca095e74930f4405a16c6a2285748651c521deb70d2d127721cc4d6f";
const RABI_CHAYA_README_URL = "https://huggingface.co/datasets/protibimbo/RabiChaya/raw/" + RABI_CHAYA_COMMIT + "/README.md";
const RABI_CHAYA_PARQUET_URL = "https://huggingface.co/datasets/protibimbo/RabiChaya/resolve/" + RABI_CHAYA_COMMIT + "/" + RABI_CHAYA_PARQUET_PATH;
const RABI_CHAYA_WORKS = new Map([
  ["rabi-chaya-bn-gora",Object.freeze({title:"Gora",firstPublicationYear:1910,workType:"novel"})],
  ["rabi-chaya-bn-noukadubi",Object.freeze({title:"Noukadubi",firstPublicationYear:1906,workType:"novel"})],
  ["rabi-chaya-bn-chokher-bali",Object.freeze({title:"Chokher Bali",firstPublicationYear:1903,workType:"novel"})],
  ["rabi-chaya-bn-ghare-baire",Object.freeze({title:"Ghare-Baire",firstPublicationYear:1916,workType:"novel"})],
  ["rabi-chaya-bn-bouthakuranir-haat",Object.freeze({title:"Bouthakuranir Haat",firstPublicationYear:1883,workType:"novel"})],
  ["rabi-chaya-bn-rajarshi",Object.freeze({title:"Rajarshi",firstPublicationYear:1887,workType:"novel"})],
  ["rabi-chaya-bn-prajapatir-nirbandha",Object.freeze({title:"Prajapatir Nirbandha",firstPublicationYear:1901,workType:"novel"})],
  ["rabi-chaya-bn-chaturanga",Object.freeze({title:"Chaturanga",firstPublicationYear:1916,workType:"novel"})],
  ["rabi-chaya-bn-samapti",Object.freeze({title:"Samapti",firstPublicationYear:1893,workType:"short-story"})],
  ["rabi-chaya-bn-madhyabartini",Object.freeze({title:"Madhyabartini",firstPublicationYear:1892,workType:"short-story"})],
  ["rabi-chaya-bn-jibito-o-mrito",Object.freeze({title:"Jibito O Mrito",firstPublicationYear:1892,workType:"short-story"})],
  ["rabi-chaya-bn-swarnamrigo",Object.freeze({title:"Swarnamrigo",firstPublicationYear:1892,workType:"short-story"})],
  ["rabi-chaya-bn-shasti",Object.freeze({title:"Shasti",firstPublicationYear:1893,workType:"short-story"})],
  ["rabi-chaya-bn-ghater-katha",Object.freeze({title:"Ghater Katha",firstPublicationYear:1884,workType:"short-story"})],
  ["rabi-chaya-bn-jaya-parajaya",Object.freeze({title:"Jaya-Parajaya",firstPublicationYear:1892,workType:"short-story"})],
  ["rabi-chaya-bn-sampatti-samarpan",Object.freeze({title:"Sampatti-Samarpan",firstPublicationYear:1891,workType:"short-story"})],
  ["rabi-chaya-bn-muktir-upay",Object.freeze({title:"Muktir Upay",firstPublicationYear:1891,workType:"short-story"})],
  ["rabi-chaya-bn-dalia",Object.freeze({title:"Dalia",firstPublicationYear:1891,workType:"short-story"})],
  ["rabi-chaya-bn-ekta-asharhe-galpo",Object.freeze({title:"Ekta Asharhe Galpo",firstPublicationYear:1892,workType:"short-story"})],
  ["rabi-chaya-bn-asambhab-katha",Object.freeze({title:"Asambhab Katha",firstPublicationYear:1892,workType:"short-story"})],
  ["rabi-chaya-bn-kankal",Object.freeze({title:"Kankal",firstPublicationYear:1891,workType:"short-story"})],
  ["rabi-chaya-bn-mahamaya",Object.freeze({title:"Mahamaya",firstPublicationYear:1892,workType:"short-story"})],
  ["rabi-chaya-bn-khokababur-pratyabartan",Object.freeze({title:"Khokababur Pratyabartan",firstPublicationYear:1891,workType:"short-story"})],
  ["rabi-chaya-bn-tyag",Object.freeze({title:"Tyag",firstPublicationYear:1892,workType:"short-story"})],
  ["rabi-chaya-bn-taraprasanner-kirti",Object.freeze({title:"Taraprasanner Kirti",firstPublicationYear:1891,workType:"short-story"})],
  ["rabi-chaya-bn-chhuti",Object.freeze({title:"Chhuti",firstPublicationYear:1892,workType:"short-story"})],
  ["rabi-chaya-bn-ekratri",Object.freeze({title:"Ekratri",firstPublicationYear:1892,workType:"short-story"})],
  ["rabi-chaya-bn-denapaona",Object.freeze({title:"Denapaona",firstPublicationYear:1891,workType:"short-story"})],
  ["rabi-chaya-bn-subha",Object.freeze({title:"Subha",firstPublicationYear:1892,workType:"short-story"})],
  ["rabi-chaya-bn-samasyapuran",Object.freeze({title:"Samasyapuran",firstPublicationYear:1893,workType:"short-story"})],
  ["rabi-chaya-bn-postmaster",Object.freeze({title:"Postmaster",firstPublicationYear:1891,workType:"short-story"})],
  ["rabi-chaya-bn-khata",Object.freeze({title:"Khata",firstPublicationYear:1893,workType:"short-story"})],
  ["rabi-chaya-bn-ramkanaiyer-nirbuddhita",Object.freeze({title:"Ramkanaiyer Nirbuddhita",firstPublicationYear:1891,workType:"short-story"})],
  ["rabi-chaya-bn-byabadhan",Object.freeze({title:"Byabadhan",firstPublicationYear:1891,workType:"short-story"})],
  ["rabi-chaya-bn-rajpather-katha",Object.freeze({title:"Rajpather Katha",firstPublicationYear:1884,workType:"short-story"})],
  ["rabi-chaya-bn-sampadak",Object.freeze({title:"Sampadak",firstPublicationYear:1892,workType:"short-story"})],
  ["rabi-chaya-bn-ritimato-novel",Object.freeze({title:"Ritimato Novel",firstPublicationYear:1892,workType:"short-story"})],
  ["rabi-chaya-bn-ginni",Object.freeze({title:"Ginni",firstPublicationYear:1891,workType:"short-story"})],
  ["rabi-chaya-bn-ekti-kshudra-puratan-galpo",Object.freeze({title:"Ekti Kshudra Puratan Galpo",firstPublicationYear:1893,workType:"short-story"})]
]);
function rabiChayaSourceId(workTitleEn) {
  return "rabi-chaya-bn-" + String(workTitleEn ?? "").toLowerCase().replace(/[^a-z0-9]+/gu,"-").replace(/^-+|-+$/gu,"");
}

const COMMON_VOICE_REPOSITORY = "common-voice/common-voice";
const COMMON_VOICE_COMMIT = "f7f266927a264bdaa0b4c9e495f8ab0bb4aba4b8";
const MACOCU_PARALLEL_SOURCES = new Map([
  ["macocu-tr-en-20",{
    languageBase:"tr",sourceCommit:"MaCoCu-tr-en-2.0",
    title:"Turkish-English parallel corpus MaCoCu-tr-en 2.0",
    sourceUrl:"https://www.clarin.si/repository/xmlui/bitstream/handle/11356/1816/MaCoCu-tr-en.sent.txt.gz?isAllowed=y&sequence=2",
    proofUrl:"https://www.clarin.si/repository/xmlui/handle/11356/1816",
    path:"MaCoCu-tr-en.sent.txt.gz",
    bifixerRankingPolicy:"positive-finite; higher-is-better; duplicate-resolution-only; not-a-normalized-probability",
    expectedMd5:"49c056b3f4ffe58ed73607ec2c625d18",
    expectedEntries:1646739,maxCompressedBytes:700*1024*1024,maxUncompressedBytes:6*1024*1024*1024
  }],
  ["macocu-el-en-10",{
    languageBase:"el",sourceCommit:"MaCoCu-el-en-1.0",
    title:"Greek-English parallel corpus MaCoCu-el-en 1.0",
    sourceUrl:"https://www.clarin.si/repository/xmlui/bitstream/handle/11356/1856/MaCoCu-el-en.sent.txt.gz?isAllowed=y&sequence=2",
    proofUrl:"https://www.clarin.si/repository/xmlui/handle/11356/1856",
    path:"MaCoCu-el-en.sent.txt.gz",
    bifixerRankingPolicy:"positive-finite; higher-is-better; duplicate-resolution-only; not-a-normalized-probability",
    expectedMd5:"2cd7050850215201ac98bb473cac05d3",
    expectedEntries:3583974,maxCompressedBytes:1400*1024*1024,maxUncompressedBytes:10*1024*1024*1024
  }],
  ["macocu-uk-en-10",{
    languageBase:"uk",sourceCommit:"MaCoCu-uk-en-1.0",
    title:"Ukrainian-English parallel corpus MaCoCu-uk-en 1.0",
    sourceUrl:"https://www.clarin.si/repository/xmlui/bitstream/handle/11356/1858/MaCoCu-uk-en.sent.txt.gz?isAllowed=y&sequence=2",
    proofUrl:"https://www.clarin.si/repository/xmlui/handle/11356/1858",
    path:"MaCoCu-uk-en.sent.txt.gz",
    bifixerRankingPolicy:"positive-finite; higher-is-better; duplicate-resolution-only; not-a-normalized-probability",
    expectedMd5:"2805b1b528caf35e360577319e4eb8b2",
    expectedEntries:6406287,maxCompressedBytes:2500*1024*1024,maxUncompressedBytes:18*1024*1024*1024
  }]
]);
const COMMON_VOICE_LOCALE_LANGUAGE = new Map([
  ["en","en"],["zh-CN","zh"],["es","es"],["fr","fr"],["de","de"],["ru","ru"],
  ["ja","ja"],["pt","pt"],["it","it"],["ar","ar"],["ko","ko"],["nl","nl"],
  ["hi","hi"],["bn","bn"],["ur","ur"],["tr","tr"],["pl","pl"],["sv-SE","sv"],
  ["fa","fa"],["id","id"],["vi","vi"],["el","el"],["he","he"],["uk","uk"],
  ["ro","ro"],["cs","cs"],["th","th"],["da","da"],["nb-NO","no"],["nn-NO","no"],
  ["ta","ta"]
]);
const GUTENBERG = new Map([
  ["project-gutenberg-fa-five-selected-short-stories-46740", {
    ebookId:46740,title:"Five Selected Short Stories",author:"D. H. Lawrence",
    expectedLanguage:"Farsi",authorDeathYear:1930,
    translator:"Siaavash M. Malekei",
    translatorGrantStatement:"Granted to the public domain by the translator, Siaavash M. Malekei.",
    releaseDate:"2014-08-31",lastUpdateDate:"2020-06-25",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"2001-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/46740/pg46740.txt"
  }],
  ["project-gutenberg-fr-voyage-centre-terre-4791", {
    ebookId:4791,title:"Voyage au Centre de la Terre",author:"Jules Verne",
    expectedLanguage:"French",authorDeathYear:1905,
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1976-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/ebooks/4791.txt.utf-8"
  }],
  ["project-gutenberg-es-don-quijote-2000", {
    ebookId:2000,title:"Don Quijote",author:"Miguel de Cervantes Saavedra",
    expectedLanguage:"Spanish",authorDeathYear:1616,
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1687-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
  }],
  ["project-gutenberg-es-la-regenta-17073", {
    ebookId:17073,title:"La Regenta",author:"Leopoldo Alas",
    expectedLanguage:"Spanish",authorDeathYear:1901,releaseDate:"2005-11-16",lastUpdateDate:"2020-12-12",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1972-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
  }],
  ["project-gutenberg-es-el-abuelo-66488", {
    ebookId:66488,title:"El abuelo (Novela en cinco jornadas)",author:"Benito Pérez Galdós",
    expectedLanguage:"Spanish",authorDeathYear:1920,releaseDate:"2021-10-07",lastUpdateDate:"2024-10-18",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1991-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
  }],
  ["project-gutenberg-es-niebla-49836", {
    ebookId:49836,title:"Niebla (Nivola)",author:"Miguel de Unamuno",
    expectedLanguage:"Spanish",authorDeathYear:1936,releaseDate:"2015-08-31",lastUpdateDate:"2024-10-24",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"2007-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
  }],
  ["project-gutenberg-es-azul-52894", {
    ebookId:52894,title:"Azul...",author:"Rubén Darío",
    expectedLanguage:"Spanish",authorDeathYear:1916,releaseDate:"2016-08-25",lastUpdateDate:"2024-10-23",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1987-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
  }],
  ["project-gutenberg-es-fortunata-jacinta-17013", {
    ebookId:17013,title:"Fortunata y Jacinta: dos historias de casadas",author:"Benito Pérez Galdós",
    expectedLanguage:"Spanish",authorDeathYear:1920,releaseDate:"2005-11-05",lastUpdateDate:"2020-12-12",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1991-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
  }],
  ["project-gutenberg-es-tradiciones-peruanas-21282", {
    ebookId:21282,title:"Tradiciones peruanas",author:"Ricardo Palma",
    expectedLanguage:"Spanish",authorDeathYear:1919,releaseDate:"2007-05-04",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1990-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
  }],
  ["project-gutenberg-pt-papeis-avulsos-57001", {
    ebookId:57001,title:"Papeis Avulsos",author:"Machado de Assis",
    expectedLanguage:"Portuguese",authorDeathYear:1908,
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1979-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
  }],
  ["project-gutenberg-it-divina-commedia-1012", {
    ebookId:1012,title:"La Divina Commedia di Dante",author:"Dante Alighieri",
    expectedLanguage:"Italian",authorDeathYear:1321,
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1392-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
  }],
  ["project-gutenberg-it-cosi-parlarono-due-imbecilli-79683", {
    ebookId:79683,title:"Così parlarono due imbecilli",author:"Luigi Lucatelli",
    expectedLanguage:"Italian",authorDeathYear:1915,releaseDate:"2026-09-29",
    sourceScope:"Project Gutenberg plain-text transcription of the single-author Italian work originally published by Baldini Castoldi & C. in Milan in 1910; the Gutenberg metadata and text header identify Luigi Lucatelli as author and do not declare a translator or additional author.",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1986-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/79683/pg79683.txt"
  }],

  ["project-gutenberg-nl-specialiteiten-10664", {
    ebookId:10664,title:"Specialiteiten",author:"Multatuli",
    expectedLanguage:"Dutch",authorDeathYear:1887,
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1958-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
  }],
  ["project-gutenberg-nl-mei-droom-26530", {
    ebookId:26530,title:"Mei-droom: Een feestelijk verbeeldingsspel in acht tooneelen",author:"Carel Steven Adama van Scheltema",
    expectedLanguage:"Dutch",authorDeathYear:1924,
    sourceScope:"Project Gutenberg plain-text transcription only; illustrations and page images excluded",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1995-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
  }],
  ["project-gutenberg-nl-klimop-59353", {
    ebookId:59353,title:"Klimop: Drie verhalen voor jongens en meisjes",author:"Suze (Suzanna Maria) Andriessen",
    expectedLanguage:"Dutch",authorDeathYear:1924,
    sourceScope:"Project Gutenberg plain-text transcription only; illustrations and page images excluded",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1995-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
  }],
  ["project-gutenberg-nl-onder-de-mooren-36973", {
    ebookId:36973,title:"Onder de Mooren: Avontuurlijke reizen door alle werelddeelen",author:"J. Hendrik van Balen",
    expectedLanguage:"Dutch",authorDeathYear:1921,
    sourceScope:"Project Gutenberg plain-text transcription only; illustrations and page images excluded",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1992-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
  }],
  ["project-gutenberg-nl-hilda-van-suylenburg-65536", {
    ebookId:65536,title:"Hilda van Suylenburg",author:"C. Goekoop-de Jong van Beek en Donk",
    expectedLanguage:"Dutch",authorDeathYear:1944,
    sourceScope:"Project Gutenberg plain-text transcription only; illustrations and page images excluded",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"2015-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
  }],
  ["project-gutenberg-nl-majoor-frans-20794", {
    ebookId:20794,title:"Majoor Frans",author:"A. L. G. Bosboom-Toussaint",
    expectedLanguage:"Dutch",authorDeathYear:1886,
    sourceScope:"Project Gutenberg plain-text transcription only; illustrations and page images excluded",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1957-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
  }],
  ["project-gutenberg-ro-nuvele-64597", {
    ebookId:64597,title:"Nuvele",author:"Ion Luca Caragiale",
    expectedLanguage:"Romanian",authorDeathYear:1912,
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1983-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
  }],
  ["project-gutenberg-ro-povesti-62916", {
    ebookId:62916,title:"Povești",author:"Ioan Slavici",
    expectedLanguage:"Romanian",authorDeathYear:1925,
    releaseDate:"2020-08-12",
    lastUpdateDate:"2024-10-18",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1996-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/62916/pg62916.txt"
  }],
  ["project-gutenberg-ro-tara-mea-65565", {
    ebookId:65565,title:"Țara mea",author:"King of Romania consort of Ferdinand I Queen Marie",
    expectedLanguage:"Romanian",authorDeathYear:1938,translator:"Nicolae Iorga",
    additionalRightsHolders:[{name:"Nicolae Iorga",role:"translator",deathYear:1940}],
    releaseDate:"2021-06-08",lastUpdateDate:"2024-10-18",
    sourceScope:"Project Gutenberg plain-text transcription of the Romanian third edition (Sibiu/Bucharest, 1919); only the text is used; original author and the separately protected translator are both outside Brazil's Article 41 term",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"2011-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/65565/pg65565.txt"
  }],

  ["project-gutenberg-da-hans-raaskov-41956", {
    ebookId:41956,title:"Hans Råskov",author:"Knud Hjortø",
    expectedLanguage:"Danish",authorDeathYear:1931,
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"2002-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
  }],
  ["project-gutenberg-da-det-graa-hus-12987", {
    ebookId:12987,title:"Det graa Hus",author:"Herman Bang",
    expectedLanguage:"Danish",authorDeathYear:1912,
    releaseDate:"2004-07-22",
    lastUpdateDate:"2024-10-28",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1983-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/12987/pg12987.txt"
  }],
  ["project-gutenberg-da-stuk-12698", {
    ebookId:12698,title:"Stuk",author:"Herman Bang",
    expectedLanguage:"Danish",authorDeathYear:1912,
    releaseDate:"2004-06-01",
    lastUpdateDate:"2024-10-28",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1983-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/12698/pg12698.txt"
  }],
  ["project-gutenberg-el-erga-poiimata-pez-34169", {
    ebookId:34169,title:"Έργα Ποιήματα - Πεζά Τόμος Πρώτος",author:"Kostas Krystalles",
    expectedLanguage:"Greek",authorDeathYear:1894,
    releaseDate:"2010-10-30",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1965-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/34169/pg34169.txt"
  }],
  ["project-gutenberg-el-ai-dyo-diathikai-32796", {
    ebookId:32796,title:"Αι δύο διαθήκαι",author:"Polyvios Demetrakopoulos",
    expectedLanguage:"Greek",authorDeathYear:1922,
    releaseDate:"2010-06-13",
    sourceVariety:"Modern Greek; monotonic transcription (the Project Gutenberg note says spelling otherwise unchanged)",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1993-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/32796/pg32796.txt"
  }],
  ["project-gutenberg-he-bet-nekhot-ha-alakhot-43740", {
    ebookId:43740,title:"בית נכות ההלכות",author:"Chaim M. Horowitz",
    expectedLanguage:"Hebrew",creatorMetadataField:"Compiler",creatorDeathYear:1905,
    releaseDate:"2013-09-16",lastUpdateDate:"2024-10-23",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1976-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/43740/pg43740.txt"
  }],
  ["project-gutenberg-he-hazofe-lebeit-israel-45252", {
    ebookId:45252,title:"הצופה לבית ישראל",author:"Isaac Erter",
    expectedLanguage:"Hebrew",authorDeathYear:1851,
    releaseDate:"2014-03-28",lastUpdateDate:"2024-10-24",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1922-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/45252/pg45252.txt"
  }],
  ["project-gutenberg-no-vildanden-13041", {
    ebookId:13041,title:"Vildanden",author:"Henrik Ibsen",
    expectedLanguage:"Norwegian",authorDeathYear:1906,
    releaseDate:"2004-07-28",lastUpdateDate:"2024-10-28",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1977-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/13041/pg13041.txt"
  }],
  ["project-gutenberg-no-styggen-34183", {
    ebookId:34183,title:"S/S \"Styggen\"",author:"Burchard Jessen",
    expectedLanguage:"Norwegian",authorDeathYear:1925,
    releaseDate:"2010-10-31",lastUpdateDate:"2021-01-07",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1996-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/34183/pg34183.txt"
  }],
  ["project-gutenberg-no-markens-grode-43724", {
    ebookId:43724,title:"Markens grøde, Første del",author:"Knut Hamsun",
    expectedLanguage:"Norwegian",authorDeathYear:1952,
    releaseDate:"2013-09-14",lastUpdateDate:"2024-10-23",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"2023-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/43724/pg43724.txt"
  }],
  ["project-gutenberg-no-sult-30027", {
    ebookId:30027,title:"Sult",author:"Knut Hamsun",
    expectedLanguage:"Norwegian",authorDeathYear:1952,
    releaseDate:"2009-09-19",
    lastUpdateDate:"2024-10-24",
    sourceVariety:"Historical Bokmål; the transcriber note states pre-reform spelling and conversion of Aa/aa to Å/å",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"2023-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/30027/pg30027.txt"
  }],
  ["project-gutenberg-da-pelle-eroboreren-76563", {
    ebookId:76563,title:"Pelle Erobreren 1: Barndom",author:"Martin Andersen Nexø",
    expectedLanguage:"Danish",authorDeathYear:1954,releaseDate:"2025-07-25",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"2025-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/76563/pg76563.txt"
  }],
  ["project-gutenberg-da-samlede-vaerker-24486", {
    ebookId:24486,title:"Samlede Værker, Første Bind",author:"Jeppe Aakjær",
    expectedLanguage:"Danish",authorDeathYear:1930,releaseDate:"2008-02-02",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"2001-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/24486/pg24486.txt"
  }],
  ["project-gutenberg-el-poios-fo-34133", {
    ebookId:34133,title:"Ποίος ήτον ο φονεύς του αδελφού μου",author:"G. M. Vizyenos",
    expectedLanguage:"Greek",authorDeathYear:1896,releaseDate:"2010-10-25",lastUpdateDate:"2021-01-07",
    sourceVariety:"Modern Greek; Project Gutenberg identifies the subject as modern Greek fiction and notes polytonic-to-monotonic normalization.",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1967-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/34133/pg34133.txt"
  }],
  ["project-gutenberg-ro-poezii-35323", {
    ebookId:35323,title:"Poezii",author:"Mihai Eminescu",
    expectedLanguage:"Romanian",authorDeathYear:1889,releaseDate:"2011-02-18",lastUpdateDate:"2011-03-01",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1960-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/35323/pg35323.txt"
  }],

  ["project-gutenberg-sv-mor-i-sutre-17015", {
    ebookId:17015,title:"Mor i Sutre",author:"Hjalmar Bergman",
    expectedLanguage:"Swedish",authorDeathYear:1931,releaseDate:"2005-11-06",lastUpdateDate:"2020-12-12",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"2002-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/17015/pg17015.txt"
  }],
  ["project-gutenberg-sv-elsa-52966", {
    ebookId:52966,title:"Elsa",author:"Gustaf Björlin",
    expectedLanguage:"Swedish",authorDeathYear:1922,releaseDate:"2016-09-02",lastUpdateDate:"2024-10-23",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1993-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/52966/pg52966.txt"
  }],
  ["project-gutenberg-sv-nyarsafton-50112", {
    ebookId:50112,title:"Nyårsafton",author:"Charlotta Falkman",
    expectedLanguage:"Swedish",authorDeathYear:1882,releaseDate:"2015-10-01",lastUpdateDate:"2024-10-22",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1953-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/50112/pg50112.txt"
  }],
  ["project-gutenberg-sv-forvillelser-21862", {
    ebookId:21862,title:"Förvillelser",author:"Hjalmar Söderberg",
    expectedLanguage:"Swedish",authorDeathYear:1941,releaseDate:"2007-06-19",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"2012-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/21862/pg21862.txt"
  }],

["project-gutenberg-cs-citanka-skoly-59765", {
    ebookId:59765,title:"Cítanka pro skoly obecné. Díl I",author:"Jan Stastný, Jan Lepar, Josef Sokol",
    expectedLanguage:"Czech",authorshipType:"coauthored-indivisible",authorDeathYear:1913,
    authorDeathYears:[{author:"Jan Stastný",deathYear:1913},{author:"Jan Lepar",deathYear:1902},{author:"Josef Sokol",deathYear:1912}],
    releaseDate:"2019-06-16",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":42,"termYears":70,"publicDomainFrom":"1984-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/59765/pg59765.txt"
  }],
  ["project-gutenberg-cs-cviceni-malickych-16843", {
    ebookId:16843,title:"Cvičení maličkých ve svatém náboženství křesťansko-katolickém",author:"Peregrin Obdržálek",
    expectedLanguage:"Czech",authorDeathYear:1891,
    releaseDate:"2005-10-09",lastUpdateDate:"2020-12-12",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1962-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/16843/pg16843.txt"
  }],
  ["project-gutenberg-cs-sto-jisker-ethickych-68828", {
    ebookId:68828,title:"Sto jisker ethických",author:"Alexandr Batěk",
    expectedLanguage:"Czech",authorDeathYear:1944,
    releaseDate:"2022-08-24",lastUpdateDate:"2024-10-19",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"2015-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/68828/pg68828.txt"
  }],

  ["project-gutenberg-zh-zhao-hua-xi-shi-25271", {
    ebookId:25271,title:"朝花夕拾",author:"Xun Lu",
    expectedLanguage:"Chinese",authorDeathYear:1936,
    releaseDate:"2008-05-01",lastUpdateDate:"2021-01-03",
    sourceVariety:"Republican-era written Chinese; traditional characters",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"2007-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/25271/pg25271.txt"
  }],
  ["project-gutenberg-zh-yu-li-hun-25521", {
    ebookId:25521,title:"玉梨魂",author:"Zhenya Xu",
    expectedLanguage:"Chinese",authorDeathYear:1937,
    releaseDate:"2008-05-19",
    sourceVariety:"Early twentieth-century Chinese fiction; traditional characters",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"2008-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/25521/pg25521.txt"
  }],
  ["project-gutenberg-zh-xia-pian-qi-wen-27768", {
    ebookId:27768,title:"瞎騙奇聞",author:"Jianren Wu",
    expectedLanguage:"Chinese",authorDeathYear:1910,
    releaseDate:"2009-01-11",lastUpdateDate:"2021-01-04",
    sourceVariety:"Late Qing Chinese fiction; traditional characters",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1981-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/27768/pg27768.txt"
  }],
  ["project-gutenberg-ru-duhovnye-ody-14741", {
    ebookId:14741,title:"Духовные оды",author:"Gavriil Romanovich Derzhavin",
    expectedLanguage:"Russian",authorDeathYear:1816,
    releaseDate:"2005-01-20",lastUpdateDate:"2020-12-19",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1887-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/14741/pg14741.txt"
  }],
  ["project-gutenberg-ru-krasavitse-tabak-5316", {
    ebookId:5316,title:"Красавице, которая нюхала табак",author:"Aleksandr Sergeevich Pushkin",
    expectedLanguage:"Russian",authorDeathYear:1837,
    releaseDate:"2004-03-01",lastUpdateDate:"2020-12-28",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1908-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/5316/pg5316.txt"
  }],
  ["project-gutenberg-pl-jeden-miesiac-28014", {
    ebookId:28014,title:"Jeden miesiąc życia: utwory prozą",author:"Ludwik Bruner",
    expectedLanguage:"Polish",authorDeathYear:1913,
    releaseDate:"2009-02-07",lastUpdateDate:"2021-01-04",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1984-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/28014/pg28014.txt"
  }],
  ["project-gutenberg-pl-moja-beatrice-27871", {
    ebookId:27871,title:"Moja Beatrice",author:"Zygmunt Krasiński",
    expectedLanguage:"Polish",authorDeathYear:1859,
    releaseDate:"2009-01-22",lastUpdateDate:"2021-01-04",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1930-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/27871/pg27871.txt"
  }],
  ["project-gutenberg-pl-pobudka-27928", {
    ebookId:27928,title:"Pobudka: zbiorek poezji",author:"Adam Asnyk",
    expectedLanguage:"Polish",authorDeathYear:1897,
    releaseDate:"2009-01-29",lastUpdateDate:"2021-01-25",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1968-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/27928/pg27928.txt"
  }],
  ["project-gutenberg-pl-threny-27208", {
    ebookId:27208,title:"Threny",author:"Jan Kochanowski",
    expectedLanguage:"Polish",authorDeathYear:1584,
    releaseDate:"2008-11-09",lastUpdateDate:"2021-01-04",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1655-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/27208/pg27208.txt"
  }],
  ["project-gutenberg-pl-wieslaw-27835", {
    ebookId:27835,title:"Wiesław",author:"Kazimierz Brodziński",
    expectedLanguage:"Polish",authorDeathYear:1835,
    releaseDate:"2009-01-19",lastUpdateDate:"2021-01-04",
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1906-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
    sourceUrl:"https://www.gutenberg.org/cache/epub/27835/pg27835.txt"
  }],
]);
const HINDI_SCANS = new Map([
 ["commons-hi-hindi-sahitya-ka-itihas-1929",Object.freeze({
  title:"हिंदी साहित्य का इतिहास",author:"Acharya Ramchandra Shukla",authorNative:"रामचंद्र शुक्ल",
  authorBirthYear:1884,authorDeathYear:1941,publicationYear:1929,publicDomainFrom:"2002-01-01",
  workLicense:"Public domain in India",rightsJurisdiction:"India",
  sourceUrl:"https://upload.wikimedia.org/wikipedia/commons/1/11/Hindi_Sahitya_ka_Itihas_by_Acharya_Ramchandra_Shukla.pdf",rightsProofUrl:"https://commons.wikimedia.org/wiki/File:Hindi_Sahitya_ka_Itihas_by_Acharya_Ramchandra_Shukla.pdf",authorProofUrl:"https://hi.wikisource.org/wiki/लेखक:रामचंद्र_शुक्ल",lawProofUrl:"https://ipindia.gov.in/acts/copyright-act-1957/section-22",
  pdfPageRange:Object.freeze({from:1,to:90}),expectedPageCount:808,ocrLanguage:"hin",ocrDpi:150,
  maxBytes:40*1024*1024,expectedFileSha1:"3bb26fb4780ab64086628310fb942f961b81f41a",
  expectedFileBytes:35678790,sourceScope:"PDF pages 1–90 of the 808-page Digital Library of India / Internet Archive scan; original edition 1929; OCR is unreviewed and limited to the pinned page range; no Wikisource text/transcription is acquired or trained.",
  publicDomainProofBasis:"India Copyright Act 1957 Section 22: work published during author lifetime; author died 1941; term is sixty years from the beginning of the following calendar year; public domain from 2002-01-01."
 })],
 ["commons-hi-godan-1936",Object.freeze({
  title:"गोदान",titleLatin:"Godan",author:"Premchand",authorNative:"प्रेमचन्द",
  authorBirthYear:1880,authorDeathYear:1936,publicationYear:1936,
  publicDomainFrom:"2007-01-01",publicDomainFromIndia:"1997-01-01",
  workLicense:"Public domain in India and Brazil",rightsJurisdiction:"India and Brazil",
  publicDomainProofBasis:"India Copyright Act 1957 Section 22: the work was published during Premchand's lifetime; he died on 8 October 1936, so the sixty-year Indian term ran from 1 January 1937 through 31 December 1996 and the work has been public domain in India since 1 January 1997. Brazil Law No. 9.610/1998 Article 41: economic rights last seventy years counted from 1 January of the year following the author's death; Premchand died in 1936, so the Brazilian term ran through 31 December 2006 and the work has been public domain in Brazil since 1 January 2007. The later common territorial date is 2007-01-01. Wikimedia Commons identifies this exact 1936, 361-page Hindi scan as a Premchand work, applies Creative Commons Public Domain Mark 1.0 and marks it public domain in its country of origin; the scan is the Digital Library of India / Internet Archive item in.ernet.dli.2015.464197. An independent library catalogue identifies the 1936 Allahabad Saraswati Press first edition. The author authority is Wikidata Q174152.",
  sourceUrl:"https://upload.wikimedia.org/wikipedia/commons/b/b7/%E0%A4%97%E0%A5%8B%E0%A4%A6%E0%A4%BE%E0%A4%A8.pdf",
  rightsProofUrl:"https://commons.wikimedia.org/wiki/File:%E0%A4%97%E0%A5%8B%E0%A4%A6%E0%A4%BE%E0%A4%A8.pdf",
  authorProofUrl:"https://www.wikidata.org/wiki/Q174152",
  lawProofUrl:"https://ipindia.gov.in/acts/copyright-act-1957/section-22",
  brazilLawProofUrl:"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm",
  additionalRightsEvidence:Object.freeze({jurisdiction:"Brazil",law:"Lei 9.610/1998",article:41,termYears:70,publicDomainFrom:"2007-01-01",proofUrl:"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"}),
  pdfPageRange:Object.freeze({from:1,to:361}),expectedPageCount:361,ocrLanguage:"hin",ocrDpi:150,
  maxBytes:36700160,expectedFileSha1:"f63fd462aff4438095aaa799be059ef9b1893fdd",
  expectedFileBytes:31881528,sourceVariety:"Historical Hindi prose in Premchand's 1936 first-edition Godan; preserve the source's pre-independence Hindi orthography, vocabulary and register rather than modernizing or translating it.",sourceScope:"Original 361-page Hindi-language 1936 scan of गोदान (Godan), Digital Library of India / Internet Archive item in.ernet.dli.2015.464197, transferred to Wikimedia Commons. Acquire only this exact PDF; verify SHA-1 f63fd462aff4438095aaa799be059ef9b1893fdd, 31,881,528 bytes and exactly 361 pages; OCR PDF pages 1–361 with Tesseract Hindi. OCR is unreviewed, transient and quality-gated; compute a separate OCR-text SHA-256 for the private ledger. Do not acquire Wikisource transcriptions, later editions, translations or hosted full text."
 })]
]);
const URDU_SCANS = new Map([
 ["commons-ur-asbab-e-baghawat-e-hind-1864",Object.freeze({
  title:"Asbab-e-Baghawat-e-Hind",author:"Sir Syed Ahmad Khan",authorBirthYear:1817,authorDeathYear:1898,
  publicationYear:1864,publicDomainFrom:"1959-01-01",workLicense:"Public domain in India",rightsJurisdiction:"India",
  sourceUrl:"https://upload.wikimedia.org/wikipedia/commons/6/6d/Asbab-e-Baghawat-e-Hind.pdf",rightsProofUrl:"https://commons.wikimedia.org/wiki/File:Asbab-e-Baghawat-e-Hind.pdf",authorProofUrl:"https://www.amu.ac.in/about-us/the-founder",
  lawProofUrl:"https://ipindia.gov.in/acts/copyright-act-1957/section-22",pdfPageRange:Object.freeze({from:1,to:65}),expectedPageCount:65,
  ocrLanguage:"urd",ocrDpi:150,maxBytes:6000000,expectedFileSha1:"7ddf4c20cef4620835023515d3014cb39c3a6fc3",expectedFileBytes:4653472,
  sourceScope:"Full 65-page Wikimedia Commons scan of Asbab-e-Baghawat-e-Hind (1864); only the pinned PDF is acquired; OCR pages 1–65 with Tesseract Urdu; OCR is unreviewed and transient; no Wikisource transcription or other hosted text is acquired or trained.",publicDomainProofBasis:"India Copyright Act 1957 Section 22: work published during the author's lifetime; Sir Syed Ahmad Khan died in 1898; term is sixty years from the beginning of the following calendar year; public domain in India from 1959-01-01. Wikimedia Commons identifies the 1864 work as public domain in its country of origin and applies Public Domain Mark 1.0."
 })],
 ["commons-ur-deewan-e-muneer-1847",Object.freeze({
  title:"Deewan-e-muneer",author:"Muneer Shikohabadi (Syed Ismail Hussain)",authorBirthYear:1814,authorDeathYear:1880,
  publicationYear:1847,publicDomainFrom:"1941-01-01",workLicense:"Public domain in India",rightsJurisdiction:"India",
  sourceUrl:"https://upload.wikimedia.org/wikipedia/commons/0/0e/Deewan-e-muneer_%28IA_in.ernet.dli.2015.398193%29.pdf",rightsProofUrl:"https://commons.wikimedia.org/wiki/File:Deewan-e-muneer_(IA_in.ernet.dli.2015.398193).pdf",
  authorProofUrl:"https://www.rekhta.org/contributors/muneer-shikohabadi/profile",lawProofUrl:"https://ipindia.gov.in/acts/copyright-act-1957/section-22",
  pdfPageRange:Object.freeze({from:1,to:332}),expectedPageCount:332,
  ocrLanguage:"urd",ocrDpi:150,maxBytes:41943040,
  expectedFileSha1:"616c4b92722a9e8a05c0aee4e2734432bedfbd86",expectedFileBytes:37595136,
  additionalRightsEvidence:Object.freeze({"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1951-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"}),
  sourceVariety:"Classical nineteenth-century Urdu ghazal and lyric poetry from the 1847 Deewan-e-Muneer edition; preserve historical Urdu orthography, Nastaliq-era spelling and lexical forms rather than normalizing the text to modern standard Urdu.",sourceScope:"Complete original 332-page Commons/Digital Library of India scan of Deewan-e-muneer, an Urdu poetry collection published in 1847 during Muneer Shikohabadi's lifetime. Acquire only this exact PDF; verify SHA-1 616c4b92722a9e8a05c0aee4e2734432bedfbd86, 37,595,136 bytes and exactly 332 pages; run fresh Tesseract Urdu OCR on PDF pages 1–332. OCR is unreviewed, transient and quality-gated; compute a separate OCR-text SHA-256 for the private ledger. Do not acquire Rekhta transcriptions, later editions, translations or hosted full text.",
  publicDomainProofBasis:"India Copyright Act 1957 Section 22: Deewan-e-muneer was published in 1847 during the lifetime of Muneer Shikohabadi / Syed Ismail Hussain (1814–1880); the sixty-year term counted from 1 January of the following year after his 1880 death expired on 31 December 1940, so the work has been public domain in India since 1941-01-01. Wikimedia Commons identifies the exact 1847 Urdu DLI scan as public domain in its country of origin, marks it with Public Domain Mark 1.0, and states that it is free of known restrictions. Brazilian Lei 9.610/1998 Article 41 separately gives a seventy-year term counted from 1 January following the author's death, making the work public domain in Brazil from 1951-01-01; the official Planalto statute is checked at acquisition."
 })],
 ["commons-ur-huqooq-e-niswan-1898",Object.freeze({
  title:"Huqooq - E - Niswan",author:"Syed Mumtaz Ali",authorBirthYear:1860,authorDeathYear:1935,
  publicationYear:1898,publicDomainFrom:"1996-01-01",workLicense:"Public domain in India",rightsJurisdiction:"India",
  sourceUrl:"https://upload.wikimedia.org/wikipedia/commons/f/f5/Huqooq_-_E_-_Niswan_%28IA_HuqooqENiswan%29.pdf",
  rightsProofUrl:"https://commons.wikimedia.org/wiki/File:Huqooq_-_E_-_Niswan_(IA_HuqooqENiswan).pdf",
  authorProofUrl:"https://www.rekhta.org/authors/maulwi-syed-mumtaz-ali/profile",
  lawProofUrl:"https://ipindia.gov.in/acts/copyright-act-1957/section-22",
  pdfPageRange:Object.freeze({from:1,to:191}),expectedPageCount:191,
  ocrLanguage:"urd",ocrDpi:150,maxBytes:16777216,
  expectedFileSha1:"463b81f3cec0ae6b284af7e94b25a08cc7cbb497",expectedFileBytes:15512527,
  additionalRightsEvidence:Object.freeze({jurisdiction:"Brazil",law:"Lei 9.610/1998",article:41,termYears:70,publicDomainFrom:"2006-01-01",proofUrl:"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"}),
  sourceVariety:"Historical Urdu social-reform and explanatory prose on women's rights, family law and education; preserve the 1898 Urdu vocabulary, register and Nastaliq-era orthography.",
  sourceScope:"Exact original 1898 Urdu edition of Huqooq - E - Niswan, attributed by Wikimedia Commons to Syed Mumtaz Ali. Acquire only the pinned Commons PDF; verify SHA-1 463b81f3cec0ae6b284af7e94b25a08cc7cbb497, exactly 15,512,527 bytes and exactly 191 PDF pages; run fresh Tesseract Urdu OCR on pages 1–191. OCR is unreviewed, transient and quality-gated; compute a separate OCR-text SHA-256 for the private ledger. Do not acquire hosted transcriptions, modern reprints, later editions or translations.",
  publicDomainProofBasis:"India Copyright Act 1957 Section 22: Huqooq-e-Niswan was published in 1898 during the lifetime of Sayyid Mumtaz Ali (1860–1935); the sixty-year term counted from 1 January of the calendar year following his 1935 death ran through 31 December 1995, so the work has been public domain in India since 1 January 1996. Wikimedia Commons identifies the exact Urdu scan as public domain in its country of origin, applies Public Domain Mark 1.0 and states that the file is free of known restrictions under copyright law. Brazil Law No. 9.610/1998 Article 41 separately gives a seventy-year term counted from 1 January following the author's death, so the work has been public domain in Brazil since 1 January 2006; verify the official Planalto statute at acquisition."
 })]


 ["commons-ur-bagh-e-shad-1892",Object.freeze({
  title:"Bagh-E-Shad",author:"Kishan Parashad Shad",authorBirthYear:1864,authorDeathYear:1940,
  publicationYear:1892,publicDomainFrom:"2001-01-01",workLicense:"Public domain in India",rightsJurisdiction:"India",
  sourceUrl:"https://upload.wikimedia.org/wikipedia/commons/1/18/Bagh-E-Shad_%28IA_BaghEShad%29.pdf",
  rightsProofUrl:"https://commons.wikimedia.org/wiki/File:Bagh-E-Shad_(IA_BaghEShad).pdf",
  authorProofUrl:"https://www.rekhta.org/poets/maharaja-sir-kishan-parashad-shad/profile",lawProofUrl:"https://ipindia.gov.in/acts/copyright-act-1957/section-22",
  pdfPageRange:Object.freeze({from:1,to:152}),expectedPageCount:152,ocrLanguage:"urd",ocrDpi:150,maxBytes:20971520,
  expectedFileSha1:"c2f13d138146d6cb79515069eafb017b3f729c05",expectedFileBytes:18778973,
  additionalRightsEvidence:Object.freeze({jurisdiction:"Brazil",law:"Lei 9.610/1998",article:41,termYears:70,publicDomainFrom:"2011-01-01",proofUrl:"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"}),
  sourceVariety:"Urdu poetry from the 1892 Bagh-E-Shad collection by Kishan Parashad Shad; preserve the edition's historical Urdu orthography, Persianate poetic vocabulary and metre-bearing lineation.",sourceScope:"Exact 152-page Commons/Internet Archive scan of Bagh-E-Shad, an Urdu literary collection published in 1892 by Krishan Prashad Shad (Kishan Parashad Shad). Acquire only this Commons PDF; verify SHA-1 c2f13d138146d6cb79515069eafb017b3f729c05, exactly 18,778,973 bytes and exactly 152 PDF pages; OCR pages 1–152 with Tesseract Urdu at 150 dpi. OCR is unreviewed, transient and quality-gated; compute a separate OCR-text SHA-256 in the private ledger. Do not acquire hosted transcriptions, later editions, translations or other files from the Internet Archive item.",publicDomainProofBasis:"The Commons record identifies the exact Urdu Bagh-E-Shad edition as published in 1892, names Krishan Prashad Shad, applies Creative Commons Public Domain Mark 1.0 and states that the file is free of known restrictions under copyright law. Rekhta's author profile identifies Maharaja Sir Kishan Parashad Shad (real name Kishan Parashad), born 28 January 1864 and died 9 May 1940. The work was published during the author's lifetime. India Copyright Act 1957 Section 22 gives sixty years from the beginning of the calendar year following death: the term ran through 31 December 2000 and the work has been public domain in India since 1 January 2001. Brazil Law 9.610/1998 Article 41 independently gives seventy years from 1 January following death: public domain in Brazil from 1 January 2011."
 })],
 ["commons-ur-tota-kahani-1801",Object.freeze({
  title:"Tota kahani",author:"Sayad Haider Bakhsh Haidri",authorBirthYear:null,authorDeathYear:1828,
  authorBirthYearUnavailableBasis:"Haidar Bakhsh Haidari's precise birth year is not established in the retrieved author authorities: Rekhta records a birth interval of 1768/69, not one calendar year, and the CiNii authority record DA15193655 records his identity and death year 1828 without a birth year. The registry therefore leaves authorBirthYear null rather than inventing a year. Commons' file authority and the CiNii authority record identify the work's author as deceased in 1828; Rekhta gives an earlier conflicting death year, 1823. The later documented year, 1828, is used conservatively for both territorial term calculations.",secondaryAuthorProofUrl:"https://ci.nii.ac.jp/author/DA15193655?l=en",
  publicationYear:1801,publicDomainFrom:"1889-01-01",workLicense:"Public domain in India",rightsJurisdiction:"India",
  sourceUrl:"https://upload.wikimedia.org/wikipedia/commons/8/89/Tota_Kahani_-_Haidar_Bakhsh_Haidari.pdf",
  rightsProofUrl:"https://commons.wikimedia.org/wiki/File:Tota_Kahani_-_Haidar_Bakhsh_Haidari.pdf",
  authorProofUrl:"https://www.rekhta.org/poets/sayad-haider-bakhsh-haidri/profile",lawProofUrl:"https://ipindia.gov.in/acts/copyright-act-1957/section-22",
  pdfPageRange:Object.freeze({from:1,to:84}),expectedPageCount:84,ocrLanguage:"urd",ocrDpi:150,maxBytes:9437184,
  expectedFileSha1:"7a3d736fc18b2c8a4a2dc2df1c93811d4155a6ad",expectedFileBytes:8131399,
  additionalRightsEvidence:Object.freeze({jurisdiction:"Brazil",law:"Lei 9.610/1998",article:41,termYears:70,publicDomainFrom:"1899-01-01",proofUrl:"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"}),
  sourceVariety:"Early nineteenth-century Urdu prose and storytelling from Haidar Bakhsh Haidari's 1801 Hindustani adaptation of the Tuti-nama tradition; preserve the original early Urdu register, orthography and narrative sequence without normalizing it to modern Urdu.",sourceScope:"Exact 84-page Commons scan of Tota kahani, the Urdu-language work published in 1801 and attributed to Haidar Bakhsh Haidari. Acquire only this pinned Commons PDF; verify SHA-1 7a3d736fc18b2c8a4a2dc2df1c93811d4155a6ad, exactly 8,131,399 bytes and exactly 84 PDF pages; OCR pages 1–84 with Tesseract Urdu at 150 dpi. OCR is unreviewed, transient and quality-gated; compute a separate OCR-text SHA-256 in the private ledger. Do not acquire Wikisource transcriptions, the later 1852/1862/1875 editions, translations or other hosted text.",publicDomainProofBasis:"Wikimedia Commons identifies the exact 1801 Urdu Tota kahani scan, attributes it to Haidar Bakhsh Haidari, records SHA-1 7a3d736fc18b2c8a4a2dc2df1c93811d4155a6ad, 8,131,399 bytes and 84 pages, applies Creative Commons Public Domain Mark 1.0, and states that the scan is free of known restrictions. The work was published in 1801 during Haidari's lifetime. Rekhta records the author's birth as 1768/69 and death as 1823, while the CiNii author authority DA15193655 records death as 1828; the later documented year 1828 is used conservatively. Under India Copyright Act 1957 Section 22 the term expired on 31 December 1888 and the work has been public domain in India since 1 January 1889. Brazil Law No. 9.610/1998 Article 41 independently places the work in the public domain from 1 January 1899."
 })]
]);
const ARABIC_SCANS = new Map([
 ["commons-ar-qatf-alzuhur-1885",Object.freeze({
  title:"قطف الزهور في تاريخ الدهور",
  titleLatin:"Qaṭf al-zuhūr fī tārīkh al-duhūr (1885)",
  author:"Yuḥannā Abkāriyūs",
  authorNative:"يوحنا بن يعقوب أَبْكَارُيُوس الأرمني",
  authorBirthYear:1832,
  authorDeathYear:1889,
  publicationYear:1885,
  publicationPlace:"Beirut, Ottoman Empire (present-day Lebanon)",
  publicDomainFrom:"1940-01-01",
  workLicense:"Public domain in Lebanon",
  rightsJurisdiction:"Lebanon",
  sourceUrl:"https://upload.wikimedia.org/wikipedia/commons/0/02/Qa%E1%B9%ADf_al-zuh%C5%ABr_f%C4%AB_t%C4%81r%C4%ABkh_al-duh%C5%ABr_%281885%29.pdf",
  rightsProofUrl:"https://commons.wikimedia.org/wiki/File:Qa%E1%B9%ADf_al-zuh%C5%ABr_f%C4%AB_t%C4%81r%C4%ABkh_al-duh%C5%ABr_%281885%29.pdf",
  authorProofUrl:"https://www.wikidata.org/wiki/Q117478870",
  lawProofUrl:"https://www.wipo.int/wipolex/en/legislation/details/2786",
  expectedFileSha1:null,
  expectedFileBytes:null,
  expectedPageCount:728,
  maxBytes:26214400,
  pdfPageRange:{"from":31,"to":191},
  ocrLanguage:"ara",
  ocrDpi:150,
  sourceVariety:"Late nineteenth-century Beirut Arabic historical prose; preserve original Arabic orthography and lexical forms from the 1885 edition; do not normalize or modernize the text into contemporary Modern Standard Arabic.",
  sourceScope:"Original 728-page Commons scan of the Arabic book قطف الزهور في تاريخ الدهور, published in Beirut in 1885. The Commons file description notes missing page images at PDF pages 20–30 and 192–194; OCR is therefore restricted to the complete contiguous range PDF pages 31–191. The PDF binary is hashed at acquisition and is not assigned an invented preverified SHA-1/byte-size pin. Only this original PDF is acquired; no Wikisource transcription or hosted page text is acquired or trained. Tesseract Arabic OCR is unreviewed, transient and quality-gated.",
  publicDomainProofBasis:"Lebanon Law No. 75 of 3 April 1999, Article 49: the economic rights term is the life of the author plus fifty years, computed from the end of the year in which death occurred. Yuḥannā Abkāriyūs died in 1889; the term ended on 31 December 1939 and the work has been in the public domain in Lebanon since 1940-01-01. The Wikimedia Commons record identifies the Arabic-language 1885 Beirut edition, the author and life dates, a 728-page PDF, public-domain status, the Public Domain Mark 1.0, and states the scan is free of known copyright restrictions. Wikidata corroborates the author's dates, Arabic language and this notable work.",
 })],
 ["commons-ar-bughyat-al-multamis-1884",Object.freeze({
  title:"Bughyat al-multamis",titleLatin:"Bughyat al-multamis",titleNative:"بغية الملتمس في تاريخ رجال أهل الأندلس",
  author:"Dabb, Amad ibn Yahy",authorProofIdentity:"Ibn ʿAmīrah, Aḥmad ibn Yaḥyá",authorNative:"ابن عميرة, احمد بن يحيى",
  authorBirthYear:null,authorDeathYear:1203,publicationYear:1884,publicationPlace:"Madrid, Spain (added-title-page colophon; CiNii catalogue field shows [Madrid?])",
  publisher:"Printed in Madrid by J. de Rojas per the colophon; Maktabat al-mathná, Baghdad, is recorded on the back cover as an ordering/distribution imprint",
  additionalAuthorProofs:Object.freeze([
   Object.freeze({author:"Codera Zaidin, Francisco",birthYear:1836,deathYear:1917,role:"editor",proofUrl:"https://www.wikidata.org/wiki/Q5865460"}),
   Object.freeze({author:"Ribera, Julián",birthYear:1858,deathYear:1934,role:"editor",proofUrl:"https://www.wikidata.org/wiki/Q3780375"})
  ]),
  creatorMetadataField:"Editor",creatorDeathYear:1934,
  publicDomainFrom:"2015-01-01",workLicense:"Public domain in Spain",rightsJurisdiction:"Spain",
  sourceUrl:"https://upload.wikimedia.org/wikipedia/commons/d/d0/Bughyat_al-multamis_%28IA_bughyatalmultami00dabbuoft%29.pdf",rightsProofUrl:"https://commons.wikimedia.org/wiki/File:Bughyat_al-multamis_(IA_bughyatalmultami00dabbuoft).pdf",
  authorProofUrl:"https://ci.nii.ac.jp/author/DA07307147",editionProofUrl:"https://ci.nii.ac.jp/ncid/BA27137076",
  lawProofUrl:"https://www.boe.es/buscar/doc.php?id=BOE-A-1879-40001&lang=es",spainTransitionalLawProofUrl:"https://boe.es/buscar/act.php?id=BOE-A-1996-8930",
  expectedFileSha1:null,expectedFileBytes:null,expectedPageCount:672,maxBytes:41943040,
  pdfPageRange:Object.freeze({from:1,to:672}),ocrLanguage:"ara",ocrDpi:150,
  additionalRightsEvidence:Object.freeze({"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"2005-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"}),
  sourceVariety:"Classical Andalusian Arabic biographical dictionary (ṭabaqāt/rijāl prose), based on the medieval work attributed to Aḥmad ibn Yaḥyá al-Ḍabbī (d. 1202/1203), in the 1884 Madrid critical edition by Francisco Codera and Julián Ribera. Preserve classical Arabic morphology, names, nisbas, historical orthography and biographical formulae; do not normalize to contemporary Modern Standard Arabic.",sourceScope:"Complete original 672-page Commons PDF scan of Bughyat al-multamis, an Arabic biographical dictionary attributed to al-Ḍabbī and edited by Francisco Codera and Julián Ribera. Commons records the language as Arabic, the edition as 1884, and lists the medieval author plus both editors; its PDF scan is 672 pages and 28.65 MB. The CiNii National Institute of Informatics catalogue identifies the Arabic text and editors and records an added-title-page colophon stating it was printed in Madrid in 1884; its normalized publication-year field shows 1885? and the Commons publisher field lists Maktabat al-mathná, Baghdad, which appears on the back cover as an ordering/distribution imprint. These metadata differences are retained. Acquire only this exact Commons PDF; enforce the 40 MiB ceiling, require pdfinfo to report exactly 672 pages, compute acquired-PDF SHA-256 and OCR-text SHA-256 in the private training ledger, and run fresh Tesseract Arabic OCR on pages 1–672. Commons does not publish a preverified binary SHA-1/byte-size pin, so do not invent one. OCR remains unreviewed, transient and quality-gated. Do not acquire Wikisource transcriptions, later editions, translations or hosted full text.",publicDomainProofBasis:"The original medieval work is attributed to al-Ḍabbī (d. 1202/1203). The 1884 Madrid printing is evidenced by the added title-page colophon recorded by the National Institute of Informatics (CiNii); its catalogue's normalized publication-year field shows 1885? and the Commons publisher metadata names the Baghdad Maktabat al-mathná distribution imprint, so both metadata discrepancies are retained. Spain Law of 10 January 1879, Article 6, granted authors life plus eighty years; Royal Legislative Decree 1/1996, Transitional Provision Fourth, retains that term for authors who died before 7 December 1987. The latest named editor, Julián Ribera (1858–1934), died before that cutoff; the eighty-year term expired no later than the end of 2014 and the edition is treated conservatively as public domain in Spain from 2015-01-01. Brazilian Law 9.610/1998 Article 41 separately gives the editor's authored contribution seventy years counted from 1 January following death; the latest editor died in 1934, so that contribution is public domain in Brazil from 2005-01-01. The editorial contribution is not conflated with the medieval author's life dates. Wikimedia Commons marks the exact 672-page Arabic scan Public Domain Mark 1.0 and free of known restrictions."
 })]
]);
const FARSI_SCANS = new Map([
 ["commons-fa-chahar-maqaleh-1927",Object.freeze({
  "languageBase": "fa",
  "languageName": "Persian",
  "iso6393": "fas",
  "sourceType": "commons-farsi-public-domain-scan",
  "locale": "fa",
  "title": "چهار مقاله",
  "titleLatin": "Chahār Maqāla (Four Discourses)",
  "author": "Nizami Aruzi Samarqandi",
  "authorNative": "نظامی عروضی سمرقندی",
  "editor": "Mohammad Qazvini",
  "editorAlternativeName": "Mohammad Ghazvini",
  "editorNative": "محمد قزوینی",
  "editorBirthYear": 1877,
  "editorBirthDate": "1877-03-30",
  "editorDeathYear": 1949,
  "editorDeathDate": "1949-05-27",
  "creatorMetadataField": "Editor",
  "creatorDeathYear": 1949,
  "publicationYear": 1927,
  "publicationPlace": "Berlin-Grunewald, Germany",
  "publisher": "Orientalischer Zeitschriftenverlag Iranschähr",
  "publicDomainFrom": "2020-01-01",
  "expectedTermExpiryDate": "2019-12-31",
  "workLicense": "Public domain in Germany and Brazil",
  "rightsJurisdiction": "Germany and Brazil",
  "publicDomainVerified": true,
  "publicDomainProofBasis": "The original Chahār Maqāla is a twelfth-century Persian literary work by Nizami Aruzi Samarqandi; the time-sensitive contribution in this 1927 critical edition is the editorial work of Mohammad Qazvini. The hash-pinned title page identifies Nizami Aruzi Samarqandi, editor Mohammad Qazvini and the 1927 Berlin-Grunewald Iranschähr imprint. Encyclopaedia Iranica records Qazvini's birth on 30 March 1877 and death on 27 May 1949. German Copyright Act §64 provides that copyright expires seventy years after the author's death; the term for Qazvini's editorial contribution ran through 31 December 2019, so it has been public domain in Germany since 1 January 2020. Brazil Law No. 9.610/1998 Article 41 independently grants seventy years counted from 1 January of the year following death; the same editorial contribution has been public domain in Brazil since 1 January 2020. Wikimedia Commons identifies the exact 139-page PDF, applies Public Domain Mark 1.0 and records its SHA-1 and file size. The title page of this exact hash-pinned file was visually checked for the author, editor and Berlin imprint.",
  "sourceUrl": "https://upload.wikimedia.org/wikipedia/commons/a/a2/ChaharMaqaleh.pdf",
  "rightsProofUrl": "https://commons.wikimedia.org/wiki/File:ChaharMaqaleh.pdf",
  "authorProofUrl": "https://www.iranicaonline.org/articles/cahar-maqala/",
  "editorProofUrl": "https://www.iranicaonline.org/articles/qazvini-mohammad/",
  "lawProofUrl": "https://www.gesetze-im-internet.de/urhg/__64.html",
  "brazilLawProofUrl": "https://www.planalto.gov.br/ccivil_03/leis/l9610.htm",
  "expectedFileSha1": "37943da7b3c3ef1b260dd6dd26af98d0bc8ccee3",
  "expectedFileBytes": 7072810,
  "expectedPageCount": 139,
  "maxBytes": 8388608,
  "pdfPageRange": {
    "from": 7,
    "to": 139
  },
  "ocrLanguage": "fas",
  "ocrDpi": 150,
  "sourceVariety": "Historical Persian prose from the 1927 Berlin critical edition of Chahār Maqāla; preserve classical Persian spelling, Arabic/Persian letter distinctions and historical orthography without modernizing the text.",
  "sourceScope": "Exact 139-page 1927 Berlin edition of چهار مقاله (Chahār Maqāla). The title page identifies Nizami Aruzi Samarqandi, editor Mohammad Qazvini and the Berlin-Grunewald Iranschähr imprint. OCR only PDF pages 7–139 inclusive (133 pages), beginning with the Persian editorial preface and continuing through the work; preliminary blank leaves and title matter are excluded from training. Acquire only the pinned Wikimedia Commons PDF; verify SHA-1 37943da7b3c3ef1b260dd6dd26af98d0bc8ccee3, exactly 7,072,810 bytes and exactly 139 PDF pages; run Tesseract Persian OCR at 150 dpi. OCR is machine-generated, unreviewed, transient and quality-gated. Never persist, print, upload or commit raw PDF/OCR text; do not acquire any Wikisource transcription or other hosted full text."
})]
]);
const UKRAINIAN_SCANS = new Map([
 ["commons-uk-zlodii-klenovi-lystky-1928",Object.freeze({"title":"Злодій. Кленові листки","author":"Vasyl Stefanyk","authorNative":"Василь Стефаник","authorBirthYear":1871,"authorDeathYear":1936,"authorBirthDate":"1871-05-14","authorDeathDate":"1936-12-07","publicationYear":1928,"publicationPlace":"Kharkiv, Ukrainian SSR","publisher":"Український Робітник","publicDomainFrom":"2007-01-01","workLicense":"Public domain in Ukraine and Brazil","rightsJurisdiction":"Ukraine and Brazil","publicDomainProofBasis":"Law of Ukraine No. 2811-IX Article 31(2) provides a seventy-year term counted from 1 January of the year following the author's death. Vasyl Stefanyk died on 7 December 1936, so the Ukrainian economic copyright term ran through 31 December 2006; the work has been public domain in Ukraine since 1 January 2007. Brazil Law No. 9.610/1998 Article 41 provides the same seventy-year term from 1 January following the author's death; by the same conservative calculation the work has been public domain in Brazil since 1 January 2007. Wikimedia Commons records this exact 1928, 30-page, Ukrainian-language Kharkiv edition, identifies Vasyl Stefanyk as author and tags the file Public Domain Mark 1.0; its author-term tag covers countries with life-plus-80-years or shorter terms. The edition index identifies Stefanyk as author, the title and year. OCR excludes front matter and the final page of advertisements for other authors to limit training to the two Stefanyk literary works.","sourceUrl":"https://upload.wikimedia.org/wikipedia/commons/c/ca/%D0%A1%D1%82%D0%B5%D1%84%D0%B0%D0%BD%D0%B8%D0%BA_%D0%92._%D0%97%D0%BB%D0%BE%D0%B4%D1%96%D0%B9._%D0%9A%D0%BB%D0%B5%D0%BD%D0%BE%D0%B2%D1%96_%D0%BB%D0%B8%D1%81%D1%82%D0%BA%D0%B8_%281928%29.pdf","rightsProofUrl":"https://commons.wikimedia.org/wiki/File%3A%D0%A1%D1%82%D0%B5%D1%84%D0%B0%D0%BD%D0%B8%D0%BA_%D0%92._%D0%97%D0%BB%D0%BE%D0%B4%D1%96%D0%B9._%D0%9A%D0%BB%D0%B5%D0%BD%D0%BE%D0%B2%D1%96_%D0%BB%D0%B8%D1%81%D1%82%D0%BA%D0%B8_%281928%29.pdf","authorProofUrl":"https://www.encyclopediaofukraine.com/display.asp?linkpath=pagesS%5CT%5CStefanykVasyl","editionProofUrl":"https://uk.wikisource.org/wiki/%D0%86%D0%BD%D0%B4%D0%B5%D0%BA%D1%81:%D0%A1%D1%82%D0%B5%D1%84%D0%B0%D0%BD%D0%B8%D0%BA_%D0%92._%D0%97%D0%BB%D0%BE%D0%B4%D1%96%D0%B9._%D0%9A%D0%BB%D0%B5%D0%BD%D0%BE%D0%B2%D1%96_%D0%BB%D0%B8%D1%81%D1%82%D0%BA%D0%B8_%281928%29.pdf","lawProofUrl":"https://data.rada.gov.ua/ogd/zak/perv/text/d521966.htm","brazilLawProofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm","expectedFileSha1":null,"expectedFileBytes":null,"expectedPageCount":30,"maxBytes":10485760,"pdfPageRange":{"from":4,"to":28},"ocrLanguage":"ukr","ocrDpi":150,"sourceVariety":"Historical Ukrainian literary prose from the 1928 Kharkiv edition; preserve early twentieth-century Ukrainian orthography, spelling and punctuation rather than normalizing historical forms into contemporary Ukrainian.","sourceScope":"Original 30-page Wikimedia Commons scan of Vasyl Stefanyk's 1928 Kharkiv edition Злодій. Кленові листки. OCR only PDF pages 4–28 inclusive (25 text-bearing literary pages containing the two Stefanyk works); exclude the front cover (page 1), title page (page 2), imprint/colophon (page 3), final blank/separator leaf (page 29) and publisher-advertisement catalogue (page 30), which advertises unrelated authors and books. Tesseract Ukrainian OCR remains machine-generated, unreviewed and transient. Acquire only the PDF, apply a 10 MiB transfer ceiling, verify its PDF signature and exact 30-page count, and compute SHA-256 for the source and OCR text at acquisition; no unverified pre-acquisition SHA-1 or byte-size pin is asserted. Do not ingest the Wikisource transcription or final advertisement page."})]
]);
const THAI_SCANS = new Map([
 ["commons-th-private-international-law-1936",Object.freeze({
  title:"กฎหมายระหว่างประเทศแผนกคดีบุคคล",
  titleEnglish:"Private International Law",
  author:"Luang Sitsayamkan (Sit Huntrakun)",
  authorNative:"สิทธิสยามการ (สิทธิ ฮุนตระกูล), หลวง",
  authorBirthYear:1901,
  authorDeathYear:1963,
  authorBirthDate:"1901-10-11",
  authorDeathDate:"1963-01-11",
  publicationYear:1936,
  publicationPlace:"Bangkok, Thailand",
  publisher:"Thammasat University",
  printer:"Akson Nit Printing House",
  publicDomainFrom:"2014-01-01",
  workLicense:"Public domain in Thailand",
  rightsJurisdiction:"Thailand",
  sourceUrl:"https://upload.wikimedia.org/wikipedia/commons/f/ff/%E0%B8%84%E0%B8%94%E0%B8%B5%E0%B8%9A%E0%B8%B8%E0%B8%84_-_%E0%B8%AA%E0%B8%B4%E0%B8%97%E0%B8%98%E0%B8%B4_%E0%B8%AE%E0%B8%B8%E0%B8%99%E0%B8%95%E0%B8%A3%E0%B8%B0%E0%B8%81%E0%B8%B9%E0%B8%A5_-_%E0%B9%92%E0%B9%94%E0%B7%97%E0%B9%99.pdf",
  rightsProofUrl:"https://commons.wikimedia.org/wiki/File%3A%E0%B8%84%E0%B8%94%E0%B8%B5%E0%B8%9A%E0%B8%B8%E0%B8%84_-_%E0%B8%AA%E0%B8%B4%E0%B8%97%E0%B8%98%E0%B8%B4_%E0%B8%AE%E0%B8%B8%E0%B8%99%E0%B8%95%E0%B8%A3%E0%B8%B0%E0%B8%81%E0%B8%B9%E0%B8%A5_-_%E0%B9%92%E0%B9%94%E0%B7%97%E0%B9%99.pdf",
  authorProofUrl:"https://www.wikidata.org/wiki/Q94120881",
  lawProofUrl:"https://www.ipthailand.go.th/wp-content/uploads/2025/05/COPYRIGHT-ACT-B.E.-2537-1994.pdf",
  expectedFileSha1:null,
  expectedFileBytes:null,
  expectedPageCount:193,
  maxBytes:12582912,
  pdfPageRange:{"from":1,"to":193},
  ocrLanguage:"tha",
  ocrDpi:150,
  sourceVariety:"Historical Thai legal and academic prose from a Bangkok edition printed in 1936; preserve original Thai legal terminology, spelling and typographic forms rather than normalizing the text into contemporary Thai.",
  sourceScope:"Original 193-page Commons PDF of กฎหมายระหว่างประเทศแผนกคดีบุคคล (Private International Law), published in Bangkok in 1936 by Thammasat University and printed by Akson Nit Printing House. The PDF is checked by header and exact 193-page count and receives a computed SHA-256 at acquisition; no unverified pre-acquisition SHA-1 or byte-size pin is asserted. OCR all 193 pages using Tesseract Thai; OCR remains machine-generated, unreviewed and transient. No Wikisource transcription or hosted page text is acquired or trained. The current consolidated Department of Intellectual Property English Copyright Act translation is unofficial and informational; the Thai Act published in the Government Gazette remains authoritative.",
  publicDomainProofBasis:"Thailand Copyright Act B.E. 2537 (1994), as currently consolidated by the Department of Intellectual Property with amendments through the Copyright Act (No.5) B.E. 2565 (2022), Sections 19 and 25: an authored literary work is protected for the life of its author and fifty years after the author's death; when the term expires during a year before the final calendar day, protection continues through the last day of that year. Luang Sitsayamkan (Sit Huntrakun) died on 11 January 1963. The fifty-year term reached its anniversary on 11 January 2013 and Section 25 extends protection through 31 December 2013; the work has been public domain in Thailand since 1 January 2014. Wikimedia Commons identifies this original Thai-language Bangkok edition, its author and life dates, 193-page PDF and 1936 publication date, and explicitly marks the work public domain in Thailand under Section 19. The current consolidated English translation is expressly informational and unofficial; the Thai text promulgated in the Government Gazette remains authoritative.",
 })]
]);
const TAMIL_SCANS = new Map([
 ["commons-ta-panchathanthiram-1898",Object.freeze({
  title:"பஞ்சதந்திரம்",
  author:"Thandavaraya Mudaliar",
  scanFormat:"pdf",
  authorNative:"தாண்டவராய முதலியார்",
  publicationYear:1898,
  firstPublicationYear:1858,
  catalogueDateCitation:1858,
  authorDeathYear:1850,
  publicDomainFrom:"1921-01-01",
  workLicense:"Public domain in India and Brazil",
  rightsJurisdiction:"India and Brazil",
  sourceUrl:"https://upload.wikimedia.org/wikipedia/commons/9/90/%E0%AE%AA%E0%AE%9E%E0%AF%8D%E0%AE%9A%E0%AE%A4%E0%AE%A8%E0%AF%8D%E0%AE%A4%E0%AE%BF%E0%AE%B0%E0%AE%AE%E0%AF%8D.pdf",
  rightsProofUrl:"https://commons.wikimedia.org/wiki/File%3A%E0%AE%AA%E0%AE%9E%E0%AF%8D%E0%AE%9A%E0%AE%A4%E0%AE%A8%E0%AF%8D%E0%AE%A4%E0%AE%BF%E0%AE%B0%E0%AE%AE%E0%AF%8D.pdf",
  authorProofUrl:"https://www.wikidata.org/wiki/Q31380063",
  lawProofUrl:"https://ipindia.gov.in/acts/copyright-act-1957/section-24",
  brazilLawProofUrl:"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm",
  pdfPageRange:{"from":4,"to":124},
  expectedPageCount:124,
  ocrLanguage:"tam",
  ocrDpi:150,
  maxBytes:8388608,
  expectedFileSha1:"25153a9baf850a54ccb343474bd8130c5ef69ff3",
  expectedFileBytes:6469148,
  sourceVariety:"Historical Tamil literary prose from a nineteenth-century print edition; preserve pre-standard spelling, graphemic and orthographic forms as historical Tamil rather than normalizing them into modern standardized Tamil.",
  sourceScope:"Original 124-page Commons/Digital Library of India scan of பஞ்சதந்திரம். The printed title page shows 1898 while catalogue metadata includes an earlier citation year 1858; the earlier year is used conservatively for India's posthumous-publication term. Acquire only the PDF, verify the exact SHA-1 and byte size, OCR PDF pages 4–124 with Tesseract Tamil, and keep machine OCR unreviewed/transient. No Wikisource transcription or third-party text is acquired or trained.",
  publicDomainProofBasis:"India Copyright Act 1957 Section 24: posthumous literary work term is sixty years from the beginning of the calendar year following first publication; the Commons/DLI record carries 1858 as the earliest catalogue citation while the scanned edition's title page bears 1898, so 1858 is used conservatively as the first-publication year; the Indian term expired on 31 December 1918 and the work has been public domain in India since 1919-01-01. Brazil Law No. 9.610/1998 Article 41 and its sole paragraph apply a seventy-year post-death term to posthumous works; Thandavaraya Mudaliar died in 1850, so the term expired on 31 December 1920 and the work has been public domain in Brazil since 1921-01-01. The later common territorial date is 1921-01-01. Wikimedia Commons identifies this 1898 scan as public domain and carries the Public Domain Mark 1.0; Digital Library of India metadata states Out_of_copyright.",
 })],
 ["commons-ta-thenmozhi-varalaru-1920",Object.freeze({
  title:"தென்மொழி வரலாறு",
  author:"A. Muthuthambi Pillai",
  authorNative:"ஆ. முத்துத்தம்பிப்பிள்ளை",
  authorBirthYear:1858,
  authorBirthDate:"1858-04-18",
  publicationYear:1920,
  authorDeathYear:1917,
  authorDeathDate:"1917-11-02",
  publicDomainFrom:"1988-01-01",
  workLicense:"Public domain in Sri Lanka and Brazil",
  rightsJurisdiction:"Sri Lanka and Brazil",
  scanFormat:"djvu",
  sourceUrl:"https://upload.wikimedia.org/wikipedia/commons/c/c0/%E0%AE%A4%E0%AF%86%E0%AE%A9%E0%AF%8D%E0%AE%AE%E0%AF%8A%E0%AE%B4%E0%AE%BF_%E0%AE%B5%E0%AE%B0%E0%AE%B2%E0%AE%BE%E0%AE%B1%E0%AF%81.djvu",
  rightsProofUrl:"https://commons.wikimedia.org/wiki/File%3A%E0%AE%A4%E0%AF%86%E0%AE%A9%E0%AF%8D%E0%AE%AE%E0%AF%8A%E0%AE%B4%E0%AE%BF_%E0%AE%B5%E0%AE%B0%E0%AE%B2%E0%AE%BE%E0%AE%B1%E0%AF%81.djvu",
  authorProofUrl:"https://tamil.wiki/wiki/A._Muthuthambi_Pillai",
  lawProofUrl:"https://www.wipo.int/wipolex/en/legislation/details/6705",
  brazilLawProofUrl:"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm",
  pdfPageRange:Object.freeze({from:1,to:202}),
  expectedPageCount:202,
  ocrLanguage:"tam",
  ocrDpi:150,
  maxBytes:52428800,
  expectedFileSha1:"305929ccc99e49586a9fe07900de3ed0682ffb1c",
  expectedFileBytes:43518910,
  scanFormat:"djvu",
  sourceVariety:"Historical Eelam Tamil linguistic and literary-historical prose (1920); preserve period Tamil orthography, terminology and lexical forms as a distinct historical variety rather than normalizing them into contemporary standard Tamil.",
  sourceScope:"Original 202-page DjVu scan of தென்மொழி வரலாறு, a Tamil-language history of the Tamil language published in 1920 by Navalar Press at Jaffna and attributed by Wikimedia Commons to A. Muthuthambi Pillai. Acquire only this exact DjVu file; verify its SHA-1, byte count and page count; convert it to PDF only inside a mode-0700 ephemeral directory using DjVuLibre; OCR PDF pages 1–202 with Tesseract Tamil. Machine OCR remains unreviewed and transient. Do not acquire Wikisource transcriptions, later editions or third-party text.",
  publicDomainProofBasis:"Sri Lanka Intellectual Property Act No. 36 of 2003 Section 13(1) protects literary works during the author's life and seventy years after death; Section 13(6) extends each term through the end of the calendar year. A. Muthuthambi Pillai died on 2 November 1917, so protection expired on 31 December 1987 and the work has been public domain in Sri Lanka since 1 January 1988. Brazil Law No. 9.610/1998 Article 41 and its sole paragraph apply the same seventy-year post-death term to posthumous works, so the work has been public domain in Brazil since 1 January 1988. Wikimedia Commons identifies the exact 1920 Tamil edition, author and 202-page DjVu scan, records SHA-1 305929ccc99e49586a9fe07900de3ed0682ffb1c and 43,518,910 bytes, and applies Public Domain Mark 1.0 to the scan; the Mark is not relied on as the underlying-text rights basis."
 })]
]);
const VIETNAMESE_SCANS = new Map([
 ["commons-vi-co-nhan-dam-luan-1929",Object.freeze({
  title:"Cổ nhân đàm luận",author:"Trần Trung Viên",publicationYear:1929,authorDeathYear:1946,
  publicDomainFrom:"1997-01-01",workLicense:"Public domain in Vietnam",rightsJurisdiction:"Vietnam",
  sourceUrl:"https://upload.wikimedia.org/wikipedia/commons/8/84/Conhandamluan.pdf",
  rightsProofUrl:"https://commons.wikimedia.org/wiki/File:Conhandamluan.pdf",
  authorProofUrl:"https://vi.wikisource.org/wiki/T%C3%A1c_gia:Tr%E1%BA%A7n_Trung_Vi%C3%AAn",
  lawProofUrl:"https://www.wipo.int/wipolex/en/legislation/details/12011",
  pdfPageRange:Object.freeze({from:6,to:69}),expectedPageCount:71,ocrLanguage:"vie",ocrDpi:150,
  maxBytes:4*1024*1024,expectedFileSha1:"b386e774482367f569540b43fc142a1f63d514a4",expectedFileBytes:2868273,
  sourceVariety:"Historical Vietnamese Quốc ngữ orthography (1929); pre-standard spelling and typography; preserve source forms and keep this evidence distinct from modern standardized Vietnamese.",
  sourceScope:"Original National Library of Vietnam scan of Cổ nhân đàm luận, published December 1929; OCR only PDF pages 6–69 (printed text body, excluding cover/title/contents and back matter); Tesseract Vietnamese OCR is unreviewed and transient; preserve historical orthography as a separate variety.",
  publicDomainProofBasis:"Vietnam Law No. 50/2005/QH11 Article 27(2)(b), as amended by Law No. 36/2009/QH12: ordinary literary works are protected for the author's life and fifty years after death; Trần Trung Viên died in 1946; the term expired on 31 December 1996; public domain in Vietnam from 1997-01-01. The Commons scan identifies the original December 1929 National Library of Vietnam edition and marks the work public domain in Vietnam."
 })]
]);
const INDONESIAN_SCANS = new Map([
  ["commons-id-si-djamin-dan-si-djohan-1918", {
    title:"Si Djamin dan si Djohan",author:"Merari Siregar",publicationYear:1918,authorDeathYear:1941,
    sourceUrl:"https://upload.wikimedia.org/wikipedia/commons/3/33/Si_Djamin_dan_si_Djohan.pdf",
    rightsProofUrl:"https://commons.wikimedia.org/wiki/File:Si_Djamin_dan_si_Djohan.pdf",
    authorProofUrl:"https://id.wikisource.org/wiki/Pengarang:Merari_Siregar",
    lawProofUrl:"https://www.wipo.int/wipolex/en/legislation/details/15600",
    pdfPageRange:{from:15,to:22},ocrLanguage:"ind",maxBytes:15*1024*1024,
    expectedFileSha1:null,expectedFileBytes:null,sourceVariety:null
  }],
  ["commons-id-azab-dan-sengsara-1936", {
    title:"Azab dan Sengsara",author:"Merari Siregar",publicationYear:1936,authorDeathYear:1941,
    sourceUrl:"https://upload.wikimedia.org/wikipedia/commons/b/b9/Azab_dan_Sengsara_%282011%29.pdf",
    rightsProofUrl:"https://commons.wikimedia.org/wiki/File:Azab_dan_Sengsara_%282011%29.pdf",
    authorProofUrl:"https://id.wikisource.org/wiki/Pengarang:Merari_Siregar",
    lawProofUrl:"https://www.wipo.int/wipolex/en/legislation/details/15600",
    pdfPageRange:{from:15,to:22},ocrLanguage:"ind",maxBytes:35*1024*1024,
    expectedFileSha1:"ec856c82176d4ee2e51b4c761e67fa5fc8f942cb",expectedFileBytes:31276632,sourceVariety:null
  }],
  ["commons-id-sair-rempah-rempah-1918", {
    title:"Sair rempah-rempah",author:"Marco Kartodikromo",publicationYear:1918,authorDeathYear:1932,
    sourceUrl:"https://upload.wikimedia.org/wikipedia/commons/6/63/Sair_rempah_rempah.pdf",
    rightsProofUrl:"https://commons.wikimedia.org/wiki/File:Sair_rempah_rempah.pdf?oldid=1122844807",
    authorProofUrl:"https://commons.wikimedia.org/wiki/Category:Marco_Kartodikromo?oldid=595777987",
    lawProofUrl:"https://www.wipo.int/wipolex/en/legislation/details/15600",
    pdfPageRange:{from:10,to:54},ocrLanguage:"ind",maxBytes:5*1024*1024,
    expectedFileSha1:null,expectedFileBytes:null,
    sourceVariety:"Historical Low Malay / early Indonesian-Malay continuum (1918); pre-standard orthography. Preserve original spelling; do not treat as contemporary standard Indonesian.",
    publicDomainProofBasis:"commons-pd-mark-origin-country-life-70-plus-indonesia-article-58"
  }],
  ["commons-id-bwee-hoa-1940", {
    title:"Bwee Hoa",author:"Chen Wen Zwan",publicationYear:1940,authorDeathYear:1952,
    sourceUrl:"https://upload.wikimedia.org/wikipedia/commons/0/00/Bwee_Hoa.pdf",
    rightsProofUrl:"https://commons.wikimedia.org/wiki/File:Bwee_Hoa.pdf",
    authorProofUrl:"https://id.wikisource.org/wiki/Pengarang:Tan_Boen_Soan",
    lawProofUrl:"https://www.wipo.int/wipolex/en/legislation/details/15600",
    pdfPageRange:{from:1,to:148},ocrLanguage:"ind",maxBytes:60*1024*1024,
    expectedFileSha1:"02a372fc6fd1f139629fa91dce80e290cfb248ad",expectedFileBytes:53285947,expectedPageCount:148,
    sourceVariety:"Peranakan Indonesian / historical Sino-Malay prose (1940); preserve historical spelling, lexical forms and any code-switching as a distinct Indonesian variety rather than normalizing it into contemporary standard Indonesian.",
    sourceScope:"Acquire only the exact original 148-page Bwee Hoa PDF from Wikimedia Commons, sourced from Leiden University Libraries' Gapura record (1940). Verify the 53,285,947-byte file and SHA-1 02a372fc6fd1f139629fa91dce80e290cfb248ad before use; verify Indonesia Article 58 and Brazil Law 9.610/1998 Article 41 rights independently. Run fresh Tesseract Indonesian OCR over PDF pages 1–148; OCR is unreviewed and transient. Do not acquire or train the Wikisource transcription or any extracted page text.",
    publicDomainProofBasis:"Indonesia Copyright Act No. 28 of 2014 Article 58(1): Chen Wen Zwan (Tan Boen Soan) died on 12 August 1952; the life-plus-70-year term expired on 31 December 2022, making the work public domain in Indonesia from 1 January 2023. The exact Commons scan identifies Chen Wen Zwan and marks the work public domain in Indonesia under Article 58; the author authority record establishes the author identity and death date; Leiden's Gapura catalogue identifies the 1940 edition.",
    publicDomainFrom:"2023-01-01",publicDomainVerified:true,
    additionalRightsEvidence:{jurisdiction:"Brazil",law:"Lei 9.610/1998",article:41,termYears:70,publicDomainFrom:"2023-01-01",proofUrl:"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"}
  }],
  ["commons-id-manoesia-1930", {
    title:"Manoesia",author:"Liem Khing Hoo",publicationYear:1930,authorDeathYear:1945,
    sourceUrl:"https://upload.wikimedia.org/wikipedia/commons/7/7e/Manoesia.pdf",
    rightsProofUrl:"https://commons.wikimedia.org/wiki/File:Manoesia.pdf",
    authorProofUrl:"https://id.wikisource.org/wiki/Pengarang:Liem_Khing_Hoo",
    lawProofUrl:"https://www.wipo.int/wipolex/en/legislation/details/15600",
    pdfPageRange:{from:1,to:70},ocrLanguage:"ind",maxBytes:15*1024*1024,
    expectedFileSha1:null,expectedFileBytes:null,expectedPageCount:70,
    sourceVariety:"Historical Sino-Malay / early Indonesian prose (1930); preserve pre-standard spelling and lexical forms rather than normalizing into contemporary standard Indonesian.",
    sourceScope:"Original 1930 Hahn & Co. Tjerita Roman issue containing the complete Manoesia story: the 70-page Commons PDF represents the full microfilm scan of the printed text, whose final printed page is 129 and ends with TAMAT. Acquire only this PDF; verify its 70-page count, compute and retain the acquired-byte SHA-256 and OCR-text SHA-256 in the private training ledger, and run fresh Tesseract Indonesian OCR on PDF pages 1–70. OCR is unreviewed and transient. Do not acquire or train the Wikisource transcription or any later edition.",
    publicDomainProofBasis:"commons-pd-mark-origin-country-life-70-plus-indonesia-article-58",
    publicDomainFrom:"2016-01-01",publicDomainVerified:true,
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"2016-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"}
  }],
]);

function rejectSource(sourceId, code, message) {
  const error = new Error(message + " (source: " + sourceId + ")");
  error.code = code;
  throw error;
}

/** Reject generic legacy routes; the dedicated RUNTIME-30 registry is closed to its owner-authorized source IDs. */
export function assertExternalTrainingDisabled(operation = "generic external text model training") {
  const error = new Error(
    "BLOCKED: " + operation + " is not permitted through generic adapters. Use only the dedicated RUNTIME-30 trainer and its individually verified versioned CC0/public-domain source allowlist."
  );
  error.code = "EXTERNAL_TRAINING_DISABLED";
  throw error;
}

/** Block broad legacy adapters; this does not expand the closed source-by-source authorization. */
export function assertExternalCorpusOperationDisabled(operation = "legacy external corpus operation") {
  const error = new Error(
    "BLOCKED: " + operation + " is outside the source-by-source RUNTIME-30 owner grant " +
    EXTERNAL_CORPUS_POLICY_ID + ". The dedicated statistical and privately authorized project-owned neural trainers may use only the exact source IDs in the versioned owner authorization snapshot. Generic Tatoeba/UD, LitBank, StorySparkQA and historical adapters remain disabled; admitted source families are the explicitly pinned Common Voice CC0 sentence-collector, MCM works limited to individually verified public-domain texts, the single exact Romanian DraCor CC0/public-domain TEI work, and the three individually pinned MaCoCu CC0 sentence-corpus adapters; raw source text must never be persisted, printed, uploaded or committed."
  );
  error.code = "EXTERNAL_CORPUS_OPERATION_DISABLED";
  throw error;
}

/** Verify exact identity, source family, licence and per-work provenance. */
export function assertApprovedTestValidationSource(source) {
  const id = source && typeof source === "object" && typeof source.sourceId === "string"
    ? source.sourceId : "unspecified";
  if (!source || typeof source !== "object" ||
      typeof source.languageBase !== "string" || !/^[a-z]{2,3}$/u.test(source.languageBase)) {
    rejectSource(id,"SOURCE_NOT_ALLOWLISTED","Invalid source identity or language.");
  }
  const license = String(source.collectionLicense ?? source.workLicense ?? "");
  if (DENIED_LICENSES.has(license)) {
    rejectSource(id,"SOURCE_LICENSE_DENIED","This licence is explicitly excluded.");
  }
  if (source.sourceId === "librivox-indonesia-metadata-train-id" ||
      source.sourceType === "librivox-indonesia-metadata") {
    rejectSource(id,"SOURCE_RIGHTS_PRIVACY_REVIEW_PENDING",
      "LibriVox Indonesian transcripts remain quarantined until each transcript is mapped to an individually verified public-domain work, content-level privacy is audited, and holdouts are separated by work.");
  }
  if (source.sourceType === RUNTIME30_KCC_KOREAN_EXPIRED_WORK.sourceType) {
    if (Object.entries(RUNTIME30_KCC_KOREAN_EXPIRED_WORK).some(([key,value]) => source[key] !== value)) {
      rejectSource(id,"SOURCE_NOT_ALLOWLISTED","Korean KCC source differs from its exact work/author records, dual-jurisdiction term, attachment identity, SHA-256, byte size or Unicode pins.");
    }
    return true;
  }
  if (source.sourceType === "cc0-repository-file" && source.sourceRepo === DRACOR_REPOSITORY) {
    const approved = DRACOR_WORKS.get(id);
    if (!approved || source.sourceCommit !== DRACOR_COMMIT || source.path !== DRACOR_PATH ||
        source.blobSha !== DRACOR_BLOB_SHA1 || source.blobSize !== DRACOR_BLOB_BYTES ||
        source.licenseBlobSha !== DRACOR_LICENSE_BLOB_SHA1 || source.licenseBlobSize !== DRACOR_LICENSE_BLOB_BYTES ||
        source.sourceUrl !== DRACOR_RAW_URL || source.sourceProofUrl !== DRACOR_TEI_PROOF_URL ||
        source.licenseProofUrl !== DRACOR_TEI_PROOF_URL || source.collectionLicenseProofUrl !== DRACOR_LICENSE_PROOF_URL ||
        source.rightsProofUrl !== DRACOR_RIGHTS_PROOF_URL || source.authorProofUrl !== DRACOR_AUTHOR_PROOF_URL ||
        source.languageBase !== approved.languageBase || source.languageName !== "Romanian" ||
        source.iso6393 !== approved.iso6393 || source.locale !== approved.locale ||
        source.title !== approved.title || source.author !== approved.author ||
        source.authorDeathDate !== approved.authorDeathDate || source.authorDeathYear !== approved.authorDeathYear ||
        source.firstPublicationYear !== approved.firstPublicationYear ||
        source.workLicense !== "Public domain in Romania" || source.collectionLicense !== "CC0-1.0" ||
        source.rightsJurisdiction !== "Romania" || source.publicDomainVerified !== true ||
        source.publicDomainFrom !== approved.publicDomainFrom ||
        source.publicDomainProofBasis !== "Romanian Copyright Law No. 8/1996 Articles 25 and 32: life plus 70 years, calculated from 1 January of the following year; Constantin Negruzzi died 1868-08-24; protection term ran from 1869 through 1938." ||
        source.digitalSourceRightsUrl !== "https://creativecommons.org/publicdomain/zero/1.0/" ||
        source.originalWorkRightsUrl !== "https://creativecommons.org/share-your-work/public-domain/" ||
        source.sourceScope !== "one complete Romanian stage play; pinned TEI body only; repository and transcription CC0; original printed work independently marked public domain; author and term verified under Romanian law") {
      rejectSource(id,"SOURCE_NOT_ALLOWLISTED","Romanian DraCor source does not match its exact TEI/license blobs, author, publication, original-work term and CC0 provenance.");
    }
    return true;
  }
  if (source.sourceType === "cc0-thai-oldbooks-work") {
    const approved = RUNTIME30_THAI_OLDBOOK_WORKS.find(work => work.sourceId === id);
    const dataset = RUNTIME30_THAI_OLDBOOKS_SOURCE;
    if (!approved || source.sourceType !== approved.sourceType ||
        source.languageBase !== dataset.languageBase || source.languageName !== dataset.languageName ||
        source.iso6393 !== dataset.iso6393 || source.locale !== dataset.locale ||
        source.title !== approved.title || source.author !== dataset.authorMarker ||
        source.sourceRepo !== dataset.repository || source.sourceCommit !== dataset.commit ||
        source.path !== dataset.path || source.sourceUrl !== dataset.sourceUrl ||
        source.sourceCardUrl !== dataset.cardUrl || source.sourceProofUrl !== dataset.readmeUrl ||
        source.licenseProofUrl !== dataset.readmeUrl || source.rightsProofUrl !== dataset.rightsUrl ||
        source.licenseUrl !== dataset.licenseUrl ||
        source.blobSha256 !== dataset.sha256 || source.expectedParquetSha256 !== dataset.sha256 ||
        source.expectedParquetBytes !== dataset.bytes || source.expectedXetHash !== dataset.xetHash ||
        source.expectedRowCount !== dataset.rowCount ||
        source.authorSourceField !== "author" || source.titleSourceField !== "book" ||
        source.textSourceField !== "text" ||
        source.workLicense !== dataset.workLicense || source.collectionLicense !== dataset.collectionLicense ||
        source.cc0Verified !== true || source.publicDomainVerified !== true ||
        source.rightsJurisdiction !== dataset.rightsJurisdiction ||
        source.publicDomainProofBasis !== dataset.rightsBasis ||
        source.sourceScope !== RUNTIME30_THAI_OLDBOOK_SOURCE_SCOPE) {
      rejectSource(id,"SOURCE_NOT_ALLOWLISTED","Thai Old Books entry differs from its exact pinned title, Parquet bytes, CC0 card or Thai rights proof.");
    }
    return true;
  }
  if (source.sourceType === "cc0-repository-file") {
    if (source.collectionLicense !== "CC0-1.0" ||
        source.workLicense !== "Public domain in the United States" ||
        source.rightsJurisdiction !== "United States" ||
        source.publicDomainVerified !== true ||
        source.sourceRepo !== CC0_REPOSITORY ||
        source.sourceCommit !== CC0_COMMIT ||
        typeof source.path !== "string" || !source.path.startsWith("books/") ||
        !source.licenseProofUrl?.includes("/" + CC0_COMMIT + "/LICENSE-CONTENT.md")) {
      rejectSource(id,"SOURCE_NOT_ALLOWLISTED","CC0 source is not pinned or lacks per-work rights evidence.");
    }
    const story = MCM_TURKISH_STORY_SEGMENTS.get(id);
    const segmentIdentityPresent = source.segmentTitle !== undefined ||
      source.repositoryBookTitle !== undefined || source.firstPublicationDate !== undefined ||
      source.publicationProofUrl !== undefined;
    if (story || segmentIdentityPresent) {
      if (!story || source.languageBase !== story.languageBase ||
          source.locale !== story.locale || source.path !== story.path ||
          source.title !== story.title || source.segmentTitle !== story.title ||
          source.repositoryBookTitle !== story.repositoryBookTitle ||
          source.author !== story.author ||
          source.firstPublication !== story.firstPublication ||
          source.firstPublicationDate !== story.firstPublicationDate ||
          source.publicationProofUrl !== story.publicationProofUrl ||
          source.authorDeathYear !== story.authorDeathYear ||
          source.expectedSegmentCodePoints !== story.expectedSegmentCodePoints) {
        rejectSource(id,"SOURCE_NOT_ALLOWLISTED","Turkish MCM story segment lacks its exact section, independent first-publication record or author-term metadata.");
      }
    }
    if (id === "mcm-tr-se-me-hik-yeler") {
      rejectSource(id,"SOURCE_NOT_ALLOWLISTED","The undivided Turkish anthology is retired; use only the exact individually verified story sections.");
    }
    return true;
  }
  if (source.sourceType === "soranoha-public-domain-plaintext") {
    const approved = SORANOHA_WORKS.get(id);
    const expectedPath = "blobs/sha256/" + String(source.blobSha256 ?? "").slice(0,2) + "/" + String(source.blobSha256 ?? "");
    if (!approved || source.languageBase !== "ja" || source.locale !== "ja" ||
        source.languageName !== "Japanese" || source.iso6393 !== "jpn" ||
        source.title !== approved.title || source.author !== approved.author ||
        source.workSlug !== approved.slug || source.authorDeathYear !== approved.authorDeathYear ||
        source.firstPublicationYear !== approved.firstPublicationYear ||
        source.sourceRepo !== SORANOHA_REPOSITORY || source.sourceCommit !== SORANOHA_COMMIT ||
        source.releaseId !== SORANOHA_RELEASE || source.catalogSha256 !== SORANOHA_CATALOG_SHA256 ||
        source.path !== expectedPath || source.sourceCardUrl?.startsWith("https://www.aozora.gr.jp/cards/") !== true ||
        source.workLicense !== "Public domain in Japan" || source.collectionLicense !== "CC0-1.0" ||
        source.publicDomainVerified !== true || source.rightsJurisdiction !== "Japan" ||
        source.licenseProofUrl !== SORANOHA_RIGHTS_URL ||
        source.sourceProofUrl !== "https://github.com/" + SORANOHA_REPOSITORY + "/blob/" + SORANOHA_COMMIT + "/releases/" + SORANOHA_RELEASE + ".json" ||
        source.catalogProofUrl !== "https://github.com/" + SORANOHA_REPOSITORY + "/blob/" + SORANOHA_COMMIT + "/blobs/sha256/2e/" + SORANOHA_CATALOG_SHA256 ||
        source.catalogLicense !== "CC-BY-4.0" ||
        source.metadataAttribution !== "Aozora Bunko; Soranoha (CC BY 4.0 catalog metadata only; excluded from training)" ||
        approved.authorDeathYear > 1955 || approved.firstPublicationYear > 1930 ||
        !/^[a-f0-9]{64}$/u.test(String(source.blobSha256 ?? "")) ||
        !Number.isSafeInteger(source.blobBytes) || source.blobBytes < 4000 || source.blobBytes > 12 * 1024 * 1024) {
      rejectSource(id,"SOURCE_NOT_ALLOWLISTED","Soranoha source does not match the pinned per-work public-domain text, author, date, release and content hash.");
    }
    return true;
  }

  if (source.sourceType === "cc0-bengali-rabichaya-work") {
    const approved = RABI_CHAYA_WORKS.get(id);
    if (!approved || source.languageBase !== "bn" || source.locale !== "bn" ||
        source.languageName !== "Bengali" || source.iso6393 !== "ben" ||
        source.title !== approved.title || source.workTitleEn !== approved.title ||
        source.workType !== approved.workType ||
        source.firstPublicationYear !== approved.firstPublicationYear ||
        source.author !== "Rabindranath Tagore" || source.authorDeathYear !== 1941 ||
        source.firstPublicationYear >= 1929 ||
        source.sourceRepo !== RABI_CHAYA_REPOSITORY ||
        source.sourceCommit !== RABI_CHAYA_COMMIT ||
        source.path !== RABI_CHAYA_PARQUET_PATH ||
        source.sourceUrl !== RABI_CHAYA_PARQUET_URL ||
        source.sourceProofUrl !== RABI_CHAYA_README_URL ||
        source.licenseProofUrl !== RABI_CHAYA_README_URL ||
        source.sourceCardUrl !== "https://huggingface.co/datasets/protibimbo/RabiChaya/blob/" + RABI_CHAYA_COMMIT + "/README.md" ||
        source.workLicense !== "Public domain in the United States" ||
        source.collectionLicense !== "CC0-1.0" || source.publicDomainVerified !== true ||
        source.rightsJurisdiction !== "United States" ||
        source.expectedParquetSha256 !== RABI_CHAYA_PARQUET_SHA256 ||
        source.expectedXetHash !== RABI_CHAYA_XET_HASH ||
        source.maximumBytes !== 5 * 1024 * 1024 ||
        source.minimumRecordConfidence !== 75 ||
        source.minimumPageConfidence !== 70 ||
        !/^[a-f0-9]{64}$/u.test(String(source.expectedParquetSha256 ?? "")) ||
        !/^[a-f0-9]{64}$/u.test(String(source.expectedXetHash ?? ""))) {
      rejectSource(id,"SOURCE_NOT_ALLOWLISTED","RabiChaya source does not match its pinned Bengali CC0 Parquet, exact pre-1929 work, author, OCR-quality and territorial-rights record.");
    }
    return true;
  }
  if (source.sourceType === "common-voice-sentence-collector") {
    const expectedPath = "server/data/" + String(source.locale ?? "") + "/sentence-collector.txt";
    const expectedBase = "https://github.com/" + COMMON_VOICE_REPOSITORY + "/blob/" + COMMON_VOICE_COMMIT + "/";
    if (source.collectionLicense !== "CC0-1.0" ||
        source.workLicense !== "CC0-1.0" ||
        source.cc0Verified !== true ||
        source.sourceRepo !== COMMON_VOICE_REPOSITORY ||
        source.sourceCommit !== COMMON_VOICE_COMMIT ||
        COMMON_VOICE_LOCALE_LANGUAGE.get(source.locale) !== source.languageBase ||
        source.sourceId !== "common-voice-sentence-collector-" + String(source.locale).toLowerCase() ||
        source.path !== expectedPath ||
        !/^[a-f0-9]{40}$/u.test(String(source.blobSha ?? "")) ||
        !Number.isSafeInteger(source.blobSize) || source.blobSize < 4000 || source.blobSize > 70 * 1024 * 1024 ||
        source.licenseProofUrl !== expectedBase + "server/data/LICENSE" ||
        source.sourceProofUrl !== expectedBase + "README.md" ||
        source.sentencePolicyUrl !== "https://common-voice.github.io/common-voice-docs/en/contribute/guidelines/sentences/" ||
        source.termsProofUrl !== "https://commonvoice.mozilla.org/terms/en.html" ||
        source.rightsJurisdiction !== "Worldwide") {
      rejectSource(id,"SOURCE_NOT_ALLOWLISTED","Common Voice sentence source is not pinned to the CC0 sentence-collector file and its proof documents.");
    }
    return true;
  }
  if (source.sourceType === "project-gutenberg") {
    const approved = GUTENBERG.get(id);
    const expectedUrl = approved?.sourceUrl ?? (approved ? "https://www.gutenberg.org/cache/epub/" + approved.ebookId +
      "/pg" + approved.ebookId + ".txt" : null);
    const expectedAdditional = approved?.additionalRightsEvidence;
    const actualAdditional = source.additionalRightsEvidence;
    const additionalRightsMatch = expectedAdditional === undefined
      ? actualAdditional === undefined
      : Boolean(actualAdditional) &&
        actualAdditional.jurisdiction === expectedAdditional.jurisdiction &&
        actualAdditional.law === expectedAdditional.law &&
        actualAdditional.article === expectedAdditional.article &&
        actualAdditional.termYears === expectedAdditional.termYears &&
        actualAdditional.publicDomainFrom === expectedAdditional.publicDomainFrom &&
        actualAdditional.proofUrl === expectedAdditional.proofUrl;
    const expectedAuthorDeathYears = approved?.authorDeathYears;
    const observedAuthorDeathYears = source.authorDeathYears;
    const authorDeathYearsMatch = expectedAuthorDeathYears === undefined
      ? observedAuthorDeathYears === undefined
      : Array.isArray(observedAuthorDeathYears) &&
        JSON.stringify(observedAuthorDeathYears) === JSON.stringify(expectedAuthorDeathYears);
    const expectedAdditionalRightsHolders = approved?.additionalRightsHolders;
    const observedAdditionalRightsHolders = source.additionalRightsHolders;
    const additionalRightsHoldersMatch = expectedAdditionalRightsHolders === undefined
      ? observedAdditionalRightsHolders === undefined
      : Array.isArray(observedAdditionalRightsHolders) &&
        JSON.stringify(observedAdditionalRightsHolders) === JSON.stringify(expectedAdditionalRightsHolders);
    const expectedCreatorMetadataField = approved?.creatorMetadataField ?? "Author";
    const observedCreatorMetadataField = source.creatorMetadataField ?? "Author";
    const expectedCreatorDeathYear = approved?.creatorDeathYear ?? approved?.authorDeathYear;
    const observedCreatorDeathYear = source.creatorDeathYear ?? source.authorDeathYear;
    const creatorMetadataMatches =
      expectedCreatorMetadataField === observedCreatorMetadataField &&
      expectedCreatorDeathYear === observedCreatorDeathYear &&
      (expectedCreatorMetadataField !== "Compiler" ||
        (source.authorDeathYear === undefined && Number.isInteger(source.creatorDeathYear)));
    if (!approved || source.ebookId !== approved.ebookId ||
        source.title !== approved.title || source.author !== approved.author ||
        source.expectedLanguage !== approved.expectedLanguage ||
        (source.authorshipType ?? null) !== (approved.authorshipType ?? null) ||
        source.authorDeathYear !== approved.authorDeathYear ||
        !creatorMetadataMatches ||
        source.workLicense !== "Public domain in the USA" ||
        source.rightsJurisdiction !== "United States" ||
        source.sourceUrl !== expectedUrl ||
        (source.translator ?? null) !== (approved.translator ?? null) ||
        (source.translatorGrantStatement ?? null) !== (approved.translatorGrantStatement ?? null) ||
        !additionalRightsHoldersMatch ||
        source.rightsProofUrl !== "https://www.gutenberg.org/ebooks/" + approved.ebookId ||
        (approved.releaseDate !== undefined && source.releaseDate !== approved.releaseDate) ||
        (approved.lastUpdateDate !== undefined && source.lastUpdateDate !== approved.lastUpdateDate) ||
        (source.sourceVariety ?? null) !== (approved.sourceVariety ?? null) ||
        (source.sourceScope ?? null) !== (approved.sourceScope ?? null) ||
        !additionalRightsMatch || !authorDeathYearsMatch) {
      rejectSource(id,"SOURCE_NOT_ALLOWLISTED","Project Gutenberg source does not match a specifically verified book and rights record.");
    }
    return true;
  }
  if (source.sourceType === "commons-hindi-public-domain-scan") {
    const approved = HINDI_SCANS.get(id);
    if (!approved || source.languageBase !== "hi" || source.languageName !== "Hindi" ||
        source.iso6393 !== "hin" || source.locale !== "hi" ||
        source.title !== approved.title || (source.titleLatin ?? null) !== (approved.titleLatin ?? null) ||
        source.author !== approved.author || source.authorNative !== approved.authorNative ||
        source.authorBirthYear !== approved.authorBirthYear ||
        source.authorDeathYear !== approved.authorDeathYear ||
        source.publicationYear !== approved.publicationYear ||
        source.publicDomainFrom !== approved.publicDomainFrom ||
        (source.publicDomainFromIndia ?? null) !== (approved.publicDomainFromIndia ?? null) ||
        source.workLicense !== approved.workLicense ||
        source.rightsJurisdiction !== approved.rightsJurisdiction ||
        source.publicDomainVerified !== true ||
        source.publicDomainProofBasis !== approved.publicDomainProofBasis ||
        source.sourceUrl !== approved.sourceUrl ||
        source.rightsProofUrl !== approved.rightsProofUrl ||
        source.authorProofUrl !== approved.authorProofUrl ||
        source.lawProofUrl !== approved.lawProofUrl ||
        (source.brazilLawProofUrl ?? null) !== (approved.brazilLawProofUrl ?? null) ||
        JSON.stringify(source.additionalRightsEvidence ?? null) !== JSON.stringify(approved.additionalRightsEvidence ?? null) ||
        source.pdfPageRange?.from !== approved.pdfPageRange.from ||
        source.pdfPageRange?.to !== approved.pdfPageRange.to ||
        source.expectedPageCount !== approved.expectedPageCount ||
        source.ocrLanguage !== approved.ocrLanguage || source.ocrDpi !== approved.ocrDpi ||
        source.maxBytes !== approved.maxBytes ||
        source.expectedFileSha1 !== approved.expectedFileSha1 ||
        source.expectedFileBytes !== approved.expectedFileBytes ||
        (source.sourceVariety ?? null) !== (approved.sourceVariety ?? null) ||
        source.sourceScope !== approved.sourceScope) {
      rejectSource(id,"SOURCE_NOT_ALLOWLISTED","Hindi scan does not match its exact Commons file, original-work rights, author term, Indian Section 22 evidence or OCR page/hash pins.");
    }
    return true;
  }
  if (source.sourceType === "commons-urdu-public-domain-scan") {
    const approved = URDU_SCANS.get(id);
    if (!approved || source.languageBase !== "ur" || source.languageName !== "Urdu" ||
        source.iso6393 !== "urd" || source.locale !== "ur" ||
        source.title !== approved.title || source.author !== approved.author ||
        source.authorBirthYear !== approved.authorBirthYear || source.authorDeathYear !== approved.authorDeathYear ||
        source.publicationYear !== approved.publicationYear || source.publicDomainFrom !== approved.publicDomainFrom ||
        source.workLicense !== approved.workLicense || source.rightsJurisdiction !== approved.rightsJurisdiction ||
        source.publicDomainVerified !== true || source.publicDomainProofBasis !== approved.publicDomainProofBasis ||
        source.sourceUrl !== approved.sourceUrl || source.rightsProofUrl !== approved.rightsProofUrl ||
        source.authorProofUrl !== approved.authorProofUrl || source.lawProofUrl !== approved.lawProofUrl ||
        (source.secondaryAuthorProofUrl ?? null) !== (approved.secondaryAuthorProofUrl ?? null) ||
        (source.authorBirthYearUnavailableBasis ?? null) !== (approved.authorBirthYearUnavailableBasis ?? null) ||
        source.pdfPageRange?.from !== approved.pdfPageRange.from || source.pdfPageRange?.to !== approved.pdfPageRange.to ||
        source.expectedPageCount !== approved.expectedPageCount || source.ocrLanguage !== approved.ocrLanguage ||
        source.ocrDpi !== approved.ocrDpi || source.maxBytes !== approved.maxBytes ||
        source.expectedFileSha1 !== approved.expectedFileSha1 || source.expectedFileBytes !== approved.expectedFileBytes ||
        (source.sourceVariety ?? null) !== (approved.sourceVariety ?? null) ||
        source.sourceScope !== approved.sourceScope ||
        (source.additionalRightsEvidence?.jurisdiction ?? null) !== (approved.additionalRightsEvidence?.jurisdiction ?? null) ||
        (source.additionalRightsEvidence?.law ?? null) !== (approved.additionalRightsEvidence?.law ?? null) ||
        (source.additionalRightsEvidence?.article ?? null) !== (approved.additionalRightsEvidence?.article ?? null) ||
        (source.additionalRightsEvidence?.termYears ?? null) !== (approved.additionalRightsEvidence?.termYears ?? null) ||
        (source.additionalRightsEvidence?.publicDomainFrom ?? null) !== (approved.additionalRightsEvidence?.publicDomainFrom ?? null) ||
        (source.additionalRightsEvidence?.proofUrl ?? null) !== (approved.additionalRightsEvidence?.proofUrl ?? null)) {
      rejectSource(id,"SOURCE_NOT_ALLOWLISTED","Urdu scan differs from its exact Commons item, Indian and supplemental territorial rights, author, page, OCR or integrity pins.");
    }
    return true;
  }
  if (source.sourceType === "commons-farsi-public-domain-scan") {
    const approved = FARSI_SCANS.get(id);
    if (!approved || source.languageBase !== "fa" || source.languageName !== "Persian" ||
        source.iso6393 !== "fas" || source.locale !== "fa" ||
        Object.keys(approved).some(key => JSON.stringify(source[key] ?? null) !== JSON.stringify(approved[key] ?? null)) ||
        source.publicDomainVerified !== true) {
      rejectSource(id,"SOURCE_NOT_ALLOWLISTED","Persian scan differs from the exact 1927 Chahār Maqāla edition, Qazvini editor identity, Germany/Brazil rights, pinned PDF or OCR page scope.");
    }
    return true;
  }
  if (source.sourceType === "commons-ukrainian-public-domain-scan") {
    const approved = UKRAINIAN_SCANS.get(id);
    if (!approved || source.languageBase !== "uk" || source.languageName !== "Ukrainian" || source.iso6393 !== "ukr" || source.locale !== "uk" ||
        Object.keys(approved).some(key => JSON.stringify(source[key] ?? null) !== JSON.stringify(approved[key] ?? null)) || source.publicDomainVerified !== true) {
      rejectSource(id,"SOURCE_NOT_ALLOWLISTED","Ukrainian scan differs from its exact Commons edition, Stefanyk identity, Ukraine/Brazil terms, OCR page scope or provenance.");
    }
    return true;
  }
  if (source.sourceType === "commons-thai-public-domain-scan") {
    const approved = THAI_SCANS.get(id);
    if (!approved || source.languageBase !== "th" || source.languageName !== "Thai" || source.iso6393 !== "tha" || source.locale !== "th" ||
        source.title !== approved.title || source.titleEnglish !== approved.titleEnglish || source.author !== approved.author || source.authorNative !== approved.authorNative ||
        source.authorBirthYear !== approved.authorBirthYear || source.authorDeathYear !== approved.authorDeathYear || source.authorBirthDate !== approved.authorBirthDate || source.authorDeathDate !== approved.authorDeathDate ||
        source.publicationYear !== approved.publicationYear || source.publicationPlace !== approved.publicationPlace || source.publisher !== approved.publisher || source.printer !== approved.printer ||
        source.publicDomainFrom !== approved.publicDomainFrom || source.workLicense !== approved.workLicense || source.rightsJurisdiction !== approved.rightsJurisdiction ||
        source.publicDomainVerified !== true || source.publicDomainProofBasis !== approved.publicDomainProofBasis || source.sourceUrl !== approved.sourceUrl ||
        source.rightsProofUrl !== approved.rightsProofUrl || source.authorProofUrl !== approved.authorProofUrl || source.lawProofUrl !== approved.lawProofUrl ||
        source.expectedFileSha1 !== null || source.expectedFileBytes !== null || source.expectedPageCount !== approved.expectedPageCount || source.maxBytes !== approved.maxBytes ||
        source.pdfPageRange?.from !== approved.pdfPageRange.from || source.pdfPageRange?.to !== approved.pdfPageRange.to || source.ocrLanguage !== approved.ocrLanguage || source.ocrDpi !== approved.ocrDpi ||
        source.sourceVariety !== approved.sourceVariety || source.sourceScope !== approved.sourceScope) {
      rejectSource(id,"SOURCE_NOT_ALLOWLISTED","Thai scan differs from the exact Commons edition, author dates, Thailand Sections 19/25 term, source provenance, page range or OCR constraints.");
    }
    return true;
  }
  if (source.sourceType === "commons-tamil-public-domain-scan") {
    const approved = TAMIL_SCANS.get(id);
    if (!approved || source.languageBase !== "ta" || source.languageName !== "Tamil" || source.iso6393 !== "tam" || source.locale !== "ta" ||
        source.title !== approved.title || source.author !== approved.author || source.authorNative !== approved.authorNative ||
        source.authorBirthYear !== approved.authorBirthYear || source.authorBirthDate !== approved.authorBirthDate || source.authorDeathDate !== approved.authorDeathDate ||
        source.scanFormat !== approved.scanFormat || source.publicationYear !== approved.publicationYear || source.firstPublicationYear !== approved.firstPublicationYear ||
        source.catalogueDateCitation !== approved.catalogueDateCitation || source.authorDeathYear !== approved.authorDeathYear ||
        source.publicDomainFrom !== approved.publicDomainFrom || source.workLicense !== approved.workLicense || source.rightsJurisdiction !== approved.rightsJurisdiction ||
        source.publicDomainVerified !== true || source.publicDomainProofBasis !== approved.publicDomainProofBasis ||
        source.sourceUrl !== approved.sourceUrl || source.rightsProofUrl !== approved.rightsProofUrl || source.authorProofUrl !== approved.authorProofUrl ||
        source.lawProofUrl !== approved.lawProofUrl || source.brazilLawProofUrl !== approved.brazilLawProofUrl ||
        source.pdfPageRange?.from !== approved.pdfPageRange.from || source.pdfPageRange?.to !== approved.pdfPageRange.to ||
        source.expectedPageCount !== approved.expectedPageCount || source.ocrLanguage !== approved.ocrLanguage || source.ocrDpi !== approved.ocrDpi ||
        source.maxBytes !== approved.maxBytes || source.expectedFileSha1 !== approved.expectedFileSha1 || source.expectedFileBytes !== approved.expectedFileBytes ||
        source.sourceVariety !== approved.sourceVariety || source.sourceScope !== approved.sourceScope) {
      rejectSource(id,"SOURCE_NOT_ALLOWLISTED","Tamil scan differs from its exact Commons PDF, author/death year, conservative India Section 24 and Brazil Article 41 rights basis, page range or SHA-1/size pins.");
    }
    return true;
  }
  if (source.sourceType === "commons-arabic-public-domain-scan") {
    const approved=ARABIC_SCANS.get(id);
    const shared=approved&&source.languageBase==="ar"&&source.languageName==="Arabic"&&source.iso6393==="ara"&&source.locale==="ar"&&
      source.title===approved.title&&source.titleLatin===approved.titleLatin&&(source.titleNative??null)===(approved.titleNative??null)&&
      source.author===approved.author&&source.authorNative===approved.authorNative&&(source.authorProofIdentity??null)===(approved.authorProofIdentity??null)&&
      source.authorBirthYear===approved.authorBirthYear&&source.authorDeathYear===approved.authorDeathYear&&source.publicationYear===approved.publicationYear&&
      source.publicationPlace===approved.publicationPlace&&(source.publisher??null)===(approved.publisher??null)&&
      source.publicDomainFrom===approved.publicDomainFrom&&source.workLicense===approved.workLicense&&source.rightsJurisdiction===approved.rightsJurisdiction&&
      source.publicDomainVerified===true&&source.publicDomainProofBasis===approved.publicDomainProofBasis&&
      source.sourceUrl===approved.sourceUrl&&source.rightsProofUrl===approved.rightsProofUrl&&source.authorProofUrl===approved.authorProofUrl&&
      source.lawProofUrl===approved.lawProofUrl&&(source.editionProofUrl??null)===(approved.editionProofUrl??null)&&
      (source.spainTransitionalLawProofUrl??null)===(approved.spainTransitionalLawProofUrl??null)&&
      (source.creatorMetadataField??null)===(approved.creatorMetadataField??null)&&(source.creatorDeathYear??null)===(approved.creatorDeathYear??null)&&
      JSON.stringify(source.additionalAuthorProofs??null)===JSON.stringify(approved.additionalAuthorProofs??null)&&
      JSON.stringify(source.additionalRightsEvidence??null)===JSON.stringify(approved.additionalRightsEvidence??null)&&
      source.expectedFileSha1===approved.expectedFileSha1&&source.expectedFileBytes===approved.expectedFileBytes&&
      source.expectedPageCount===approved.expectedPageCount&&source.maxBytes===approved.maxBytes&&
      source.pdfPageRange?.from===approved.pdfPageRange.from&&source.pdfPageRange?.to===approved.pdfPageRange.to&&
      source.ocrLanguage===approved.ocrLanguage&&source.ocrDpi===approved.ocrDpi&&source.sourceVariety===approved.sourceVariety&&source.sourceScope===approved.sourceScope;
    const lebanon=id==="commons-ar-qatf-alzuhur-1885"&&source.rightsJurisdiction==="Lebanon"&&source.expectedPageCount===728&&
      source.pdfPageRange?.from===31&&source.pdfPageRange?.to===191&&source.maxBytes===26214400&&source.publicDomainFrom==="1940-01-01";
    const spain=id==="commons-ar-bughyat-al-multamis-1884"&&source.rightsJurisdiction==="Spain"&&source.expectedPageCount===672&&
      source.pdfPageRange?.from===1&&source.pdfPageRange?.to===672&&source.maxBytes===41943040&&source.publicDomainFrom==="2015-01-01"&&
      source.additionalRightsEvidence?.jurisdiction==="Brazil"&&source.additionalRightsEvidence?.article===41&&source.additionalRightsEvidence?.publicDomainFrom==="2005-01-01";
    if(!shared||(!lebanon&&!spain))rejectSource(id,"SOURCE_NOT_ALLOWLISTED","Arabic scan differs from its individually pinned Commons, source-country, editor, Brazil, page or OCR metadata.");
    return true;
  }
  if (source.sourceType === "commons-vietnamese-public-domain-scan") {
    const approved = VIETNAMESE_SCANS.get(id);
    if (!approved || source.languageBase !== "vi" || source.languageName !== "Vietnamese" ||
        source.iso6393 !== "vie" || source.locale !== "vi" ||
        source.title !== approved.title || source.author !== approved.author ||
        source.publicationYear !== approved.publicationYear || source.authorDeathYear !== approved.authorDeathYear ||
        source.publicDomainFrom !== approved.publicDomainFrom || source.workLicense !== approved.workLicense ||
        source.rightsJurisdiction !== approved.rightsJurisdiction || source.publicDomainVerified !== true ||
        source.publicDomainProofBasis !== approved.publicDomainProofBasis ||
        source.sourceUrl !== approved.sourceUrl || source.rightsProofUrl !== approved.rightsProofUrl ||
        source.authorProofUrl !== approved.authorProofUrl || source.lawProofUrl !== approved.lawProofUrl ||
        source.pdfPageRange?.from !== approved.pdfPageRange.from || source.pdfPageRange?.to !== approved.pdfPageRange.to ||
        source.expectedPageCount !== approved.expectedPageCount || source.ocrLanguage !== approved.ocrLanguage ||
        source.ocrDpi !== approved.ocrDpi || source.maxBytes !== approved.maxBytes ||
        source.expectedFileSha1 !== approved.expectedFileSha1 || source.expectedFileBytes !== approved.expectedFileBytes ||
        source.sourceVariety !== approved.sourceVariety || source.sourceScope !== approved.sourceScope) {
      rejectSource(id,"SOURCE_NOT_ALLOWLISTED","Vietnamese scan differs from its exact Commons file, author/year, Vietnam copyright term, OCR range or SHA-1/size pins.");
    }
    return true;
  }
  if (source.sourceType === "commons-public-domain-scan") {
    const approved = INDONESIAN_SCANS.get(id);
    if (!approved ||
        source.workLicense !== "Public domain in Indonesia" ||
        source.rightsJurisdiction !== "Indonesia" ||
        source.title !== approved.title || source.author !== approved.author ||
        source.publicationYear !== approved.publicationYear ||
        source.authorDeathYear !== approved.authorDeathYear ||
        source.sourceUrl !== approved.sourceUrl ||
        source.rightsProofUrl !== approved.rightsProofUrl ||
        source.authorProofUrl !== approved.authorProofUrl ||
        source.lawProofUrl !== approved.lawProofUrl ||
        source.pdfPageRange?.from !== approved.pdfPageRange.from ||
        source.pdfPageRange?.to !== approved.pdfPageRange.to ||
        source.ocrLanguage !== approved.ocrLanguage ||
        (source.maxBytes ?? 15*1024*1024) !== approved.maxBytes ||
        (source.expectedFileSha1 ?? null) !== approved.expectedFileSha1 ||
        (source.expectedFileBytes ?? null) !== approved.expectedFileBytes ||
        (source.sourceVariety ?? null) !== approved.sourceVariety ||
        (source.publicDomainProofBasis ?? null) !== (approved.publicDomainProofBasis ?? null) ||
        (source.expectedPageCount ?? null) !== (approved.expectedPageCount ?? null) ||
        (source.sourceScope ?? null) !== (approved.sourceScope ?? null) ||
        (source.publicDomainFrom ?? null) !== (approved.publicDomainFrom ?? null) ||
        (source.publicDomainVerified ?? null) !== (approved.publicDomainVerified ?? null) ||
        (source.additionalRightsEvidence?.jurisdiction ?? null) !== (approved.additionalRightsEvidence?.jurisdiction ?? null) ||
        (source.additionalRightsEvidence?.law ?? null) !== (approved.additionalRightsEvidence?.law ?? null) ||
        (source.additionalRightsEvidence?.article ?? null) !== (approved.additionalRightsEvidence?.article ?? null) ||
        (source.additionalRightsEvidence?.termYears ?? null) !== (approved.additionalRightsEvidence?.termYears ?? null) ||
        (source.additionalRightsEvidence?.publicDomainFrom ?? null) !== (approved.additionalRightsEvidence?.publicDomainFrom ?? null) ||
        (source.additionalRightsEvidence?.proofUrl ?? null) !== (approved.additionalRightsEvidence?.proofUrl ?? null)) {
      rejectSource(id,"SOURCE_NOT_ALLOWLISTED","Indonesian scan does not match its pinned file, OCR range and individually verified rights record.");
    }
    return true;
  }
  if (source.sourceType === "macocu-parallel-sentence-tsv") {
    const approved = MACOCU_PARALLEL_SOURCES.get(id);
    const expectedScope = "sentence-level TSV; src_text only; accept first-orig-second-ht (native source, human English translation) only; require PII=No; require every plus-separated src/trg paragraph-quality label to be good or neargood; require source/target URLs and domain_en to match the same registrable site; Bleualign>=0.70; Bicleaner AI>=0.85; Bifixer must be a positive finite higher-is-better duplicate ranking, not a normalized probability threshold; deduplicate by bifixer_hash; maximum 20 records per registrable site; reject unknown flags, other directions, low-quality alignments and invalid target script";
    if (!approved ||
        source.languageBase !== approved.languageBase ||
        source.title !== approved.title ||
        source.author !== "MaCoCu consortium" ||
        source.sourceRepo !== "CLARIN.SI" ||
        source.sourceCommit !== approved.sourceCommit ||
        source.path !== approved.path ||
        source.sourceUrl !== approved.sourceUrl ||
        source.sourceType !== "macocu-parallel-sentence-tsv" ||
        source.expectedMd5 !== approved.expectedMd5 ||
        source.expectedEntries !== approved.expectedEntries ||
        source.maxCompressedBytes !== approved.maxCompressedBytes ||
        source.maxUncompressedBytes !== approved.maxUncompressedBytes ||
        source.workLicense !== "CC0-1.0" ||
        source.collectionLicense !== "CC0-1.0" ||
        source.cc0Verified !== true ||
        source.rightsJurisdiction !== "Worldwide" ||
        source.licenseProofUrl !== approved.proofUrl ||
        source.sourceProofUrl !== approved.proofUrl ||
        source.rightsProofUrl !== approved.proofUrl ||
        source.sourceScope !== expectedScope ||
        source.minimumBicleanerAiScore !== 0.85 ||
        source.bifixerRankingPolicy !== approved.bifixerRankingPolicy ||
        source.minimumBleualignScore !== 0.70 ||
        source.maximumRecordsPerDomain !== 20) {
      rejectSource(id,"SOURCE_NOT_ALLOWLISTED","MaCoCu source does not match its pinned CLARIN.SI CC0 record, object checksum, corpus schema and strict privacy/quality scope.");
    }
    return true;
  }
  rejectSource(id,"SOURCE_NOT_ALLOWLISTED","This source family has no verified RUNTIME-30 acquisition adapter.");
}

/** Explicit alias used by the dedicated allowlisted training pipeline. */
export const assertApprovedTrainingSource = assertApprovedTestValidationSource;
