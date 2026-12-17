import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {lstat,readFile,realpath} from "node:fs/promises";
import {dirname,relative,resolve,isAbsolute} from "node:path";
import {fileURLToPath} from "node:url";
import {validateLanguageDataPackageManifest} from "../dist/language-data-package.js";
import {processLanguageDocumentWithApprovedLexiconPackages} from "../dist/index.js";
import {validateLanguageLexiconJsonl,validateLanguageLexiconCollection} from "../dist/language-lexicon-jsonl.js";

const AREA_ROOT=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const DATA_ROOT=resolve(AREA_ROOT,"data/own-language-packs");
const LANGUAGES=["en","zh","es","fr","de","ru","ja","pt","it","ar","ko","nl","hi","bn","ur","tr","pl","sv","fa","id","vi","el","he","uk","ro","cs","th","da","no","ta"];
const AI_REVIEWED_LANGUAGES=new Set(LANGUAGES);
const RUNTIME30_SAMPLES=Object.freeze({
 en:"house water tree river book",
 zh:"家 水 树 河流 书",
 es:"casa agua árbol río libro",
 fr:"maison eau arbre rivière livre",
 de:"Haus Wasser Baum Fluss Buch",
 ru:"дом вода дерево река книга",
 ja:"いえ みず 木 川 本",
 pt:"casa água árvore rio livro",
 it:"casa acqua albero fiume libro",
 ar:"منزل ماء شجرة نهر كتاب",
 ko:"집 물 나무 강 책",
 nl:"huis water boom rivier boek",
 hi:"घर पानी पेड़ नदी किताब",
 bn:"বাড়ি পানি গাছ নদী বই",
 ur:"گھر پانی درخت دریا کتاب",
 tr:"ev su ağaç nehir kitap",
 pl:"dom woda drzewo rzeka książka",
 sv:"hem vatten träd flod bok",
 fa:"خانه آب درخت رودخانه کتاب",
 id:"rumah air pohon sungai buku",
 vi:"nhà nước cây sông sách",
 el:"σπίτι νερό δέντρο ποτάμι βιβλίο",
 he:"בית מים עץ נהר ספר",
 uk:"дім вода дерево річка книга",
 ro:"casă apă copac râu carte",
 cs:"dům voda strom řeka kniha",
 th:"บ้าน น้ำ ต้นไม้ แม่น้ำ หนังสือ",
 da:"hjem vand træ flod bog",
 no:"hjem vann tre elv bok",
 ta:"வீடு நீர் மரம் ஆறு புத்தகம்"
});
function inside(root,path){const rel=relative(root,path);return rel!==""&&rel!==".."&&!rel.startsWith(".."+"/")&&!isAbsolute(rel);}

