/**
 * RUNTIME-30 — source-anchored discourse cue candidates for narrative graphs.
 * Only explicit, locale-listed connectives are considered. Every edge remains
 * a candidate and cites the exact connective span; no event is promoted to fact.
 */
import type { NarrativeEvent, NarrativeRelation } from "./runtime30-narrative-state.js";

export const RUNTIME30_NARRATIVE_DISCOURSE_CUE_SCHEMA =
  "runtime30-narrative-discourse-cues/1.0.0" as const;

type CueKind = "before" | "causes";
type Direction = "left-to-right" | "right-to-left";
type CueSpec = readonly [phrase:string, kind:CueKind, direction:Direction];

/** Hand-authored explicit cue forms. Unlisted/ambiguous forms abstain. */
const RAW_CUES: Readonly<Record<string, readonly CueSpec[]>> = Object.freeze({
  en:[["because","causes","right-to-left"],["as a result","causes","left-to-right"],["therefore","causes","left-to-right"],["before","before","left-to-right"],["after","before","right-to-left"],["then","before","left-to-right"]],
  zh:[["因为","causes","right-to-left"],["因此","causes","left-to-right"],["所以","causes","left-to-right"],["之前","before","right-to-left"],["之后","before","left-to-right"],["然后","before","left-to-right"]],
  es:[["porque","causes","right-to-left"],["por lo tanto","causes","left-to-right"],["por consiguiente","causes","left-to-right"],["antes de","before","left-to-right"],["después de","before","right-to-left"],["luego","before","left-to-right"]],
  fr:[["parce que","causes","right-to-left"],["par conséquent","causes","left-to-right"],["donc","causes","left-to-right"],["avant","before","left-to-right"],["après","before","right-to-left"],["ensuite","before","left-to-right"]],
  de:[["weil","causes","right-to-left"],["deshalb","causes","left-to-right"],["folglich","causes","left-to-right"],["bevor","before","left-to-right"],["nachdem","before","right-to-left"],["danach","before","left-to-right"]],
  ru:[["потому что","causes","right-to-left"],["поэтому","causes","left-to-right"],["следовательно","causes","left-to-right"],["до того как","before","left-to-right"],["после того как","before","right-to-left"],["затем","before","left-to-right"]],
  ja:[["なぜなら","causes","right-to-left"],["そのため","causes","left-to-right"],["だから","causes","left-to-right"],["前に","before","right-to-left"],["後で","before","left-to-right"],["その後","before","left-to-right"]],
  pt:[["porque","causes","right-to-left"],["portanto","causes","left-to-right"],["por isso","causes","left-to-right"],["antes de","before","left-to-right"],["depois de","before","right-to-left"],["então","before","left-to-right"]],
  it:[["perché","causes","right-to-left"],["quindi","causes","left-to-right"],["perciò","causes","left-to-right"],["prima di","before","left-to-right"],["dopo","before","right-to-left"],["poi","before","left-to-right"]],
  ar:[["لأن","causes","right-to-left"],["لذلك","causes","left-to-right"],["قبل","before","left-to-right"],["بعد ذلك","before","left-to-right"],["ثم","before","left-to-right"]],
  ko:[["왜냐하면","causes","right-to-left"],["따라서","causes","left-to-right"],["그래서","causes","left-to-right"],["전에","before","right-to-left"],["후에","before","left-to-right"],["그 후","before","left-to-right"]],
  nl:[["omdat","causes","right-to-left"],["daarom","causes","left-to-right"],["dus","causes","left-to-right"],["voordat","before","left-to-right"],["nadat","before","right-to-left"],["daarna","before","left-to-right"]],
  hi:[["क्योंकि","causes","right-to-left"],["इसलिए","causes","left-to-right"],["से पहले","before","right-to-left"],["के बाद","before","left-to-right"],["फिर","before","left-to-right"]],
  bn:[["কারণ","causes","right-to-left"],["তাই","causes","left-to-right"],["আগে","before","left-to-right"],["পরে","before","right-to-left"],["তারপর","before","left-to-right"]],
  ur:[["کیونکہ","causes","right-to-left"],["اس لیے","causes","left-to-right"],["پہلے","before","left-to-right"],["کے بعد","before","left-to-right"],["پھر","before","left-to-right"]],
  tr:[["çünkü","causes","right-to-left"],["bu nedenle","causes","left-to-right"],["dolayısıyla","causes","left-to-right"],["önce","before","right-to-left"],["sonra","before","left-to-right"],["ardından","before","left-to-right"]],
  pl:[["ponieważ","causes","right-to-left"],["dlatego","causes","left-to-right"],["zanim","before","left-to-right"],["po","before","right-to-left"],["potem","before","left-to-right"]],
  sv:[["eftersom","causes","right-to-left"],["därför","causes","left-to-right"],["innan","before","left-to-right"],["efter","before","right-to-left"],["därefter","before","left-to-right"]],
  fa:[["چون","causes","right-to-left"],["زیرا","causes","right-to-left"],["بنابراین","causes","left-to-right"],["قبل از","before","left-to-right"],["پس از","before","right-to-left"],["سپس","before","left-to-right"]],
  id:[["karena","causes","right-to-left"],["oleh karena itu","causes","left-to-right"],["sehingga","causes","left-to-right"],["sebelum","before","left-to-right"],["setelah","before","right-to-left"],["kemudian","before","left-to-right"]],
  vi:[["vì","causes","right-to-left"],["do đó","causes","left-to-right"],["vì vậy","causes","left-to-right"],["trước khi","before","left-to-right"],["sau khi","before","right-to-left"],["rồi","before","left-to-right"]],
  el:[["επειδή","causes","right-to-left"],["επομένως","causes","left-to-right"],["γι' αυτό","causes","left-to-right"],["πριν","before","left-to-right"],["αφού","before","right-to-left"],["τότε","before","left-to-right"]],
  he:[["כי","causes","right-to-left"],["לכן","causes","left-to-right"],["לפני","before","left-to-right"],["אחרי","before","right-to-left"],["ואז","before","left-to-right"]],
  uk:[["тому що","causes","right-to-left"],["тому","causes","left-to-right"],["перед тим як","before","left-to-right"],["після того як","before","right-to-left"],["потім","before","left-to-right"]],
  ro:[["pentru că","causes","right-to-left"],["deoarece","causes","right-to-left"],["prin urmare","causes","left-to-right"],["înainte de","before","left-to-right"],["după","before","right-to-left"],["apoi","before","left-to-right"]],
  cs:[["protože","causes","right-to-left"],["proto","causes","left-to-right"],["před","before","left-to-right"],["poté","before","left-to-right"],["potom","before","left-to-right"]],
  th:[["เพราะ","causes","right-to-left"],["ดังนั้น","causes","left-to-right"],["ก่อน","before","left-to-right"],["หลัง","before","right-to-left"],["แล้ว","before","left-to-right"]],
  da:[["fordi","causes","right-to-left"],["derfor","causes","left-to-right"],["før","before","left-to-right"],["efter","before","right-to-left"],["derefter","before","left-to-right"]],
  no:[["fordi","causes","right-to-left"],["derfor","causes","left-to-right"],["før","before","left-to-right"],["etter","before","right-to-left"],["deretter","before","left-to-right"]],
  ta:[["ஏனெனில்","causes","right-to-left"],["எனவே","causes","left-to-right"],["முன்பு","before","left-to-right"],["பிறகு","before","right-to-left"],["பின்னர்","before","left-to-right"]]
});

