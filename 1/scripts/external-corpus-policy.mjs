/**
 * Owner authorization for RUNTIME-30 statistical and private neural training
 * from the exact 175-item, individually verified CC0/public-domain source allowlist.
 * Raw source text remains transient; generic and legacy corpus adapters remain blocked.
 */
export const EXTERNAL_CORPUS_POLICY_ID = "OWNER-CC0-PD-TRAINING-2026-12-11";
// Tatoeba's historical registry is a separate reference-only authorization snapshot.
// Never couple that frozen deny-policy ID to the newer literature-training permission.
export const TATOEBA_REFERENCE_ONLY_POLICY_ID = "OWNER-CC0-PD-TRAINING-2026-12-05";
export const LEGACY_REFERENCE_ONLY_POLICY_ID = "OWNER-COPYRIGHT-REFERENCE-ONLY-2026-12-03";

const DENIED_LICENSES = new Set([
  "CC-BY-2.0","CC-BY-2.0-FR","CC-BY-3.0","CC-BY-4.0",
  "CC-BY-SA","CC-BY-NC","CC-BY-ND","PROBLEM","unknown","unverified"
]);
const CC0_REPOSITORY = "tideswellgroup/multilingual-classics-markdown";
const CC0_COMMIT = "9b46e42725b2a7409d057eed93498682a3801099";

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
  ["project-gutenberg-nl-specialiteiten-10664", {
    ebookId:10664,title:"Specialiteiten",author:"Multatuli",
    expectedLanguage:"Dutch",authorDeathYear:1887,
    additionalRightsEvidence:{"jurisdiction":"Brazil","law":"Lei 9.610/1998","article":41,"termYears":70,"publicDomainFrom":"1958-01-01","proofUrl":"https://www.planalto.gov.br/ccivil_03/leis/l9610.htm"},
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
]);

function rejectSource(sourceId, code, message) {
  const error = new Error(message + " (source: " + sourceId + ")");
  error.code = code;
  throw error;
}

/** Reject generic legacy routes; the dedicated RUNTIME-30 registry is closed to its 170 owner-authorized source IDs. */
export function assertExternalTrainingDisabled(operation = "generic external text model training") {
  const error = new Error(
    "BLOCKED: " + operation + " is not permitted through generic adapters. Use only the dedicated RUNTIME-30 trainer and its individually verified 175-item CC0/public-domain source allowlist."
  );
  error.code = "EXTERNAL_TRAINING_DISABLED";
  throw error;
}

/** Block broad legacy adapters; this does not expand the closed source-by-source authorization. */
export function assertExternalCorpusOperationDisabled(operation = "legacy external corpus operation") {
  const error = new Error(
    "BLOCKED: " + operation + " is outside the source-by-source RUNTIME-30 owner grant " +
    EXTERNAL_CORPUS_POLICY_ID + ". The dedicated statistical and privately authorized project-owned neural trainers may use only the exact 175 source IDs in the versioned owner authorization snapshot. Generic Tatoeba/UD, LitBank, StorySparkQA and historical adapters remain disabled; admitted source families are the explicitly pinned Common Voice CC0 sentence-collector, MCM files limited to individually verified public-domain story sections, and the three individually pinned MaCoCu CC0 sentence-corpus adapters; raw source text must never be persisted, printed, uploaded or committed."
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
        source.rightsProofUrl !== "https://www.gutenberg.org/ebooks/" + approved.ebookId ||
        (approved.releaseDate !== undefined && source.releaseDate !== approved.releaseDate) ||
        (approved.lastUpdateDate !== undefined && source.lastUpdateDate !== approved.lastUpdateDate) ||
        (source.sourceVariety ?? null) !== (approved.sourceVariety ?? null) ||
        !additionalRightsMatch || !authorDeathYearsMatch) {
      rejectSource(id,"SOURCE_NOT_ALLOWLISTED","Project Gutenberg source does not match a specifically verified book and rights record.");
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
        (source.publicDomainProofBasis ?? null) !== (approved.publicDomainProofBasis ?? null)) {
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