test("valida los 30 paquetes y carga los 30 léxicos base con atestaciones IA vinculadas por SHA-256",async()=>{
 const registry=JSON.parse(await readFile(resolve(DATA_ROOT,"registry.json"),"utf8"));
 assert.equal(registry.registryId,"OWN-LANGUAGE-PACKS-30");
 assert.equal(registry.requiredLanguageCount,30);
 assert.equal(registry.packages.length,30);
 assert.deepEqual(registry.packages.map(x=>x.baseLanguage),LANGUAGES);
 let packageCount=0,resourceCount=0,entryCount=0,pendingResourceCount=0,approvedResourceCount=0,approvedEntryCount=0,runtimePackageCount=0;
 for(const item of registry.packages){
  const manifestPath=resolve(DATA_ROOT,item.manifestPath);
  assert.ok(inside(DATA_ROOT,manifestPath));
  const manifest=JSON.parse(await readFile(manifestPath,"utf8"));
  const validation=validateLanguageDataPackageManifest(manifest);
  assert.equal(validation.status,"valid","manifest "+item.baseLanguage);
  assert.equal(manifest.baseLanguage,item.baseLanguage);
  const packageRoot=dirname(manifestPath);
  const resources=manifest.resources.filter(x=>x.family==="lexicon");
  assert.ok(resources.length>=2,"expected core and expanded lexicon in "+item.baseLanguage);
  const groups=[];
  const runtimeAssets=[];
  for(const resource of resources){
   assert.equal(resource.format,"jsonl");
   const assetPath=resolve(packageRoot,resource.relativePath);
   assert.ok(inside(packageRoot,assetPath));
   const info=await lstat(assetPath);
   assert.ok(info.isFile()&&!info.isSymbolicLink());
   assert.ok(inside(packageRoot,await realpath(assetPath)));
   const bytes=await readFile(assetPath);
   runtimeAssets.push({resourceId:resource.resourceId,bytes});
   assert.equal(bytes.byteLength,resource.byteLength,"byteLength "+item.baseLanguage+"/"+resource.resourceId);
   assert.equal(createHash("sha256").update(bytes).digest("hex"),resource.sha256,"SHA-256 "+item.baseLanguage+"/"+resource.resourceId);
   const text=new TextDecoder("utf-8",{fatal:true}).decode(bytes);
   const result=validateLanguageLexiconJsonl({text,baseLanguage:item.baseLanguage,targetVariantTags:resource.variantTags});
   assert.equal(result.status,"valid","lexicon "+item.baseLanguage+"/"+resource.resourceId);
   if(result.status!=="valid")continue;
   if(resource.review.status==="approved"){
    assert.equal(result.reviewStatus,"approved");approvedResourceCount++;approvedEntryCount+=result.entryCount;
    const attestation=resource.review.aiReview;
    assert.ok(attestation,"AI-approved resource has a structured attestation "+resource.resourceId);
    for(const entry of result.entries){
     assert.deepEqual(entry.aiReviewReferences,[attestation.primaryReviewReference,attestation.adversarialReviewReference],
      "entry references must exactly match the resource primary/adversarial passes "+entry.entryId);
     assert.equal(entry.reviewEvidenceReference,resource.review.evidenceReference,"entry review receipt matches manifest "+entry.entryId);
     assert.equal(entry.reviewedAt,resource.review.reviewedAt,"entry review timestamp matches manifest "+entry.entryId);
    }
   }
   if(resource.review.status!=="approved")pendingResourceCount++;
   groups.push({resourceId:resource.resourceId,entries:result.entries});
   resourceCount++;
   entryCount+=result.entryCount;
  }
  assert.equal(validateLanguageLexiconCollection(groups).status,"valid","duplicate entries in "+item.baseLanguage);

  // Exercise the actual RUNTIME-30 package adapter against every exact-base
  // manifest. Pending resources must remain blocked; approved resources must
  // load only when every row receipt matches the manifest review attestation.
  const runtimeResult=await processLanguageDocumentWithApprovedLexiconPackages({
   document:{
    projectId:"own-language-packages-runtime-30",
    documentId:"lexicon-"+item.baseLanguage,
    revision:1,
    fileName:item.baseLanguage+".txt",
    bytes:new TextEncoder().encode((RUNTIME30_SAMPLES[item.baseLanguage]??("Prueba sintética RUNTIME-30 "+item.baseLanguage))),
    languageTag:item.baseLanguage
   },
   lexiconPackages:[{languageTag:item.baseLanguage,manifest,assets:AI_REVIEWED_LANGUAGES.has(item.baseLanguage)?runtimeAssets:[]}]
  });
  assert.ok(runtimeResult.document,"runtime document "+item.baseLanguage);
  assert.equal(runtimeResult.document.source?.reconstructionExact,true,
   "exact reconstruction "+item.baseLanguage+" "+JSON.stringify(runtimeResult.document.error??runtimeResult.document));
  assert.equal(runtimeResult.lexiconCoverage.declaredVariantCount,1,"declared locale "+item.baseLanguage);
  assert.equal(runtimeResult.lexiconCoverage.suppliedPackageCount,1,"supplied package "+item.baseLanguage);
  assert.equal(runtimeResult.lexiconCoverage.byVariant[0]?.languageTag,item.baseLanguage,"exact locale isolation "+item.baseLanguage);
  if(AI_REVIEWED_LANGUAGES.has(item.baseLanguage)){
   assert.equal(runtimeResult.lexiconCoverage.loadedPackageCount,1,"AI-reviewed exact-base package loaded "+item.baseLanguage);
   assert.equal(runtimeResult.lexiconCoverage.loadedEntryCount,48,"all reviewed lexicon rows loaded "+item.baseLanguage);
   assert.equal(runtimeResult.lexiconCoverage.allSuppliedPackagesLoaded,true,"package passes hash-bound AI review "+item.baseLanguage);
   assert.equal(runtimeResult.lexiconCoverage.byVariant[0]?.status,"loaded","lexicon active in runtime "+item.baseLanguage);
   assert.equal(runtimeResult.lexiconCoverage.byVariant[0]?.entryCount,48,"exact-base locale entry count "+item.baseLanguage);
  }else{
   assert.equal(runtimeResult.lexiconCoverage.loadedPackageCount,0,"no pending package loaded "+item.baseLanguage);
   assert.equal(runtimeResult.lexiconCoverage.loadedEntryCount,0,"no pending entry leaked "+item.baseLanguage);
   assert.equal(runtimeResult.lexiconCoverage.allSuppliedPackagesLoaded,false,"pending package remains blocked "+item.baseLanguage);
   assert.equal(runtimeResult.lexiconCoverage.byVariant[0]?.status,"pending","review gate "+item.baseLanguage);
   assert.equal(runtimeResult.lexiconCoverage.byVariant[0]?.entryCount,0,"zero rows "+item.baseLanguage);
   assert.equal(runtimeResult.status,"partial","runtime reports blocked lexicon "+item.baseLanguage);
  }
  runtimePackageCount++;
  packageCount++;
 }
 assert.equal(packageCount,30);
 assert.equal(runtimePackageCount,30,"all 30 real packages exercised through RUNTIME-30");
 assert.equal(resourceCount>=60,true);
 assert.equal(entryCount>=1440,true);
 assert.equal(approvedResourceCount,60,"both exact-base lexicon resources are active for all 30 base languages");
 assert.equal(approvedEntryCount,1440,"AI review covers exactly 1,440 entries across 30 exact-base languages");
 assert.equal(pendingResourceCount,0,"every base-language lexicon resource has a hash-bound review attestation");
});