interface PredicatePosition {
  readonly event: NarrativeEvent;
  readonly start: number;
  readonly end: number;
}

function escapeRegex(value: string): string {
  const special = new Set(["\\", "^", "$", ".", "|", "?", "*", "+", "(", ")", "[", "]", "{", "}", "/"]);
  return [...value].map(character => special.has(character) ? "\\" + character : character).join("");
}

// Chinese, Japanese and Thai do not normally separate words with spaces.
 // Their explicitly listed connectives are matched inside continuous script text;
 // the source-anchored predicate pair still constrains attachment.
const NO_INTERWORD_SPACE_LANGUAGES = new Set(["zh", "ja", "th"]);

function cuePattern(phrase: string, languageBase: string): RegExp {
  const body = phrase.trim().split(/\s+/u).map(escapeRegex).join("\\s+");
  if (NO_INTERWORD_SPACE_LANGUAGES.has(languageBase)) {
    return new RegExp(body, "giu");
  }
  return new RegExp(
    "(?<![\\p{L}\\p{M}\\p{N}])" + body + "(?![\\p{L}\\p{M}\\p{N}])",
    "giu"
  );
}

function predicatePositions(text: string, events: readonly NarrativeEvent[]): PredicatePosition[] {
  const result: PredicatePosition[] = [];
  for (const event of events) {
    if (event.status === "disputed" || event.status === "unknown") continue;
    const matches = event.evidence.filter(item =>
      item.quote === event.predicate &&
      Number.isSafeInteger(item.startUtf16) &&
      Number.isSafeInteger(item.endUtf16) &&
      item.startUtf16 >= 0 &&
      item.endUtf16 > item.startUtf16 &&
      item.endUtf16 <= text.length &&
      text.slice(item.startUtf16, item.endUtf16) === item.quote
    );
    // A repeated or multiply-attested predicate span is not disambiguated here.
    if (matches.length === 1) {
      result.push({event,start:matches[0]!.startUtf16,end:matches[0]!.endUtf16});
    }
  }
  return result;
}


