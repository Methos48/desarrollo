/**
 * Safe, metadata-only selector for National Library of Norway (NBdigital)
 * public-domain text filenames. It never fetches or authorizes content.
 * The exact nob/nno ISO 639-3 distinction is preserved as nb-NO/nn-NO;
 * mixed, generic and undetermined language codes are excluded.
 */
const LANGUAGE_CODE_TARGETS=Object.freeze({
 nob:Object.freeze({languageBase:"no",locale:"nb-NO",variant:true}),
 nno:Object.freeze({languageBase:"no",locale:"nn-NO",variant:true}),
 eng:Object.freeze({languageBase:"en",locale:"en",variant:false}),
 dan:Object.freeze({languageBase:"da",locale:"da",variant:false}),
 deu:Object.freeze({languageBase:"de",locale:"de",variant:false}),
 ger:Object.freeze({languageBase:"de",locale:"de",variant:false}),
 swe:Object.freeze({languageBase:"sv",locale:"sv",variant:false}),
 fra:Object.freeze({languageBase:"fr",locale:"fr",variant:false}),
 fre:Object.freeze({languageBase:"fr",locale:"fr",variant:false}),
 nld:Object.freeze({languageBase:"nl",locale:"nl",variant:false}),
 dut:Object.freeze({languageBase:"nl",locale:"nl",variant:false}),
 ita:Object.freeze({languageBase:"it",locale:"it",variant:false}),
 rus:Object.freeze({languageBase:"ru",locale:"ru",variant:false}),
 ces:Object.freeze({languageBase:"cs",locale:"cs",variant:false}),
 cze:Object.freeze({languageBase:"cs",locale:"cs",variant:false}),
 ell:Object.freeze({languageBase:"el",locale:"el",variant:false}),
 gre:Object.freeze({languageBase:"el",locale:"el",variant:false}),
 spa:Object.freeze({languageBase:"es",locale:"es",variant:false}),
 pol:Object.freeze({languageBase:"pl",locale:"pl",variant:false}),
 ara:Object.freeze({languageBase:"ar",locale:"ar",variant:false}),
 por:Object.freeze({languageBase:"pt",locale:"pt",variant:false}),
 tur:Object.freeze({languageBase:"tr",locale:"tr",variant:false}),
 jpn:Object.freeze({languageBase:"ja",locale:"ja",variant:false}),
 kor:Object.freeze({languageBase:"ko",locale:"ko",variant:false}),
 ind:Object.freeze({languageBase:"id",locale:"id",variant:false}),
 vie:Object.freeze({languageBase:"vi",locale:"vi",variant:false}),
 tha:Object.freeze({languageBase:"th",locale:"th",variant:false}),
 tam:Object.freeze({languageBase:"ta",locale:"ta",variant:false}),
 hin:Object.freeze({languageBase:"hi",locale:"hi",variant:false}),
 ben:Object.freeze({languageBase:"bn",locale:"bn",variant:false}),
 urd:Object.freeze({languageBase:"ur",locale:"ur",variant:false}),
 fas:Object.freeze({languageBase:"fa",locale:"fa",variant:false}),
 per:Object.freeze({languageBase:"fa",locale:"fa",variant:false}),
 ukr:Object.freeze({languageBase:"uk",locale:"uk",variant:false}),
 ron:Object.freeze({languageBase:"ro",locale:"ro",variant:false}),
 rum:Object.freeze({languageBase:"ro",locale:"ro",variant:false}),
 zho:Object.freeze({languageBase:"zh",locale:"zh",variant:false}),
 heb:Object.freeze({languageBase:"he",locale:"he",variant:false})
});

export const RUNTIME30_NBDIGITAL_DEFAULT_MINIMUM_OCR_CONFIDENCE=0.95;

function invalid(reason){
 return Object.freeze({status:"invalid",reason});
}

/**
 * Parse one basename from the documented NBdigital convention:
 * digibok_<id>-<year>-<ISO639-3>-<OCR-thousandths>-<author>-<title>.<txt|html>
 * The title slug may contain further hyphens. ASCII author/title slugs are
 * not canonical Unicode metadata; HTML metadata is richer and needs a
 * separate verified parser if used.
 */
export function parseRuntime30NbdigitalFilename(filename){
 if(typeof filename!=="string"||filename.length===0||
    filename.includes("/")||filename.includes("\\")||
    filename==="."||filename===".."||filename.includes("\0")){
  return invalid("INVALID_BASENAME");
 }
 const match=/^digibok_(\d{10,20})-(\d{4})-([a-z]{3})-(\d{1,4})-(.*)\.(txt|html)$/u.exec(filename);
 if(!match)return invalid("FILENAME_SCHEMA_MISMATCH");
 const [,identifier,yearText,languageCode,ocrText,authorAndTitle,extension]=match;
 const publicationYear=Number(yearText);
 const ocrThousandths=Number(ocrText);
 if(publicationYear<1000||publicationYear>2100)return invalid("PUBLICATION_YEAR_OUT_OF_RANGE");
 if(!Number.isSafeInteger(ocrThousandths)||ocrThousandths<0||ocrThousandths>1000){
  return invalid("OCR_CONFIDENCE_OUT_OF_RANGE");
 }
 const titleSeparator=authorAndTitle.indexOf("-");
 const authorSlug=titleSeparator<0?"":authorAndTitle.slice(0,titleSeparator);
 const titleSlug=titleSeparator<0?authorAndTitle:authorAndTitle.slice(titleSeparator+1);
 if(titleSlug.length===0)return invalid("TITLE_SLUG_MISSING");
 const language=LANGUAGE_CODE_TARGETS[languageCode];
 if(!language){
  return Object.freeze({
   status:"excluded",reason:"LANGUAGE_CODE_NOT_EXACT_RUNTIME30_TARGET",
   identifier,publicationYear,languageCode,ocrThousandths,
   ocrConfidence:ocrThousandths/1000,extension
  });
 }
 return Object.freeze({
  status:"parsed",identifier,publicationYear,languageCode,
  languageBase:language.languageBase,locale:language.locale,
  exactRegionalVariant:language.variant,ocrThousandths,
  ocrConfidence:ocrThousandths/1000,authorSlug,titleSlug,extension,
  sourceUrn:"https://urn.nb.no/URN:NBN:no-nb_digibok_"+identifier
 });
}

/**
 * Apply an OCR floor. A passing filename remains candidate-only: no bytes,
 * rights, per-file hashes or text-quality audit are verified by this selector.
 */
export function selectRuntime30NbdigitalFilename(filename,{
 minimumOcrConfidence=RUNTIME30_NBDIGITAL_DEFAULT_MINIMUM_OCR_CONFIDENCE
}={}){
 if(!Number.isFinite(minimumOcrConfidence)||minimumOcrConfidence<0||minimumOcrConfidence>1){
  throw new RangeError("minimumOcrConfidence must be a finite number from 0 to 1.");
 }
 const parsed=parseRuntime30NbdigitalFilename(filename);
 if(parsed.status!=="parsed")return parsed;
 if(parsed.ocrConfidence<minimumOcrConfidence){
  return Object.freeze({...parsed,status:"excluded",reason:"OCR_CONFIDENCE_BELOW_MINIMUM",minimumOcrConfidence});
 }
 return Object.freeze({
  ...parsed,status:"candidate-for-item-review",minimumOcrConfidence,
  acquisitionAuthorized:false,trainingAuthorized:false,sha256Verified:false,
  requiresItemRightsAndQualityReview:true
 });
}