test("AI-internally reviewed low-coverage lexicons preserve explicit sense and form corrections",async()=>{
 const cases=[
  ["id","id-home-001","hunian"],["id","id-earth-002","tanah"],["id","id-field-002","ladang"],
  ["vi","vi-friend-001","người bạn"],["vi","vi-child-002","đứa trẻ"],["vi","vi-earth-002","đất"],
  ["pl","pl-hand-002","dłoń"],["pl","pl-home-001","lokum"],
  ["ru","ru-hand-002","кисть"],["ru","ru-home-001","жилище"],
  ["ro","ro-home-001","cămin"],["ro","ro-earth-002","pământ"],["ro","ro-friend-001","prieten"]
 ];
 for(const [language,entryId,expectedLemma] of cases){
  const packagePath=resolve(DATA_ROOT,"packages",language);
  const manifest=JSON.parse(await readFile(resolve(packagePath,"manifest.json"),"utf8"));
  const resources=manifest.resources.filter(resource=>resource.family==="lexicon");
  let found=null,foundResource=null;
  for(const resource of resources){
   const assetPath=resolve(packagePath,resource.relativePath);
   const rows=(await readFile(assetPath,"utf8")).trim().split(/\r?\n/u).map(line=>JSON.parse(line));
   const row=rows.find(candidate=>candidate.entryId===entryId);
   if(row){found=row;foundResource=resource;break;}
  }
  assert.ok(found,language+" "+entryId+" exists");
  assert.ok(foundResource,language+" "+entryId+" has a manifest-bound source resource");
  assert.equal(found.lemma,expectedLemma,language+" "+entryId+" reviewed lemma");
  assert.equal(found.reviewStatus,"approved-ai-internal-review",language+" "+entryId+" approval mode");
  assert.equal(found.reviewEvidenceReference,foundResource.review.evidenceReference,
   language+" "+entryId+" exact resource review receipt");
  assert.equal(found.reviewedAt,foundResource.review.reviewedAt,
   language+" "+entryId+" exact resource review date");
  assert.deepEqual(found.aiReviewReferences,[
   foundResource.review.aiReview.primaryReviewReference,
   foundResource.review.aiReview.adversarialReviewReference
  ],language+" "+entryId+" exact primary/adversarial review references");
  assert.equal(foundResource.review.aiReview.reviewedResourceSha256,foundResource.sha256,
   language+" "+entryId+" review attestation binds exact resource hash");
 }
});