function hasNominalComplementForCausalCue(
  text: string,
  cueEnd: number,
  languageBase: string,
  phrase: string
): boolean {
  // "because of [noun phrase]" is not the same construction as
  // "because [finite clause]". The next predicate is not a safe causal target.
  return languageBase === "en" && phrase === "because" &&
    /^\s+of\b/iu.test(text.slice(cueEnd));
}

function crossesSentenceBoundary(text: string, start: number, end: number): boolean {
  if (end <= start) return false;
  return /[.!?。！？;；؛\n\r]/u.test(text.slice(start, end));
}

/**
 * Temporal prepositions such as "before/after" can take a noun phrase.
 * If a comma/semicolon closes that phrase before the next predicate, that
 * predicate may belong to a separate coordinated clause, not the temporal
 * complement. Without syntax-level attachment evidence, abstain.
 */
function crossesTemporalNominalComplementBoundary(
  text: string,
  cueEnd: number,
  rightPredicateStart: number,
  kind: CueKind
): boolean {
  return kind === "before" && rightPredicateStart > cueEnd &&
    /[,;—–]/u.test(text.slice(cueEnd, rightPredicateStart));
}

function nearestLeft(items: readonly PredicatePosition[], cueStart: number): readonly PredicatePosition[] {
  let low=0,high=items.length;
  while(low<high){
    const middle=(low+high)>>>1;
    if(items[middle]!.end<=cueStart)low=middle+1;
    else high=middle;
  }
  if(low===0)return [];
  const end=items[low-1]!.end;
  let start=low-1;
  while(start>0&&items[start-1]!.end===end)start--;
  return items.slice(start,low);
}

function nearestRight(items: readonly PredicatePosition[], cueEnd: number): readonly PredicatePosition[] {
  let low=0,high=items.length;
  while(low<high){
    const middle=(low+high)>>>1;
    if(items[middle]!.start<cueEnd)low=middle+1;
    else high=middle;
  }
  if(low>=items.length)return [];
  const start=items[low]!.start;
  let end=low+1;
  while(end<items.length&&items[end]!.start===start)end++;
  return items.slice(low,end);
}

