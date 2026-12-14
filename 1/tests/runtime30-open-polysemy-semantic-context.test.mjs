import assert from "node:assert/strict";
import test from "node:test";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {LANGUAGE_CATALOG,analyzeLanguageSemanticContext,loadApprovedLanguageSemanticContextFromPackage} from "../dist/index.js";

test("30 base-language semantic packages resolve both senses and abstain under counter-evidence or no context",async()=>{
 assert.equal(LANGUAGE_CATALOG.length,30);
 let resolved=0,adversarialAbstentions=0,contextFreeAbstentions=0;
 for(const language of LANGUAGE_CATALOG){
  const manifestUrl=new URL("../data/own-language-packs/semantic-context/packages/"+language.tag+"/manifest.json",import.meta.url);
  const manifest=JSON.parse(await readFile(manifestUrl,"utf8"));
  const resource=manifest.resources.find(item=>item.family==="semantic-context");
  assert.ok(resource,language.tag);
  assert.deepEqual(resource.variantTags,[language.tag]);
  assert.equal(resource.review.status,"approved");
  assert.equal(resource.review.mode,"ai-internal");
  assert.deepEqual(resource.review.reviewerReferences,[]);
  assert.equal(resource.review.aiReview.reviewedResourceSha256,resource.sha256);
  const bytes=await readFile(new URL(resource.relativePath,manifestUrl));
  assert.equal(bytes.byteLength,resource.byteLength);
  assert.equal(createHash("sha256").update(bytes).digest("hex"),resource.sha256);
  const loaded=await loadApprovedLanguageSemanticContextFromPackage({languageTag:language.tag,manifest,assets:[{resourceId:resource.resourceId,bytes}]});
  assert.equal(loaded.status,"loaded",language.tag+": "+loaded.error?.message);
  assert.equal(loaded.entryCount,2,language.tag);
  const rows=bytes.toString("utf8").trim().split("\n").map(line=>JSON.parse(line));
  assert.deepEqual([...new Set(rows.map(row=>row.senseId))].sort(),["institutional-commencement","physical-opening"]);
  for(const row of rows){
   const ordinary=analyzeLanguageSemanticContext({languageTag:language.tag,startUtf16:0,text:row.sentence??"",entries:loaded.entries});
   const selected=ordinary.occurrences.find(item=>item.decision==="resolved"&&item.selectedSenseId===row.senseId);
   assert.ok(selected,language.tag+"/"+row.senseId+": "+JSON.stringify(ordinary.occurrences));
   const winner=selected.candidates.find(candidate=>candidate.senseId===row.senseId);
   assert.ok(winner?.positiveEvidence.length>0);
   assert.equal(winner?.provenance.reviewMode,"ai-internal");
   assert.equal(winner?.provenance.aiReviewReferences?.length,2);
   resolved++;
   const other=rows.find(candidate=>candidate.senseId!==row.senseId);
   const contradiction=analyzeLanguageSemanticContext({languageTag:language.tag,startUtf16:0,text:row.sentence,entries:loaded.entries,contextText:row.sentence+" "+other.contextCues[0],contextStartUtf16:0});
   const blocked=contradiction.occurrences.find(item=>item.surfaceForm===row.surfaceForm);
   assert.ok(blocked,language.tag+"/"+row.senseId);
   assert.equal(blocked.decision,"abstained",language.tag+"/"+row.senseId+": "+JSON.stringify(blocked));
   adversarialAbstentions++;
   const bare=analyzeLanguageSemanticContext({languageTag:language.tag,startUtf16:0,text:row.surfaceForm,entries:loaded.entries});
   const bareOccurrence=bare.occurrences.find(item=>item.surfaceForm===row.surfaceForm);
   assert.ok(bareOccurrence,language.tag+"/"+row.senseId);
   assert.equal(bareOccurrence.decision,"abstained");
   contextFreeAbstentions++;
  }
 }
 assert.equal(resolved,60);
 assert.equal(adversarialAbstentions,60);
 assert.equal(contextFreeAbstentions,60);
});
