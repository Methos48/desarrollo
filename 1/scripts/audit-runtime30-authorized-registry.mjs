#!/usr/bin/env node
/**
 * RUNTIME-30 allowlist integrity gate.
 * Validates provenance metadata and rejects unverified/unsupported sources before
 * any acquisition or training command is allowed to consume the registry.
 * This checks registry metadata; it does not fetch sources or prove rights itself.
 */
import { readFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { assertApprovedTestValidationSource, EXTERNAL_CORPUS_POLICY_ID, RUNTIME30_KCC_KOREAN_EXPIRED_WORK } from "./external-corpus-policy.mjs";
import { RUNTIME30_MACOCU_PARSER_POLICY_ID, resolveRuntime30MaCoCuQuarantineLimit } from "./runtime30-macocu-ingest.mjs";

export const RUNTIME30_BASE_LANGUAGES = Object.freeze([
  "en","zh","es","fr","de","ru","ja","pt","it","ar","ko","nl","hi","bn","ur",
  "tr","pl","sv","fa","id","vi","el","he","uk","ro","cs","th","da","no","ta",
]);
const AUTHORIZATION_SNAPSHOT = JSON.parse(readFileSync(new URL("../data/external-corpus/runtime30-training-source-authorization-v1.json", import.meta.url), "utf8"));
const AUTHORIZED_SOURCE_IDS = new Set(AUTHORIZATION_SNAPSHOT.sourceIds);
export const RUNTIME30_AUTHORIZED_SOURCE_COUNT = AUTHORIZATION_SNAPSHOT.authorizedSourceCount;
export const RUNTIME30_AUTHORIZED_REGISTRY_ID = AUTHORIZATION_SNAPSHOT.registryId;
export const RUNTIME30_AUTHORIZED_REGISTRY_PURPOSE = "private statistical, own-neural-model and specialist pretraining for RUNTIME-30 across 30 target languages, restricted to the exact " + RUNTIME30_AUTHORIZED_SOURCE_COUNT + " individually verified CC0/public-domain source IDs in the versioned authorization snapshot";
const SHA1 = /^[a-f0-9]{40}$/iu;
const REQUIRED_SOURCE_TEXT = ["sourceId","languageBase","languageName","iso6393","title","author","workLicense","rightsJurisdiction"];

function present(value) { return typeof value === "string" && value.trim().length > 0; }

export function auditRuntime30AuthorizedRegistry(registry) {
  const errors = [];
  const warnings = [];
  if (!registry || typeof registry !== "object" || !Array.isArray(registry.sources)) {
    return Object.freeze({valid:false,errors:Object.freeze(["Registry must contain a sources array."]),warnings:Object.freeze([]),sourceCount:0,languageCount:0,perLanguage:Object.freeze({})});
  }
  if (registry.registryId !== "RUNTIME-30-LITERATURE-TRAINING-2026-12-16-270" ||
      registry.policyId !== EXTERNAL_CORPUS_POLICY_ID ||
      registry.neuralTrainingPolicyId !== "OWNER-RUNTIME30-NEURAL-TRAINING-2026-12-06" ||
      registry.purpose !== "private statistical, own-neural-model and specialist pretraining for RUNTIME-30 across 30 target languages, restricted to the exact 270 individually verified CC0/public-domain source IDs in the versioned authorization snapshot" ||
      AUTHORIZATION_SNAPSHOT.snapshotId !== "RUNTIME30-TRAINING-SOURCE-AUTHORIZATION-2026-12-16-270" ||
      AUTHORIZATION_SNAPSHOT.sourceRegistryBaselineCommit !== "51f2e0cb2647f0239ce9c5fdc68d2af0af20aa5f" ||
      AUTHORIZATION_SNAPSHOT.policyId !== registry.policyId ||
      AUTHORIZATION_SNAPSHOT.registryId !== registry.registryId ||
      AUTHORIZATION_SNAPSHOT.authorizedSourceCount !== 270 ||
      !Array.isArray(AUTHORIZATION_SNAPSHOT.sourceIds) ||
      AUTHORIZATION_SNAPSHOT.sourceIds.length !== 270 ||
      AUTHORIZED_SOURCE_IDS.size !== 270 ||
      registry.requiredLanguageCount !== 30 ||
      registry.trainingAllowed !== true || registry.modelCreationAllowed !== true ||
      registry.derivedProfileCreationAllowed !== true || registry.neuralTrainingAllowed !== true ||
      registry.neuralCheckpointCreationAllowed !== true ||
      registry.neuralCheckpointPublicArtifactsAllowed !== false ||
      registry.neuralCheckpointRepositoryCommitAllowed !== false ||
      registry.rawTextPersistenceAllowed !== false || registry.rawTextPrintedAllowed !== false ||
      registry.rawTextUploadedAllowed !== false || registry.rawTextCommittedAllowed !== false ||
      registry.productIncorporationAllowed !== false) {
    errors.push("Registry identity or policy flags do not match the exact private RUNTIME-30 training authorization.");
  }
  const ids = new Set();
  const perLanguage = Object.fromEntries(RUNTIME30_BASE_LANGUAGES.map(code => [code,0]));
  const locales = new Set();
  for (const [index, source] of registry.sources.entries()) {
    const label = "sources[" + index + "]";
    for (const key of REQUIRED_SOURCE_TEXT) if (!present(source?.[key])) errors.push(label + " missing " + key + ".");
    if (present(source?.sourceId)) {
      if (ids.has(source.sourceId)) errors.push(label + " duplicates sourceId " + source.sourceId + ".");
      ids.add(source.sourceId);
    }
    if (!RUNTIME30_BASE_LANGUAGES.includes(source?.languageBase)) errors.push(label + " uses an unregistered base language.");
    else perLanguage[source.languageBase]++;
    if (present(source?.locale)) {
      if (locales.has(source.locale + "|" + source.sourceId)) errors.push(label + " duplicates locale/source identity.");
      locales.add(source.locale + "|" + source.sourceId);
      if (!(source.locale === source.languageBase || source.locale.startsWith(source.languageBase + "-") || (source.languageBase === "no" && /^(nb|nn)-/u.test(source.locale)))) {
        errors.push(label + " locale does not belong to languageBase.");
      }
    }
    if (!present(source?.sourceType)) errors.push(label + " missing sourceType.");
    try {
      assertApprovedTestValidationSource(source);
    } catch (error) {
      errors.push(label + " failed the canonical source allowlist policy: " + String(error?.code ?? error?.message ?? "SOURCE_NOT_ALLOWLISTED") + ".");
    }
    if (source?.sourceType === "common-voice-sentence-collector") {
      if (source.workLicense !== "CC0-1.0" || source.cc0Verified !== true || source.collectionLicense !== "CC0-1.0") {
        errors.push(label + " CC0 source lacks individual work/collection verification.");
      }
      for (const key of ["sourceRepo","sourceCommit","path","blobSha","licenseProofUrl","sourceProofUrl","sentencePolicyUrl"]) {
        if (!present(source[key])) errors.push(label + " missing CC0 provenance field " + key + ".");
      }
      if (!SHA1.test(source.blobSha ?? "")) errors.push(label + " has an invalid Git blob SHA-1.");
      if (!Number.isSafeInteger(source.blobSize) || source.blobSize <= 0) errors.push(label + " has an invalid source blob size.");
    } else if (source?.sourceType === "cc0-repository-file") {
      // CC0 applies to the collection/packaging, not automatically to the text.
      if (source.publicDomainVerified !== true || !/^Public domain in /u.test(source.workLicense ?? "") ||
          source.collectionLicense !== "CC0-1.0" || !present(source.licenseProofUrl)) {
        errors.push(label + " repository work lacks individual public-domain evidence.");
      }
      if (source?.sourceRepo === "dracor-org/rodracor" &&
          (source.sourceCommit !== "973767c79485fc66d27c13cb0b87b798c6481dfc" || source.path !== "tei/negruzzi-carlanii.xml" ||
           source.blobSha !== "a7634f1fbc02787fbf8d8448f16e6ef83a867c0c" || source.blobSize !== 57124 ||
           source.licenseBlobSha !== "0e259d42c996742e9e3cba14c677129b2c1b6311" || source.licenseBlobSize !== 7048 ||
           source.languageBase !== "ro" || source.locale !== "ro" ||
           source.workLicense !== "Public domain in Romania" || source.collectionLicense !== "CC0-1.0" ||
           source.rightsJurisdiction !== "Romania" || source.publicDomainVerified !== true ||
           source.publicDomainFrom !== "1939-01-01" || source.firstPublicationYear !== 1849 ||
           source.author !== "Constantin Negruzzi" || source.authorDeathDate !== "1868-08-24" ||
           source.authorDeathYear !== 1868 || source.rightsProofUrl !== "https://www.wipo.int/wipolex/en/legislation/details/3578" ||
           source.collectionLicenseProofUrl !== "https://github.com/dracor-org/rodracor/blob/973767c79485fc66d27c13cb0b87b798c6481dfc/LICENSE")) {
        errors.push(label + " Romanian DraCor TEI lacks exact source/license Git blobs or independent public-domain evidence.");
      }
      for (const key of ["sourceRepo","sourceCommit","path","rightsJurisdiction"]) {
        if (!present(source[key])) errors.push(label + " missing repository provenance field " + key + ".");
      }
      if (source.manifestWordCount !== undefined && (!Number.isSafeInteger(source.manifestWordCount) || source.manifestWordCount <= 0)) {
        errors.push(label + " has an invalid manifest word count.");
      }
    } else if (source?.sourceType === "cc0-bengali-rabichaya-work") {
      if (source.workLicense !== "Public domain in the United States" ||
          source.collectionLicense !== "CC0-1.0" || source.publicDomainVerified !== true ||
          source.rightsJurisdiction !== "United States" ||
          source.author !== "Rabindranath Tagore" || source.authorDeathYear !== 1941 ||
          !Number.isInteger(source.firstPublicationYear) || source.firstPublicationYear >= 1929 ||
          !["novel","short-story"].includes(source.workType) ||
          !present(source.workTitleEn) || source.title !== source.workTitleEn ||
          source.languageBase !== "bn" || source.locale !== "bn" ||
          source.sourceRepo !== "protibimbo/RabiChaya" ||
          source.sourceCommit !== "b38ce1a508bd1ba3cd5b52b9dd1d7a376248e8ad" ||
          source.path !== "data/train-00000-of-00001.parquet" ||
          source.sourceUrl !== "https://huggingface.co/datasets/protibimbo/RabiChaya/resolve/b38ce1a508bd1ba3cd5b52b9dd1d7a376248e8ad/data/train-00000-of-00001.parquet" ||
          !present(source.licenseProofUrl) || source.licenseProofUrl !== source.sourceProofUrl ||
          source.expectedParquetSha256 !== "edbc5c8742db043bc760d77952c31a938b72fd8b45aaa1aa5b3ccf453984855e" ||
          source.expectedXetHash !== "3114b1e3ca095e74930f4405a16c6a2285748651c521deb70d2d127721cc4d6f" ||
          source.maximumBytes !== 5 * 1024 * 1024 ||
          source.minimumRecordConfidence !== 75 || source.minimumPageConfidence !== 70) {
        errors.push(label + " RabiChaya source lacks pinned Parquet integrity, CC0 packaging, pre-1929 public-domain work rights or OCR quality gates.");
      }
      for (const key of ["sourceRepo","sourceCommit","path","workTitleEn","sourceUrl","sourceProofUrl","sourceCardUrl","expectedParquetSha256","expectedXetHash"]) {
        if (!present(source[key])) errors.push(label + " missing RabiChaya provenance field " + key + ".");
      }
      if (!/^[a-f0-9]{64}$/u.test(source.expectedParquetSha256 ?? "") ||
          !/^[a-f0-9]{64}$/u.test(source.expectedXetHash ?? "")) {
        errors.push(label + " has an invalid RabiChaya content digest.");
      }
    } else if (source?.sourceType === "soranoha-public-domain-plaintext") {
      if (source.workLicense !== "Public domain in Japan" || source.collectionLicense !== "CC0-1.0" ||
          source.publicDomainVerified !== true || source.rightsJurisdiction !== "Japan" ||
          source.catalogLicense !== "CC-BY-4.0" || !present(source.metadataAttribution)) {
        errors.push(label + " Soranoha text, CC0 encoding and CC-BY metadata rights are not separated.");
      }
      for (const key of ["sourceRepo","sourceCommit","path","workSlug","releaseId","catalogSha256","blobSha256","licenseProofUrl","sourceProofUrl","catalogProofUrl","sourceCardUrl"]) {
        if (!present(source[key])) errors.push(label + " missing Soranoha provenance field " + key + ".");
      }
      if (!/^[a-f0-9]{64}$/u.test(source.blobSha256 ?? "") || !Number.isSafeInteger(source.blobBytes) || source.blobBytes < 4000) {
        errors.push(label + " has an invalid Soranoha plaintext digest or byte size.");
      }
      if (!Number.isInteger(source.authorDeathYear) || source.authorDeathYear > 1955 ||
          !Number.isInteger(source.firstPublicationYear) || source.firstPublicationYear > 1930) {
        errors.push(label + " lacks an old single-author Japanese public-domain work record.");
      }
    } else if (source?.sourceType === "project-gutenberg") {
      const creatorField = source.creatorMetadataField ?? "Author";
      const creatorDeathYear = source.creatorDeathYear ?? source.authorDeathYear;
      if (!/^Public domain in /u.test(source.workLicense ?? "") || !present(source.rightsProofUrl) ||
          !present(source.sourceUrl) || !["Author","Compiler"].includes(creatorField) ||
          !Number.isInteger(creatorDeathYear) ||
          (creatorField === "Compiler" && (source.authorDeathYear !== undefined || !Number.isInteger(source.creatorDeathYear)))) {
        errors.push(label + " public-domain work lacks item-specific rights, source or explicit author/compiler evidence.");
      }
      if (source.translator !== undefined || source.translatorGrantStatement !== undefined ||
          source.additionalRightsHolders !== undefined) {
        const expectedGrant = "Granted to the public domain by the translator, " + source.translator + ".";
        const translatorHolder = Array.isArray(source.additionalRightsHolders) && source.additionalRightsHolders.length === 1
          ? source.additionalRightsHolders[0] : null;
        const separatelyExpiredTranslator = translatorHolder?.role === "translator" &&
          translatorHolder.name === source.translator &&
          Number.isInteger(translatorHolder.deathYear) && translatorHolder.deathYear >= 1;
        const exactTranslatorGrant = source.translatorGrantStatement === expectedGrant;
        if (!present(source.translator) || exactTranslatorGrant === separatelyExpiredTranslator) {
          errors.push(label + " translator-derived public-domain work must have exactly one independently verifiable rights route: explicit grant or separate Article 41 expiry.");
        }
      }
    } else if (source?.sourceType === "commons-hindi-public-domain-scan") {
      const commonValid = source.languageBase === "hi" && source.languageName === "Hindi" &&
        source.iso6393 === "hin" && source.locale === "hi" && source.publicDomainVerified === true &&
        source.ocrLanguage === "hin" && source.ocrDpi === 150 &&
        Number.isSafeInteger(source.expectedPageCount) && Number.isSafeInteger(source.maxBytes) &&
        Number.isSafeInteger(source.pdfPageRange?.from) && Number.isSafeInteger(source.pdfPageRange?.to) &&
        source.pdfPageRange.from >= 1 && source.pdfPageRange.to >= source.pdfPageRange.from &&
        source.pdfPageRange.to <= source.expectedPageCount &&
        Number.isSafeInteger(source.expectedFileBytes) && /^[a-f0-9]{40}$/iu.test(source.expectedFileSha1 ?? "") &&
        present(source.sourceUrl) && present(source.rightsProofUrl) && present(source.authorProofUrl) &&
        present(source.lawProofUrl) && present(source.sourceScope) && present(source.publicDomainProofBasis);
      const shukla = source.sourceId === "commons-hi-hindi-sahitya-ka-itihas-1929";
      const godan = source.sourceId === "commons-hi-godan-1936";
      const exactShukla = shukla &&
        source.title === "हिंदी साहित्य का इतिहास" && source.author === "Acharya Ramchandra Shukla" &&
        source.authorNative === "रामचंद्र शुक्ल" && source.authorBirthYear === 1884 &&
        source.authorDeathYear === 1941 && source.publicationYear === 1929 &&
        source.publicDomainFrom === "2002-01-01" && source.workLicense === "Public domain in India" &&
        source.rightsJurisdiction === "India" &&
        source.publicDomainProofBasis === "India Copyright Act 1957 Section 22: work published during author lifetime; author died 1941; term is sixty years from the beginning of the following calendar year; public domain from 2002-01-01." &&
        source.sourceUrl === "https://upload.wikimedia.org/wikipedia/commons/1/11/Hindi_Sahitya_ka_Itihas_by_Acharya_Ramchandra_Shukla.pdf" &&
        source.rightsProofUrl === "https://commons.wikimedia.org/wiki/File:Hindi_Sahitya_ka_Itihas_by_Acharya_Ramchandra_Shukla.pdf" &&
        source.authorProofUrl === "https://hi.wikisource.org/wiki/लेखक:रामचंद्र_शुक्ल" &&
        source.lawProofUrl === "https://ipindia.gov.in/acts/copyright-act-1957/section-22" &&
        source.expectedFileSha1 === "3bb26fb4780ab64086628310fb942f961b81f41a" &&
        source.expectedFileBytes === 35678790 && source.expectedPageCount === 808 &&
        source.maxBytes === 41943040 && source.pdfPageRange.from === 1 && source.pdfPageRange.to === 90 &&
        source.publicDomainFromIndia === undefined && source.additionalRightsEvidence === undefined;
      const exactGodan = godan &&
        source.title === "गोदान" && source.titleLatin === "Godan" &&
        source.author === "Premchand" && source.authorNative === "प्रेमचन्द" &&
        source.authorBirthYear === 1880 && source.authorDeathYear === 1936 && source.publicationYear === 1936 &&
        source.publicDomainFrom === "2007-01-01" && source.publicDomainFromIndia === "1997-01-01" &&
        source.workLicense === "Public domain in India and Brazil" && source.rightsJurisdiction === "India and Brazil" &&
        source.publicDomainProofBasis === "India Copyright Act 1957 Section 22: the work was published during Premchand's lifetime; he died on 8 October 1936, so the sixty-year Indian term ran from 1 January 1937 through 31 December 1996 and the work has been public domain in India since 1 January 1997. Brazil Law No. 9.610/1998 Article 41: economic rights last seventy years counted from 1 January of the year following the author's death; Premchand died in 1936, so the Brazilian term ran through 31 December 2006 and the work has been public domain in Brazil since 1 January 2007. The later common territorial date is 2007-01-01. Wikimedia Commons identifies this exact 1936, 361-page Hindi scan as a Premchand work, applies Creative Commons Public Domain Mark 1.0 and marks it public domain in its country of origin; the scan is the Digital Library of India / Internet Archive item in.ernet.dli.2015.464197. An independent library catalogue identifies the 1936 Allahabad Saraswati Press first edition. The author authority is Wikidata Q174152." &&
        source.sourceUrl === "https://upload.wikimedia.org/wikipedia/commons/b/b7/%E0%A4%97%E0%A5%8B%E0%A4%A6%E0%A4%BE%E0%A4%A8.pdf" &&
        source.rightsProofUrl === "https://commons.wikimedia.org/wiki/File:%E0%A4%97%E0%A5%8B%E0%A4%A6%E0%A4%BE%E0%A4%A8.pdf" &&
        source.authorProofUrl === "https://www.wikidata.org/wiki/Q174152" &&
        source.lawProofUrl === "https://ipindia.gov.in/acts/copyright-act-1957/section-22" &&
        source.brazilLawProofUrl === "https://www.planalto.gov.br/ccivil_03/leis/l9610.htm" &&
        source.additionalRightsEvidence?.jurisdiction === "Brazil" &&
        source.additionalRightsEvidence?.law === "Lei 9.610/1998" &&
        source.additionalRightsEvidence?.article === 41 &&
        source.additionalRightsEvidence?.termYears === 70 &&
        source.additionalRightsEvidence?.publicDomainFrom === "2007-01-01" &&
        source.additionalRightsEvidence?.proofUrl === "https://www.planalto.gov.br/ccivil_03/leis/l9610.htm" &&
        source.expectedFileSha1 === "f63fd462aff4438095aaa799be059ef9b1893fdd" &&
        source.expectedFileBytes === 31881528 && source.expectedPageCount === 361 &&
        source.maxBytes === 36700160 && source.pdfPageRange.from === 1 && source.pdfPageRange.to === 361 &&
        source.sourceVariety === "Historical Hindi prose in Premchand's 1936 first-edition Godan; preserve the source's pre-independence Hindi orthography, vocabulary and register rather than modernizing or translating it." &&
        source.sourceScope === "Original 361-page Hindi-language 1936 scan of गोदान (Godan), Digital Library of India / Internet Archive item in.ernet.dli.2015.464197, transferred to Wikimedia Commons. Acquire only this exact PDF; verify SHA-1 f63fd462aff4438095aaa799be059ef9b1893fdd, 31,881,528 bytes and exactly 361 pages; OCR PDF pages 1–361 with Tesseract Hindi. OCR is unreviewed, transient and quality-gated; compute a separate OCR-text SHA-256 for the private ledger. Do not acquire Wikisource transcriptions, later editions, translations or hosted full text.";
      if (!commonValid || (!exactShukla && !exactGodan)) {
        errors.push(label + " Hindi scan does not match one of the exact individually approved source/author/public-domain records, territorial terms, binary pins or OCR scopes.");
      }
    } else if (source?.sourceType === "commons-urdu-public-domain-scan") {
      const termStart = Number.isSafeInteger(source.authorDeathYear) ? source.authorDeathYear + 61 : NaN;
      if (source.languageBase !== "ur" || source.languageName !== "Urdu" || source.iso6393 !== "urd" ||
          source.locale !== "ur" || !present(source.title) || !present(source.author) ||
          !Number.isSafeInteger(source.authorBirthYear) || !Number.isSafeInteger(source.authorDeathYear) ||
          source.authorBirthYear >= source.authorDeathYear || source.publicationYear > source.authorDeathYear ||
          source.publicDomainFrom !== termStart + "-01-01" ||
          source.workLicense !== "Public domain in India" || source.rightsJurisdiction !== "India" ||
          source.publicDomainVerified !== true || !present(source.publicDomainProofBasis) ||
          !present(source.sourceUrl) || !present(source.rightsProofUrl) || !present(source.authorProofUrl) ||
          !present(source.lawProofUrl) || !SHA1.test(source.expectedFileSha1 ?? "") ||
          !Number.isSafeInteger(source.expectedFileBytes) || source.expectedFileBytes <= 0 ||
          !Number.isSafeInteger(source.expectedPageCount) || source.expectedPageCount <= 0 ||
          source.pdfPageRange?.from !== 1 || source.pdfPageRange?.to !== source.expectedPageCount ||
          source.ocrLanguage !== "urd" || source.ocrDpi !== 150 ||
          !Number.isSafeInteger(source.maxBytes) || source.maxBytes < source.expectedFileBytes ||
          !present(source.sourceScope)) {
        errors.push(label + " Urdu scan lacks its exact owner-approved public-domain, source, OCR or binary-integrity metadata.");
      }
    } else if (source?.sourceType === RUNTIME30_KCC_KOREAN_EXPIRED_WORK.sourceType) {
      if (Object.entries(RUNTIME30_KCC_KOREAN_EXPIRED_WORK).some(([key,value]) => source[key] !== value)) {
        errors.push(label + " Korean KCC work/author records, Korean and Brazilian terms or pinned UTF-8 attachment metadata differ from the individually authorized item.");
      }
    } else if (source?.sourceType === "commons-farsi-public-domain-scan") {
      if (source.languageBase !== "fa" || source.languageName !== "Persian" || source.iso6393 !== "fas" || source.locale !== "fa" ||
          source.title !== "چهار مقاله" || source.titleLatin !== "Chahār Maqāla (Four Discourses)" ||
          source.author !== "Nizami Aruzi Samarqandi" || source.authorNative !== "نظامی عروضی سمرقندی" ||
          source.editor !== "Mohammad Qazvini" || source.editorAlternativeName !== "Mohammad Ghazvini" || source.editorNative !== "محمد قزوینی" ||
          source.editorBirthYear !== 1877 || source.editorBirthDate !== "1877-03-30" ||
          source.editorDeathYear !== 1949 || source.editorDeathDate !== "1949-05-27" ||
          source.creatorMetadataField !== "Editor" || source.creatorDeathYear !== 1949 ||
          source.publicationYear !== 1927 || source.publicationPlace !== "Berlin-Grunewald, Germany" ||
          source.publisher !== "Orientalischer Zeitschriftenverlag Iranschähr" ||
          source.publicDomainFrom !== "2020-01-01" || source.expectedTermExpiryDate !== "2019-12-31" ||
          source.workLicense !== "Public domain in Germany and Brazil" || source.rightsJurisdiction !== "Germany and Brazil" ||
          source.publicDomainVerified !== true ||
          source.sourceUrl !== "https://upload.wikimedia.org/wikipedia/commons/a/a2/ChaharMaqaleh.pdf" ||
          source.rightsProofUrl !== "https://commons.wikimedia.org/wiki/File:ChaharMaqaleh.pdf" ||
          source.authorProofUrl !== "https://www.iranicaonline.org/articles/cahar-maqala/" ||
          source.editorProofUrl !== "https://www.iranicaonline.org/articles/qazvini-mohammad/" ||
          source.lawProofUrl !== "https://www.gesetze-im-internet.de/urhg/BJNR012730965.html" ||
          source.brazilLawProofUrl !== "https://www.planalto.gov.br/ccivil_03/leis/l9610.htm" ||
          source.expectedFileSha1 !== "37943da7b3c3ef1b260dd6dd26af98d0bc8ccee3" ||
          source.expectedFileBytes !== 7072810 || source.expectedPageCount !== 139 || source.maxBytes !== 8388608 ||
          source.pdfPageRange?.from !== 7 || source.pdfPageRange?.to !== 139 ||
          source.ocrLanguage !== "fas" || source.ocrDpi !== 150 ||
          source.sourceVariety !== "Historical Persian prose from the 1927 Berlin critical edition of Chahār Maqāla; preserve classical Persian spelling, Arabic/Persian letter distinctions and historical orthography without modernizing the text." ||
          source.sourceScope !== "Exact 139-page 1927 Berlin edition of چهار مقاله (Chahār Maqāla). The title page identifies Nizami Aruzi Samarqandi, editor Mohammad Qazvini and the Berlin-Grunewald Iranschähr imprint. OCR only PDF pages 7–139 inclusive (133 pages), beginning with the Persian editorial preface and continuing through the work; preliminary blank leaves and title matter are excluded from training. Acquire only the pinned Wikimedia Commons PDF; verify SHA-1 37943da7b3c3ef1b260dd6dd26af98d0bc8ccee3, exactly 7,072,810 bytes and exactly 139 PDF pages; run Tesseract Persian OCR at 150 dpi. OCR is machine-generated, unreviewed, transient and quality-gated. Never persist, print, upload or commit raw PDF/OCR text; do not acquire any Wikisource transcription or other hosted full text." ||
          source.publicDomainProofBasis !== "The original Chahār Maqāla is a twelfth-century Persian literary work by Nizami Aruzi Samarqandi; the time-sensitive contribution in this 1927 critical edition is the editorial work of Mohammad Qazvini. The hash-pinned title page identifies Nizami Aruzi Samarqandi, editor Mohammad Qazvini and the 1927 Berlin-Grunewald Iranschähr imprint. Encyclopaedia Iranica records Qazvini's birth on 30 March 1877 and death on 27 May 1949. German Copyright Act §64 provides that copyright expires seventy years after the author's death; the term for Qazvini's editorial contribution ran through 31 December 2019, so it has been public domain in Germany since 1 January 2020. Brazil Law No. 9.610/1998 Article 41 independently grants seventy years counted from 1 January of the year following death; the same editorial contribution has been public domain in Brazil since 1 January 2020. Wikimedia Commons identifies the exact 139-page PDF, applies Public Domain Mark 1.0 and records its SHA-1 and file size. The title page of this exact hash-pinned file was visually checked for the author, editor and Berlin imprint.") {
        errors.push(label + " Persian Chahār Maqāla scan differs from its exact Commons file, editor term, German/Brazilian rights, binary pins or OCR scope.");
      }
      for (const key of ["sourceUrl","rightsProofUrl","authorProofUrl","editorProofUrl","lawProofUrl","brazilLawProofUrl","sourceScope","sourceVariety"]) {
        if (!present(source[key])) errors.push(label + " missing Persian scan provenance field " + key + ".");
      }
      if (source.expectedFileSha1 !== "37943da7b3c3ef1b260dd6dd26af98d0bc8ccee3" ||
          source.expectedFileBytes !== 7072810 || !Number.isSafeInteger(source.maxBytes) || source.maxBytes !== 8388608) {
        errors.push(label + " has invalid Persian Commons PDF transfer/integrity constraints.");
      }
    } else if (source?.sourceType === "commons-ukrainian-public-domain-scan") {
      if (source.languageBase !== "uk" || source.languageName !== "Ukrainian" || source.iso6393 !== "ukr" || source.locale !== "uk" ||
          source.title !== "Злодій. Кленові листки" || source.author !== "Vasyl Stefanyk" || source.authorNative !== "Василь Стефаник" ||
          source.authorBirthYear !== 1871 || source.authorDeathYear !== 1936 || source.authorBirthDate !== "1871-05-14" || source.authorDeathDate !== "1936-12-07" ||
          source.publicationYear !== 1928 || source.publicationPlace !== "Kharkiv, Ukrainian SSR" || source.publisher !== "Український Робітник" ||
          source.publicDomainFrom !== "2007-01-01" || source.workLicense !== "Public domain in Ukraine and Brazil" || source.rightsJurisdiction !== "Ukraine and Brazil" || source.publicDomainVerified !== true ||
          source.publicDomainProofBasis !== "Law of Ukraine No. 2811-IX Article 31(2) provides a seventy-year term counted from 1 January of the year following the author's death. Vasyl Stefanyk died on 7 December 1936, so the Ukrainian economic copyright term ran through 31 December 2006; the work has been public domain in Ukraine since 1 January 2007. Brazil Law No. 9.610/1998 Article 41 provides the same seventy-year term from 1 January following the author's death; by the same conservative calculation the work has been public domain in Brazil since 1 January 2007. Wikimedia Commons records this exact 1928, 30-page, Ukrainian-language Kharkiv edition, identifies Vasyl Stefanyk as author and tags the file Public Domain Mark 1.0; its author-term tag covers countries with life-plus-80-years or shorter terms. The edition index identifies Stefanyk as author, the title and year. OCR excludes front matter and the final page of advertisements for other authors to limit training to the two Stefanyk literary works." ||
          source.sourceUrl !== "https://upload.wikimedia.org/wikipedia/commons/c/ca/%D0%A1%D1%82%D0%B5%D1%84%D0%B0%D0%BD%D0%B8%D0%BA_%D0%92._%D0%97%D0%BB%D0%BE%D0%B4%D1%96%D0%B9._%D0%9A%D0%BB%D0%B5%D0%BD%D0%BE%D0%B2%D1%96_%D0%BB%D0%B8%D1%81%D1%82%D0%BA%D0%B8_%281928%29.pdf" ||
          source.rightsProofUrl !== "https://commons.wikimedia.org/wiki/File%3A%D0%A1%D1%82%D0%B5%D1%84%D0%B0%D0%BD%D0%B8%D0%BA_%D0%92._%D0%97%D0%BB%D0%BE%D0%B4%D1%96%D0%B9._%D0%9A%D0%BB%D0%B5%D0%BD%D0%BE%D0%B2%D1%96_%D0%BB%D0%B8%D1%81%D1%82%D0%BA%D0%B8_%281928%29.pdf" ||
          source.authorProofUrl !== "https://www.encyclopediaofukraine.com/display.asp?linkpath=pagesS%5CT%5CStefanykVasyl" ||
          source.editionProofUrl !== "https://uk.wikisource.org/wiki/%D0%86%D0%BD%D0%B4%D0%B5%D0%BA%D1%81:%D0%A1%D1%82%D0%B5%D1%84%D0%B0%D0%BD%D0%B8%D0%BA_%D0%92._%D0%97%D0%BB%D0%BE%D0%B4%D1%96%D0%B9._%D0%9A%D0%BB%D0%B5%D0%BD%D0%BE%D0%B2%D1%96_%D0%BB%D0%B8%D1%81%D1%82%D0%BA%D0%B8_%281928%29.pdf" ||
          source.lawProofUrl !== "https://data.rada.gov.ua/ogd/zak/perv/text/d521966.htm" || source.brazilLawProofUrl !== "https://www.planalto.gov.br/ccivil_03/leis/l9610.htm" ||
          source.expectedFileSha1 !== null || source.expectedFileBytes !== null || source.expectedPageCount !== 30 || source.maxBytes !== 10485760 ||
          source.pdfPageRange?.from !== 4 || source.pdfPageRange?.to !== 28 || source.ocrLanguage !== "ukr" || source.ocrDpi !== 150 ||
          source.sourceVariety !== "Historical Ukrainian literary prose from the 1928 Kharkiv edition; preserve early twentieth-century Ukrainian orthography, spelling and punctuation rather than normalizing historical forms into contemporary Ukrainian." ||
          source.sourceScope !== "Original 30-page Wikimedia Commons scan of Vasyl Stefanyk's 1928 Kharkiv edition Злодій. Кленові листки. OCR only PDF pages 4–28 inclusive (25 text-bearing literary pages containing the two Stefanyk works); exclude the front cover (page 1), title page (page 2), imprint/colophon (page 3), final blank/separator leaf (page 29) and publisher-advertisement catalogue (page 30), which advertises unrelated authors and books. Tesseract Ukrainian OCR remains machine-generated, unreviewed and transient. Acquire only the PDF, apply a 10 MiB transfer ceiling, verify its PDF signature and exact 30-page count, and compute SHA-256 for the source and OCR text at acquisition; no unverified pre-acquisition SHA-1 or byte-size pin is asserted. Do not ingest the Wikisource transcription or final advertisement page.") {
        errors.push(label + " Ukrainian Stefanyk scan differs from its exact Commons/edition identity, Ukraine/Brazil rights, PDF scope or OCR constraints.");
      }
      for (const key of ["sourceUrl","rightsProofUrl","authorProofUrl","editionProofUrl","lawProofUrl","brazilLawProofUrl","sourceScope","sourceVariety"]) {
        if (!present(source[key])) errors.push(label + " missing Ukrainian Stefanyk provenance field " + key + ".");
      }
      if (source.expectedFileSha1 !== null || source.expectedFileBytes !== null || !Number.isSafeInteger(source.maxBytes) || source.maxBytes !== 10485760) {
        errors.push(label + " has invalid Ukrainian Commons PDF transfer/integrity constraints.");
      }
    } else if (source?.sourceType === "commons-thai-public-domain-scan") {
      if (source.languageBase !== "th" || source.languageName !== "Thai" || source.iso6393 !== "tha" || source.locale !== "th" ||
          source.title !== "กฎหมายระหว่างประเทศแผนกคดีบุคคล" || source.titleEnglish !== "Private International Law" ||
          source.author !== "Luang Sitsayamkan (Sit Huntrakun)" || source.authorNative !== "สิทธิสยามการ (สิทธิ ฮุนตระกูล), หลวง" ||
          source.authorBirthYear !== 1901 || source.authorDeathYear !== 1963 || source.authorBirthDate !== "1901-10-11" || source.authorDeathDate !== "1963-01-11" ||
          source.publicationYear !== 1936 || source.publicationPlace !== "Bangkok, Thailand" || source.publisher !== "Thammasat University" || source.printer !== "Akson Nit Printing House" ||
          source.publicDomainFrom !== "2014-01-01" || source.workLicense !== "Public domain in Thailand" || source.rightsJurisdiction !== "Thailand" || source.publicDomainVerified !== true ||
          source.publicDomainProofBasis !== "Thailand Copyright Act B.E. 2537 (1994), as currently consolidated by the Department of Intellectual Property with amendments through the Copyright Act (No.5) B.E. 2565 (2022), Sections 19 and 25: an authored literary work is protected for the life of its author and fifty years after the author's death; when the term expires during a year before the final calendar day, protection continues through the last day of that year. Luang Sitsayamkan (Sit Huntrakun) died on 11 January 1963. The fifty-year term reached its anniversary on 11 January 2013 and Section 25 extends protection through 31 December 2013; the work has been public domain in Thailand since 1 January 2014. Wikimedia Commons identifies this original Thai-language Bangkok edition, its author and life dates, 193-page PDF and 1936 publication date, and explicitly marks the work public domain in Thailand under Section 19. The current consolidated English translation is expressly informational and unofficial; the Thai text promulgated in the Government Gazette remains authoritative." || source.sourceUrl !== "https://upload.wikimedia.org/wikipedia/commons/f/ff/%E0%B8%84%E0%B8%94%E0%B8%B5%E0%B8%9A%E0%B8%B8%E0%B8%84_-_%E0%B8%AA%E0%B8%B4%E0%B8%97%E0%B8%98%E0%B8%B4_%E0%B8%AE%E0%B8%B8%E0%B8%99%E0%B8%95%E0%B8%A3%E0%B8%B0%E0%B8%81%E0%B8%B9%E0%B8%A5_-_%E0%B9%92%E0%B9%94%E0%B7%97%E0%B9%99.pdf" ||
          source.rightsProofUrl !== "https://commons.wikimedia.org/wiki/File%3A%E0%B8%84%E0%B8%94%E0%B8%B5%E0%B8%9A%E0%B8%B8%E0%B8%84_-_%E0%B8%AA%E0%B8%B4%E0%B8%97%E0%B8%98%E0%B8%B4_%E0%B8%AE%E0%B8%B8%E0%B8%99%E0%B8%95%E0%B8%A3%E0%B8%B0%E0%B8%81%E0%B8%B9%E0%B8%A5_-_%E0%B9%92%E0%B9%94%E0%B7%97%E0%B9%99.pdf" || source.authorProofUrl !== "https://www.wikidata.org/wiki/Q94120881" ||
          source.lawProofUrl !== "https://www.ipthailand.go.th/wp-content/uploads/2025/05/COPYRIGHT-ACT-B.E.-2537-1994.pdf" ||
          source.expectedFileSha1 !== null || source.expectedFileBytes !== null || source.expectedPageCount !== 193 || source.maxBytes !== 12582912 ||
          source.ocrLanguage !== "tha" || source.ocrDpi !== 150 || source.pdfPageRange?.from !== 1 || source.pdfPageRange?.to !== 193 ||
          source.sourceVariety !== "Historical Thai legal and academic prose from a Bangkok edition printed in 1936; preserve original Thai legal terminology, spelling and typographic forms rather than normalizing the text into contemporary Thai." || source.sourceScope !== "Original 193-page Commons PDF of กฎหมายระหว่างประเทศแผนกคดีบุคคล (Private International Law), published in Bangkok in 1936 by Thammasat University and printed by Akson Nit Printing House. The PDF is checked by header and exact 193-page count and receives a computed SHA-256 at acquisition; no unverified pre-acquisition SHA-1 or byte-size pin is asserted. OCR all 193 pages using Tesseract Thai; OCR remains machine-generated, unreviewed and transient. No Wikisource transcription or hosted page text is acquired or trained. The current consolidated Department of Intellectual Property English Copyright Act translation is unofficial and informational; the Thai Act published in the Government Gazette remains authoritative.") {
        errors.push(label + " Thai scan lacks its exact Commons/Wikidata/Thai Sections 19 and 25 evidence, dates, page range or OCR constraints.");
      }
      for (const key of ["sourceUrl","rightsProofUrl","authorProofUrl","lawProofUrl","sourceScope","sourceVariety"]) {
        if (!present(source[key])) errors.push(label + " missing Thai scan provenance field " + key + ".");
      }
      if (source.expectedFileSha1 !== null || source.expectedFileBytes !== null || !Number.isSafeInteger(source.maxBytes) || source.maxBytes !== 12582912) {
        errors.push(label + " has invalid Thai Commons PDF download/integrity constraints.");
      }
    } else if (source?.sourceType === "commons-tamil-public-domain-scan") {
      if (source.languageBase !== "ta" || source.languageName !== "Tamil" || source.iso6393 !== "tam" || source.locale !== "ta" ||
          source.title !== "பஞ்சதந்திரம்" || source.author !== "Thandavaraya Mudaliar" || source.authorNative !== "தாண்டவராய முதலியார்" ||
          source.publicationYear !== 1898 || source.firstPublicationYear !== 1858 || source.catalogueDateCitation !== 1858 || source.authorDeathYear !== 1850 ||
          source.publicDomainFrom !== "1921-01-01" || source.workLicense !== "Public domain in India and Brazil" || source.rightsJurisdiction !== "India and Brazil" ||
          source.publicDomainVerified !== true || source.publicDomainProofBasis !== "India Copyright Act 1957 Section 24: posthumous literary work term is sixty years from the beginning of the calendar year following first publication; the Commons/DLI record carries 1858 as the earliest catalogue citation while the scanned edition's title page bears 1898, so 1858 is used conservatively as the first-publication year; the Indian term expired on 31 December 1918 and the work has been public domain in India since 1919-01-01. Brazil Law No. 9.610/1998 Article 41 and its sole paragraph apply a seventy-year post-death term to posthumous works; Thandavaraya Mudaliar died in 1850, so the term expired on 31 December 1920 and the work has been public domain in Brazil since 1921-01-01. The later common territorial date is 1921-01-01. Wikimedia Commons identifies this 1898 scan as public domain and carries the Public Domain Mark 1.0; Digital Library of India metadata states Out_of_copyright." ||
          source.sourceUrl !== "https://upload.wikimedia.org/wikipedia/commons/9/90/%E0%AE%AA%E0%AE%9E%E0%AF%8D%E0%AE%9A%E0%AE%A4%E0%AE%A8%E0%AF%8D%E0%AE%A4%E0%AE%BF%E0%AE%B0%E0%AE%AE%E0%AF%8D.pdf" || source.rightsProofUrl !== "https://commons.wikimedia.org/wiki/File%3A%E0%AE%AA%E0%AE%9E%E0%AF%8D%E0%AE%9A%E0%AE%A4%E0%AE%A8%E0%AF%8D%E0%AE%A4%E0%AE%BF%E0%AE%B0%E0%AE%AE%E0%AF%8D.pdf" ||
          source.authorProofUrl !== "https://www.wikidata.org/wiki/Q31380063" || source.lawProofUrl !== "https://ipindia.gov.in/acts/copyright-act-1957/section-24" || source.brazilLawProofUrl !== "https://www.planalto.gov.br/ccivil_03/leis/l9610.htm" ||
          source.expectedFileSha1 !== "25153a9baf850a54ccb343474bd8130c5ef69ff3" || source.expectedFileBytes !== 6469148 ||
          source.expectedPageCount !== 124 || source.maxBytes !== 8388608 || source.ocrLanguage !== "tam" || source.ocrDpi !== 150 ||
          source.pdfPageRange?.from !== 4 || source.pdfPageRange?.to !== 124 ||
          source.sourceVariety !== "Historical Tamil literary prose from a nineteenth-century print edition; preserve pre-standard spelling, graphemic and orthographic forms as historical Tamil rather than normalizing them into modern standardized Tamil." || source.sourceScope !== "Original 124-page Commons/Digital Library of India scan of பஞ்சதந்திரம். The printed title page shows 1898 while catalogue metadata includes an earlier citation year 1858; the earlier year is used conservatively for India's posthumous-publication term. Acquire only the PDF, verify the exact SHA-1 and byte size, OCR PDF pages 4–124 with Tesseract Tamil, and keep machine OCR unreviewed/transient. No Wikisource transcription or third-party text is acquired or trained.") {
        errors.push(label + " Tamil scan lacks its exact Commons PDF/author/dual-jurisdiction legal evidence, posthumous publication dates, page range or SHA-1 integrity pins.");
      }
      for (const key of ["sourceUrl","rightsProofUrl","authorProofUrl","lawProofUrl","brazilLawProofUrl","expectedFileSha1","sourceScope"]) {
        if (!present(source[key])) errors.push(label + " missing Tamil scan provenance field " + key + ".");
      }
      if (!SHA1.test(source.expectedFileSha1 ?? "") || !Number.isSafeInteger(source.expectedFileBytes) || source.expectedFileBytes !== 6469148) {
        errors.push(label + " has invalid Tamil Commons PDF integrity pins.");
      }
    } else if (source?.sourceType === "commons-arabic-public-domain-scan") {
      const lebanon = source.sourceId === "commons-ar-qatf-alzuhur-1885";
      const spain = source.sourceId === "commons-ar-bughyat-al-multamis-1884";
      const commonValid = source.languageBase === "ar" && source.languageName === "Arabic" &&
        source.iso6393 === "ara" && source.locale === "ar" && present(source.title) &&
        present(source.titleLatin) && present(source.author) && present(source.sourceUrl) &&
        present(source.rightsProofUrl) && present(source.authorProofUrl) && present(source.lawProofUrl) &&
        present(source.sourceScope) && present(source.sourceVariety) && source.publicDomainVerified === true &&
        source.expectedFileSha1 === null && source.expectedFileBytes === null &&
        Number.isSafeInteger(source.expectedPageCount) && source.expectedPageCount > 0 &&
        Number.isSafeInteger(source.maxBytes) && source.maxBytes > 0 && source.maxBytes <= 40 * 1024 * 1024 &&
        Number.isSafeInteger(source.pdfPageRange?.from) && Number.isSafeInteger(source.pdfPageRange?.to) &&
        source.pdfPageRange.from >= 1 && source.pdfPageRange.to >= source.pdfPageRange.from &&
        source.pdfPageRange.to <= source.expectedPageCount && source.ocrLanguage === "ara" && source.ocrDpi === 150;
      if (!commonValid) {
        errors.push(label + " Arabic scan lacks common identity, PDF, Arabic OCR, rights or source-scope metadata.");
      } else if (lebanon) {
        if (source.author !== "Yuḥannā Abkāriyūs" || source.authorNative !== "يوحنا بن يعقوب أَبْكَارُيُوس الأرمني" ||
            source.authorBirthYear !== 1832 || source.authorDeathYear !== 1889 || source.publicationYear !== 1885 ||
            source.publicationPlace !== "Beirut, Ottoman Empire (present-day Lebanon)" || source.publicDomainFrom !== "1940-01-01" ||
            source.workLicense !== "Public domain in Lebanon" || source.rightsJurisdiction !== "Lebanon" ||
            source.expectedPageCount !== 728 || source.maxBytes !== 26214400 ||
            source.pdfPageRange?.from !== 31 || source.pdfPageRange?.to !== 191) {
          errors.push(label + " Lebanon Arabic scan differs from its exact Qatf al-zuhur source-country rights and page-range pins.");
        }
      } else if (spain) {
        const editors = [
          {author:"Codera Zaidin, Francisco",birthYear:1836,deathYear:1917,role:"editor",proofUrl:"https://www.wikidata.org/wiki/Q5865460"},
          {author:"Ribera, Julián",birthYear:1858,deathYear:1934,role:"editor",proofUrl:"https://www.wikidata.org/wiki/Q3780375"}
        ];
        if (source.title !== "Bughyat al-multamis" || source.titleNative !== "بغية الملتمس في تاريخ رجال أهل الأندلس" ||
            source.author !== "Dabb, Amad ibn Yahy" || source.authorProofIdentity !== "Ibn ʿAmīrah, Aḥmad ibn Yaḥyá" ||
            source.authorDeathYear !== 1203 || source.publicationYear !== 1884 ||
            source.publicationPlace !== "Madrid, Spain (added-title-page colophon; CiNii catalogue field shows [Madrid?])" ||
            source.publicDomainFrom !== "2015-01-01" || source.workLicense !== "Public domain in Spain" ||
            source.rightsJurisdiction !== "Spain" || source.creatorMetadataField !== "Editor" ||
            source.creatorDeathYear !== 1934 || source.expectedPageCount !== 672 || source.maxBytes !== 41943040 ||
            source.pdfPageRange?.from !== 1 || source.pdfPageRange?.to !== 672 ||
            source.editionProofUrl !== "https://ci.nii.ac.jp/ncid/BA27137076" ||
            source.spainTransitionalLawProofUrl !== "https://boe.es/buscar/act.php?id=BOE-A-1996-8930" ||
            JSON.stringify(source.additionalAuthorProofs) !== JSON.stringify(editors) ||
            source.additionalRightsEvidence?.jurisdiction !== "Brazil" ||
            source.additionalRightsEvidence?.article !== 41 || source.additionalRightsEvidence?.publicDomainFrom !== "2005-01-01") {
          errors.push(label + " Spain Arabic edition differs from its exact Madrid colophon, editor lives, Spanish transitional law or Brazilian Article 41 pins.");
        }
      } else {
        errors.push(label + " uses an unregistered Arabic Commons scan ID.");
      }
    } else if (source?.sourceType === "commons-vietnamese-public-domain-scan") {
      if (source.languageBase !== "vi" || source.languageName !== "Vietnamese" || source.iso6393 !== "vie" ||
          source.locale !== "vi" || source.title !== "Cổ nhân đàm luận" || source.author !== "Trần Trung Viên" ||
          source.publicationYear !== 1929 || source.authorDeathYear !== 1946 || source.publicDomainFrom !== "1997-01-01" ||
          source.workLicense !== "Public domain in Vietnam" || source.rightsJurisdiction !== "Vietnam" || source.publicDomainVerified !== true ||
          source.publicDomainProofBasis !== "Vietnam Law No. 50/2005/QH11 Article 27(2)(b), as amended by Law No. 36/2009/QH12: ordinary literary works are protected for the author's life and fifty years after death; Trần Trung Viên died in 1946; the term expired on 31 December 1996; public domain in Vietnam from 1997-01-01. The Commons scan identifies the original December 1929 National Library of Vietnam edition and marks the work public domain in Vietnam." ||
          source.sourceUrl !== "https://upload.wikimedia.org/wikipedia/commons/8/84/Conhandamluan.pdf" || source.rightsProofUrl !== "https://commons.wikimedia.org/wiki/File:Conhandamluan.pdf" ||
          source.authorProofUrl !== "https://vi.wikisource.org/wiki/T%C3%A1c_gia:Tr%E1%BA%A7n_Trung_Vi%C3%AAn" || source.lawProofUrl !== "https://www.wipo.int/wipolex/en/legislation/details/12011" ||
          source.expectedFileSha1 !== "b386e774482367f569540b43fc142a1f63d514a4" || source.expectedFileBytes !== 2868273 ||
          source.expectedPageCount !== 71 || source.maxBytes !== 4194304 || source.ocrLanguage !== "vie" || source.ocrDpi !== 150 ||
          source.pdfPageRange?.from !== 6 || source.pdfPageRange?.to !== 69 ||
          source.sourceVariety !== "Historical Vietnamese Quốc ngữ orthography (1929); pre-standard spelling and typography; preserve source forms and keep this evidence distinct from modern standardized Vietnamese." ||
          source.sourceScope !== "Original National Library of Vietnam scan of Cổ nhân đàm luận, published December 1929; OCR only PDF pages 6–69 (printed text body, excluding cover/title/contents and back matter); Tesseract Vietnamese OCR is unreviewed and transient; preserve historical orthography as a separate variety.") {
        errors.push(label + " Vietnamese scan lacks its exact Commons PDF pins, author/date, Vietnam Article 27 rights basis, OCR range or source-variety record.");
      }
      for (const key of ["sourceUrl","rightsProofUrl","authorProofUrl","lawProofUrl","expectedFileSha1","sourceScope"]) {
        if (!present(source[key])) errors.push(label + " missing Vietnamese scan provenance field " + key + ".");
      }
      if (!SHA1.test(source.expectedFileSha1 ?? "") || !Number.isSafeInteger(source.expectedFileBytes) || source.expectedFileBytes !== 2868273) {
        errors.push(label + " has invalid Vietnamese Commons PDF integrity pins.");
      }
    } else if (source?.sourceType === "commons-public-domain-scan") {
      if (!/^Public domain in /u.test(source.workLicense ?? "") || !present(source.rightsProofUrl) ||
          !present(source.sourceUrl) || !present(source.authorProofUrl) || !present(source.lawProofUrl) ||
          !Number.isInteger(source.authorDeathYear)) {
        errors.push(label + " public-domain scan lacks item-specific rights/provenance evidence.");
      }
    } else if (source?.sourceType === "macocu-parallel-sentence-tsv") {
      if (source.workLicense !== "CC0-1.0" || source.collectionLicense !== "CC0-1.0" ||
          source.cc0Verified !== true || source.rightsJurisdiction !== "Worldwide" ||
          !present(source.sourceRepo) || !present(source.sourceCommit) || !present(source.path) ||
          !present(source.sourceUrl) || !present(source.licenseProofUrl) ||
          source.licenseProofUrl !== source.sourceProofUrl || source.licenseProofUrl !== source.rightsProofUrl ||
          !/^[a-f0-9]{32}$/u.test(source.expectedMd5 ?? "") ||
          !Number.isSafeInteger(source.expectedEntries) || source.expectedEntries < 100_000 ||
          !Number.isSafeInteger(source.maxCompressedBytes) || source.maxCompressedBytes < 100_000_000 ||
          !Number.isSafeInteger(source.maxUncompressedBytes) || source.maxUncompressedBytes < source.maxCompressedBytes ||
          source.minimumBicleanerAiScore !== 0.85 ||
          source.bifixerRankingPolicy !== "positive-finite; higher-is-better; duplicate-resolution-only; not-a-normalized-probability" ||
          source.minimumBleualignScore !== 0.70 || source.maximumRecordsPerDomain !== 20 ||
          !/sentence-level TSV/iu.test(source.sourceScope ?? "")) {
        errors.push(label + " MaCoCu source lacks pinned CC0 provenance, checksum, bounded stream limits or strict privacy/quality scope.");
      }
    } else {
      errors.push(label + " uses an unsupported sourceType.");
    }
    // Operational quarantine is not a rights decision. This one record is
    // bound to the exact CC0 file checksum and parser policy that produced it.
    if (source?.sourceId === "macocu-uk-en-10") {
      const q = source.acquisitionQuarantine;
      let expectedLimit = null;
      try { expectedLimit = resolveRuntime30MaCoCuQuarantineLimit(source.expectedEntries); } catch {}
      const validQuarantine = q && typeof q === "object" &&
        q.schemaVersion === "runtime30-source-acquisition-quarantine/1" &&
        q.parserPolicyId === RUNTIME30_MACOCU_PARSER_POLICY_ID &&
        q.errorCode === "SOURCE_QUARANTINE_LIMIT_EXCEEDED" &&
        q.checksumVerified === true &&
        q.expectedMd5 === source.expectedMd5 && q.observedMd5 === source.expectedMd5 &&
        q.expectedEntries === source.expectedEntries &&
        q.dataRowsSeen === 2_516_300 && q.parsedRows === 2_509_892 &&
        q.malformedRowsQuarantined === 6_408 && q.maximumQuarantinedRows === expectedLimit &&
        q.dataRowsSeen === q.parsedRows + q.malformedRowsQuarantined &&
        q.malformedRowsQuarantined > q.maximumQuarantinedRows &&
        q.quotedLineBreaks === 43_929 && q.recordSeparatorsTotal === 2_516_301 &&
        q.blankPhysicalRowsSkipped === 0 &&
        q.reason === "The complete checksum-verified file version exceeds the pinned malformed-row ceiling." &&
        q.recheckWhen === "source-md5-or-parser-policy-changes";
      if (!validQuarantine) {
        errors.push(label + " has a MaCoCu preflight quarantine not bound to its exact checksum, parser policy and measured rejection.");
      }
    } else if (source?.acquisitionQuarantine !== undefined) {
      errors.push(label + " has an unregistered acquisition-quarantine record.");
    }
    for (const [key,value] of Object.entries(source ?? {})) {
      if (/^(text|rawText|content|corpusText|excerpt)$/iu.test(key) && typeof value === "string" && value.length > 0) {
        errors.push(label + " contains raw corpus text in the public registry.");
      }
    }
  }
  const unexpectedSourceIds = [...ids].filter(id => !AUTHORIZED_SOURCE_IDS.has(id));
  const missingAuthorizedSourceIds = [...AUTHORIZED_SOURCE_IDS].filter(id => !ids.has(id));
  if (registry.sources.length !== AUTHORIZATION_SNAPSHOT.authorizedSourceCount ||
      unexpectedSourceIds.length > 0 || missingAuthorizedSourceIds.length > 0) {
    errors.push("Registry source IDs do not exactly match the 267-item owner authorization snapshot (unexpected=" +
      unexpectedSourceIds.length + ", missing=" + missingAuthorizedSourceIds.length + ").");
  }
  const missingLanguages = RUNTIME30_BASE_LANGUAGES.filter(code => perLanguage[code] === 0);
  if (missingLanguages.length) errors.push("No authorized source registered for: " + missingLanguages.join(", ") + ".");
  if (registry.sources.length === 0) errors.push("Allowlist is empty.");
  const languagesBelowFourSources = RUNTIME30_BASE_LANGUAGES.filter(code => perLanguage[code] > 0 && perLanguage[code] < 4);
  if (languagesBelowFourSources.length) warnings.push("Low registered-source count (<4; not a quality score) for: " + languagesBelowFourSources.map(code => code + "=" + perLanguage[code]).join(", ") + ". Prioritize independently licensed corpus acquisition for these languages.");
  // MCM source-quality diagnostics are descriptive only: they do not revoke
  // owner authorization or silently discard a work. Keep rights eligibility
  // separate from editorial fitness and expose the exact affected source IDs.
  const mcmSources = registry.sources.filter(source =>
    source?.sourceType === "cc0-repository-file" &&
    source?.sourceRepo === "tideswellgroup/multilingual-classics-markdown"
  );
  const mcmWordCountSources = mcmSources.filter(source => Number.isSafeInteger(source.manifestWordCount) && source.manifestWordCount >= 0);
  const mcmVeryShortSources = mcmWordCountSources.filter(source => source.manifestWordCount < 500);
  const mcmShortSources = mcmWordCountSources.filter(source => source.manifestWordCount < 1500);
  const mcmQualityMarkerCounts = Object.create(null);
  const mcmQualityMarkers = [];
  for (const source of mcmSources) {
    const marker = present(source.textQuality) ? source.textQuality : "missing";
    mcmQualityMarkerCounts[marker] = (mcmQualityMarkerCounts[marker] ?? 0) + 1;
    if (marker !== "unspecified" && marker !== "missing") {
      mcmQualityMarkers.push(Object.freeze({
        sourceId: source.sourceId,
        languageBase: source.languageBase,
        manifestWordCount: Number.isSafeInteger(source.manifestWordCount) ? source.manifestWordCount : null,
        textQuality: marker,
      }));
    }
  }
  const mcmQualityDiagnostics = Object.freeze({
    sourceCount: mcmSources.length,
    wordCountMetadataSourceCount: mcmWordCountSources.length,
    missingWordCountMetadataSourceCount: mcmSources.length - mcmWordCountSources.length,
    below500WordCount: mcmVeryShortSources.length,
    below1500WordCount: mcmShortSources.length,
    qualityMarkerCounts: Object.freeze({ ...mcmQualityMarkerCounts }),
    explicitlyMarkedSources: Object.freeze(mcmQualityMarkers),
    below500WordSources: Object.freeze(mcmVeryShortSources.map(source => Object.freeze({
      sourceId: source.sourceId, languageBase: source.languageBase, manifestWordCount: source.manifestWordCount,
    }))),
    below1500WordSources: Object.freeze(mcmShortSources.map(source => Object.freeze({
      sourceId: source.sourceId, languageBase: source.languageBase, manifestWordCount: source.manifestWordCount,
    }))),
    thresholdsAreDiagnosticOnly: true,
    changesAuthorization: false,
  });
  if (mcmQualityMarkers.length) {
    warnings.push("MCM per-work editorial quality markers require separate review before treating all authorized texts as equally clean: " +
      mcmQualityMarkers.map(source => source.sourceId + "=" + source.textQuality).join(", ") + ".");
  }
  if (mcmVeryShortSources.length || mcmShortSources.length) {
    warnings.push("MCM manifest word-count diagnostics: " + mcmVeryShortSources.length + " works below 500 words and " +
      mcmShortSources.length + " below 1,500 words; thresholds are descriptive only and do not revoke authorization.");
  }
  if (mcmSources.length !== mcmWordCountSources.length) {
    warnings.push("MCM word-count metadata is incomplete for " + (mcmSources.length - mcmWordCountSources.length) +
      " authorized works; missing counts are not interpreted as zero.");
  }
  const sourceCount = registry.sources.length;
  const languageCount = RUNTIME30_BASE_LANGUAGES.length - missingLanguages.length;
  return Object.freeze({
    valid:errors.length === 0,
    errors:Object.freeze(errors),
    warnings:Object.freeze(warnings),
    sourceCount,
    languageCount,
    missingLanguages:Object.freeze(missingLanguages),
    languagesBelowFourSources:Object.freeze(languagesBelowFourSources),
    mcmQualityDiagnostics,
    perLanguage:Object.freeze(perLanguage),
  });
}

async function main() {
  const registryPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../data/external-corpus/authorized-literature-sources-v1.json");
  const registry = JSON.parse(await readFile(registryPath, "utf8"));
  const report = auditRuntime30AuthorizedRegistry(registry);
  process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  if (!report.valid) process.exitCode = 1;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { process.stderr.write(String(error?.stack ?? error) + "\n"); process.exitCode = 1; });
}
