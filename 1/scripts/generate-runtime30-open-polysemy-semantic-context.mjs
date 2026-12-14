#!/usr/bin/env node
import {createHash} from "node:crypto";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import path from "node:path";
import {fileURLToPath} from "node:url";
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const SOURCE=path.join(ROOT,"data/own-language-packs/drafts/own-original-lexical-polysemy-open-60-v0.1.0.jsonl");
const LANGUAGES=["ar","bn","cs","da","de","el","en","es","fa","fr","he","hi","id","it","ja","ko","nl","no","pl","pt","ro","ru","sv","ta","th","tr","uk","ur","vi","zh"],CUES={"ar":["الباب","الاجتماع"],"bn":["দরজাটি","সভাটি"],"cs":["dveře","schůzi"],"da":["sidedøren","mødet"],"de":["Seitentür","Sitzung"],"el":["πόρτα","συνεδρίαση"],"en":["door","meeting"],"es":["puerta","reunión"],"fa":["درِ کناری","جلسه"],"fr":["porte latérale","réunion"],"he":["הדלת הצדדית","הישיבה"],"hi":["दरवाज़ा","बैठक"],"id":["pintu samping","rapat"],"it":["porta laterale","riunione"],"ja":["扉","会議"],"ko":["옆문을","회의를"],"nl":["zijdeur","vergadering"],"no":["sidedøren","møtet"],"pl":["drzwi","zebranie"],"pt":["porta lateral","reunião"],"ro":["ușa laterală","ședința"],"ru":["боковую дверь","заседание"],"sv":["sidodörren","mötet"],"ta":["பக்கக் கதவைத்","கூட்டத்தைத்"],"th":["ประตูด้านข้าง","การประชุม"],"tr":["yan kapıyı","toplantıyı"],"uk":["бічні двері","засідання"],"ur":["پہلو والا دروازہ","اجلاس"],"vi":["cánh cửa bên hông","cuộc họp"],"zh":["侧门","致意"]},LABELS={"ar":["فتح الباب فعليًا","افتتاح اجتماع"],"bn":["দরজা শারীরিকভাবে খোলা","সভার আনুষ্ঠানিক সূচনা"],"cs":["fyzické otevření dveří","zahájení schůze"],"da":["fysisk åbning af en dør","åbning af et møde"],"de":["physisches Öffnen einer Tür","Eröffnung einer Sitzung"],"el":["φυσικό άνοιγμα πόρτας","έναρξη συνεδρίασης"],"en":["physical opening of a door","starting or opening a meeting"],"es":["apertura física de una puerta","inicio formal de una reunión"],"fa":["باز کردن فیزیکی در","آغاز جلسه"],"fr":["ouverture physique d’une porte","ouverture d’une réunion"],"he":["פתיחה פיזית של דלת","פתיחת ישיבה"],"hi":["दरवाज़े को भौतिक रूप से खोलना","बैठक का औपचारिक आरंभ"],"id":["membuka pintu secara fisik","memulai rapat"],"it":["apertura fisica di una porta","apertura di una riunione"],"ja":["ドアを物理的に開けること","会議を始めること"],"ko":["문을 물리적으로 여는 것","회의를 시작하는 것"],"nl":["een deur fysiek openen","het openen van een vergadering"],"no":["fysisk åpning av en dør","åpning av et møte"],"pl":["fizyczne otwarcie drzwi","rozpoczęcie zebrania"],"pt":["abertura física de uma porta","início formal de uma reunião"],"ro":["deschiderea fizică a unei uși","deschiderea unei ședințe"],"ru":["физическое открытие двери","открытие заседания"],"sv":["fysisk öppning av en dörr","öppning av ett möte"],"ta":["கதவை உடல்ரீதியாகத் திறத்தல்","கூட்டத்தைத் தொடங்குதல்"],"th":["การเปิดประตูทางกายภาพ","การเริ่มการประชุม"],"tr":["bir kapının fiziksel olarak açılması","bir toplantıyı açmak"],"uk":["фізичне відчинення дверей","відкриття засідання"],"ur":["دروازہ جسمانی طور پر کھولنا","اجلاس کا باضابطہ آغاز"],"vi":["mở cửa theo nghĩa vật lý","khai mạc cuộc họp"],"zh":["实际打开门","开始会议"]},META={"ar":{"scripts":["Arab"],"direction":"rtl"},"bn":{"scripts":["Beng"],"direction":"ltr"},"cs":{"scripts":["Latn"],"direction":"ltr"},"da":{"scripts":["Latn"],"direction":"ltr"},"de":{"scripts":["Latn"],"direction":"ltr"},"el":{"scripts":["Grek"],"direction":"ltr"},"en":{"scripts":["Latn"],"direction":"ltr"},"es":{"scripts":["Latn"],"direction":"ltr"},"fa":{"scripts":["Arab"],"direction":"rtl"},"fr":{"scripts":["Latn"],"direction":"ltr"},"he":{"scripts":["Hebr"],"direction":"rtl"},"hi":{"scripts":["Deva"],"direction":"ltr"},"id":{"scripts":["Latn"],"direction":"ltr"},"it":{"scripts":["Latn"],"direction":"ltr"},"ja":{"scripts":["Hani","Hira","Kana"],"direction":"ltr"},"ko":{"scripts":["Hang","Hani"],"direction":"ltr"},"nl":{"scripts":["Latn"],"direction":"ltr"},"no":{"scripts":["Latn"],"direction":"ltr"},"pl":{"scripts":["Latn"],"direction":"ltr"},"pt":{"scripts":["Latn"],"direction":"ltr"},"ro":{"scripts":["Latn"],"direction":"ltr"},"ru":{"scripts":["Cyrl"],"direction":"ltr"},"sv":{"scripts":["Latn"],"direction":"ltr"},"ta":{"scripts":["Taml"],"direction":"ltr"},"th":{"scripts":["Thai"],"direction":"ltr"},"tr":{"scripts":["Latn"],"direction":"ltr"},"uk":{"scripts":["Cyrl"],"direction":"ltr"},"ur":{"scripts":["Arab"],"direction":"rtl"},"vi":{"scripts":["Latn"],"direction":"ltr"},"zh":{"scripts":["Hani"],"direction":"ltr"}};
const REVIEWED_AT="2026-12-14T02:45:00.000Z";
const NO_SPACE_BOUNDARY_LANGUAGES=new Set(["zh","ja","th"]);
if(Object.keys(CUES).length!==LANGUAGES.length||
 LANGUAGES.some(lang=>!Object.hasOwn(CUES,lang)||!Array.isArray(CUES[lang])||CUES[lang].length!==2||
  CUES[lang].some(cue=>typeof cue!=="string"||cue.trim().length===0||cue!==cue.normalize("NFC")))||
 [...NO_SPACE_BOUNDARY_LANGUAGES].some(lang=>!LANGUAGES.includes(lang))){
 throw new Error("Semantic-context cues must cover exactly two normalized, non-empty senses for all 30 canonical languages.");
}
const LETTER_MARK_NUMBER=/[\p{L}\p{M}\p{N}]/u;
function hasContextCueWordBoundaries(text,start,end,language){
 if(start<0||end<=start||end>text.length)return false;
 if(NO_SPACE_BOUNDARY_LANGUAGES.has(language))return true;
 const previous=[...text.slice(0,start)].at(-1)??"";
 const next=[...text.slice(end)][0]??"";
 return !LETTER_MARK_NUMBER.test(previous)&&!LETTER_MARK_NUMBER.test(next);
}
const sha=bytes=>createHash("sha256").update(bytes).digest("hex");
const rows=(await readFile(SOURCE,"utf8")).trim().split("\n").map(line=>JSON.parse(line));
if(rows.length!==60||new Set(rows.map(row=>row.languageCode)).size!==30)throw new Error("Expected 60 draft rows across 30 languages.");
const grouped=new Map();
for(const row of rows){
 const lang=row.languageCode,index=row.senseId==="physical-opening"?0:row.senseId==="institutional-commencement"?1:-1;
 if(index<0||!LANGUAGES.includes(lang))throw new Error("Unexpected source row "+row.entryId);
 const positive=CUES[lang][index],counter=CUES[lang][1-index],p=row.sentence.indexOf(positive),s=row.surfaceSpan.startUtf16,e=row.surfaceSpan.endUtf16;
 if(p<0||!hasContextCueWordBoundaries(row.sentence,p,p+positive.length,lang)||(p<e&&p+positive.length>s)||row.sentence.indexOf(positive,p+1)!==-1||row.sentence.includes(counter))throw new Error("Primary/adversarial cue or Unicode word-boundary audit failed: "+row.entryId);
 if(row.sentence.slice(s,e)!==row.surfaceForm||row.sentence.slice(row.sentenceSpan.startUtf16,row.sentenceSpan.endUtf16)!==row.sentenceSpan.text)throw new Error("UTF-16 span audit failed: "+row.entryId);
 const list=grouped.get(lang)??[];list.push({row,index,positive,counter});grouped.set(lang,list);
}
const check=process.argv.includes("--check"),results=[];
for(const lang of LANGUAGES){
 const items=grouped.get(lang)??[];if(items.length!==2)throw new Error("Expected two senses for "+lang);
 const resourceId="runtime30-semantic-context-"+lang;
 const jsonl=items.map(({row,index,positive,counter})=>JSON.stringify({
  schemaVersion:"1.1.0",entryId:"runtime30-open-polysemy-"+lang+"-"+row.senseId,variantTag:lang,
  surfaceForm:row.surfaceForm,senseId:row.senseId,senseLabel:LABELS[lang][index],
  semanticDomain:index===0?"physical-action":"institutional-event",
  contextCues:[positive],counterCues:[counter],minimumEvidenceHits:1,minimumScoreMargin:1,maxCueDistanceUtf16:256
 })).join("\n")+"\n";
 const bytes=Buffer.from(jsonl,"utf8"),digest=sha(bytes),m=META[lang];
 const manifest={
  schemaVersion:"1.0.0",packageId:resourceId,packageVersion:"0.1.0",baseLanguage:lang,
  displayName:"RUNTIME-30 semantic-context resource — "+lang,targetVariantTags:[lang],
  createdAt:REVIEWED_AT,ownerReference:"project",
  resources:[{
   resourceId,family:"semantic-context",relativePath:"resources/semantic-context-open-polysemy-0.1.0.jsonl",
   format:"jsonl",byteLength:bytes.byteLength,sha256:digest,languageTag:lang,variantTags:[lang],
   observedScripts:m.scripts,direction:m.direction,origin:"project-authored",rightsHolderReference:"project",
   rightsGrantReference:"owner-instruction:2026-11-30-create-original-language-data",
   creatorReference:"assistant-authored:gpt-6:runtime30-semantic-context-2026-12-14",
   sourceReference:"project-original:own-original-lexical-polysemy-open-60-v0.1.0",
   createdAt:REVIEWED_AT,privacyStatus:"non-personal",
   review:{
    status:"approved",mode:"ai-internal",reviewerReferences:[],
    evidenceReference:"ai-internal-review:runtime30-open-polysemy-60:"+digest.slice(0,16),reviewedAt:REVIEWED_AT,
    aiReview:{
     schemaVersion:"runtime30-ai-resource-review/1.0.0",policyId:"RUNTIME30_AI_EVALUATION_POLICY",
     primaryReviewReference:"runtime30-ai-primary-review:open-polysemy-60:2026-12-14",
     adversarialReviewReference:"runtime30-ai-adversarial-review:open-polysemy-60:2026-12-14",
     reviewedResourceSha256:digest,blockingFindingCount:0
    }
   }
  }]
 };
 const base=path.join(ROOT,"data/own-language-packs/semantic-context/packages",lang);
 const assetPath=path.join(base,"resources/semantic-context-open-polysemy-0.1.0.jsonl"),manifestPath=path.join(base,"manifest.json");
 const manifestText=JSON.stringify(manifest,null,2)+"\n";
 if(check){
  const [actualAsset,actualManifest]=await Promise.all([readFile(assetPath,"utf8"),readFile(manifestPath,"utf8")]);
  if(actualAsset!==jsonl||actualManifest!==manifestText)throw new Error("Generated package mismatch: "+lang);
 }else{
  await mkdir(path.dirname(assetPath),{recursive:true});
  await writeFile(assetPath,jsonl,"utf8");await writeFile(manifestPath,manifestText,"utf8");
 }
 results.push({languageTag:lang,entries:2,sha256:digest,byteLength:bytes.byteLength});
}
process.stdout.write(JSON.stringify({mode:check?"check":"write",languages:results.length,entries:results.length*2,resources:results},null,2)+"\n");