export function inferRuntime30NarrativeDiscourseCueRelations(
  text: string,
  languageTag: string,
  events: readonly NarrativeEvent[],
  existingRelations: readonly NarrativeRelation[] = []
): readonly NarrativeRelation[] {
  if(typeof text!=="string"||typeof languageTag!=="string"||!languageTag.trim()||
     !Array.isArray(events)||!Array.isArray(existingRelations)){
    throw new TypeError("Narrative discourse-cue inference requires text, a language tag and graph arrays.");
  }
  const languageBase=languageTag.split("-")[0]!.toLowerCase();
  const cues=RAW_CUES[languageBase];
  if(!cues||events.length<2||text.length===0)return Object.freeze([]);
  const positions=predicatePositions(text,events);
  if(positions.length<2)return Object.freeze([]);
  const byEnd=[...positions].sort((a,b)=>a.end-b.end||a.start-b.start||a.event.id.localeCompare(b.event.id));
  const byStart=[...positions].sort((a,b)=>a.start-b.start||a.end-b.end||a.event.id.localeCompare(b.event.id));
  const existing=new Set(existingRelations.map(item=>item.kind+"|"+item.from+"|"+item.to));
  const emitted=new Set<string>();
  const output:NarrativeRelation[]=[];
  const ordered=[...cues].sort((a,b)=>b[0].length-a[0].length||a[0].localeCompare(b[0]));
  let matchCount=0;
  for(let cueIndex=0;cueIndex<ordered.length;cueIndex++){
    const [phrase,kind,direction]=ordered[cueIndex]!;
    const pattern=cuePattern(phrase,languageBase);
    let match:RegExpExecArray|null;
    while((match=pattern.exec(text))!==null){
      if(++matchCount>1024)break;
      const cueStart=match.index,cueEnd=cueStart+match[0].length;
      if(hasNominalComplementForCausalCue(text,cueEnd,languageBase,phrase))continue;
      const left=nearestLeft(byEnd,cueStart),right=nearestRight(byStart,cueEnd);
      // Tied nearest events indicate an ambiguous attachment; abstain.
      if(left.length!==1||right.length!==1)continue;
      const leftPosition=left[0]!,rightPosition=right[0]!;
      // Never connect predicates across a sentence boundary. A connective at
      // the start of a new sentence cannot attach to an event from the prior one.
      if(crossesSentenceBoundary(text,leftPosition.end,cueStart)||
         crossesSentenceBoundary(text,cueEnd,rightPosition.start))continue;
      if(crossesTemporalNominalComplementBoundary(text,cueEnd,rightPosition.start,kind))continue;
      const leftEvent=leftPosition.event,rightEvent=rightPosition.event;
      if(leftEvent.id===rightEvent.id)continue;
      const from=direction==="left-to-right"?leftEvent.id:rightEvent.id;
      const to=direction==="left-to-right"?rightEvent.id:leftEvent.id;
      const key=kind+"|"+from+"|"+to;
      if(existing.has(key)||emitted.has(key))continue;
      const cueId="cue-"+cueIndex;
      output.push(Object.freeze({
        id:"discourse-cue:"+cueStart+":"+cueId,
        from,to,kind,status:"candidate",
        evidence:Object.freeze([Object.freeze({
          startUtf16:cueStart,endUtf16:cueEnd,quote:match[0],
          evidenceId:"narrative-discourse-cue:"+languageTag+":"+cueId+":"+cueStart,
          engine:"project-owned",
          provenance:Object.freeze([
            RUNTIME30_NARRATIVE_DISCOURSE_CUE_SCHEMA,
            "language:"+languageTag,
            "connective:"+cueId
          ])
        })])
      }));
      emitted.add(key);
    }
    if(matchCount>1024)break;
  }
  return Object.freeze(output);
}
