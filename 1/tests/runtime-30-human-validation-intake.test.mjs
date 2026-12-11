import test from "node:test";
import assert from "node:assert/strict";
import {auditRuntime30HumanValidation,buildRuntime30HumanValidationKit,RUNTIME30_HUMAN_REVIEW_DIMENSIONS,RUNTIME30_HUMAN_REVIEW_LANGUAGES,RUNTIME30_HUMAN_REVIEW_SCENARIOS,RUNTIME30_HUMAN_REVIEW_TAGS} from "../scripts/runtime-30-human-validation-intake.mjs";
const stamp="2026-12-05T12:00:00.000Z";
const item=(languageTag="en",dimension="morphology",caseId="case-1",scenario="ordinary")=>({schemaVersion:"1.0.0",caseId,languageTag,dimension,scenario,inputText:"authentic language excerpt",expectedValue:{annotation:"review independently"},sourceReference:"source:"+caseId});
const review=(x,slot,who)=>({schemaVersion:"1.0.0",caseId:x.caseId,languageTag:x.languageTag,dimension:x.dimension,scenario:x.scenario??"ordinary",reviewerSlot:slot,reviewerReference:who,competenceEvidenceReference:"competence:"+who,variantExpertiseEvidenceReference:"variant:"+who,reviewEvidenceReference:"review:"+who,independenceDeclaration:true,decision:"accept",reviewedAt:stamp});
const adjudication=(x,who="adjudicator-3")=>({schemaVersion:"1.0.0",caseId:x.caseId,languageTag:x.languageTag,dimension:x.dimension,scenario:x.scenario??"ordinary",adjudicatorReference:who,competenceEvidenceReference:"competence:"+who,variantExpertiseEvidenceReference:"variant:"+who,adjudicationEvidenceReference:"adjudication:"+who,decision:"accept",reviewedAt:stamp});
const jsonl=rows=>rows.map(x=>JSON.stringify(x)).join("\n")+"\n";
test("review kit covers 30 languages and ten linguistic dimensions",()=>{const kit=buildRuntime30HumanValidationKit({cases:[item("en","morphology","case-a"),item("ta","pragmatics","case-b")]});assert.equal(kit.languageCount,30);assert.equal(kit.dimensionCount,10);assert.equal(kit.scenarioCount,5);assert.equal(kit.coverageMatrix.length,970);assert.equal(kit.scenarioCoverageMatrix.length,485);assert.equal(kit.scenarioDimensionCoverageMatrix.length,4850);assert.equal(kit.requiredIndependentReviews,4);assert.equal(kit.requiredAdjudications,2);assert.equal(kit.humanValidationStatus,"pending-external-review");assert.deepEqual(RUNTIME30_HUMAN_REVIEW_DIMENSIONS,["morphology","syntax","contextual-sense","semantics","contextual-disambiguation","semantic-relations","complex-syntax","idiom","discourse-coherence","pragmatics"]);assert.deepEqual(RUNTIME30_HUMAN_REVIEW_SCENARIOS,["ordinary","negative","ambiguous","adversarial","abstention"]);assert.ok(RUNTIME30_HUMAN_REVIEW_LANGUAGES.includes("ta"));});
test("adjudication templates request regional expertise only for exact variants",()=>{
 const base=buildRuntime30HumanValidationKit({cases:[item("pt","semantics","base-template")]});
 const regional=buildRuntime30HumanValidationKit({cases:[item("pt-BR","semantics","regional-template")]});
 assert.equal("variantExpertiseEvidenceReference" in base.adjudicationTemplate[0],false);
 assert.equal(regional.adjudicationTemplate[0].variantExpertiseEvidenceReference,"");
});
test("two reviewers and a separate adjudicator yield consensus only pending external authentication",()=>{const x=item(),r=auditRuntime30HumanValidation({casesText:jsonl([x]),reviewsText:jsonl([review(x,1,"speaker-a"),review(x,2,"speaker-b")]),adjudicationsText:jsonl([adjudication(x)])});assert.equal(r.dimensionCount,10);assert.equal(r.coverageMatrix.length,970);assert.equal(r.reviewConsensusAwaitingExternalAuthentication,1);assert.equal(r.cases[0].status,"review-consensus-awaiting-external-authentication");assert.equal(r.speakerValidation.status,"not-certified");assert.equal(r.speakerValidation.nativeSpeakerStatusAuthenticated,false);assert.equal(r.speakerValidation.totalLanguageDimensions,970);assert.equal(r.acceptance.accreditedLanguages,0);});
test("missing reviewer pair and missing adjudication remain independent blockers",()=>{const x=item();const a=auditRuntime30HumanValidation({casesText:jsonl([x]),reviewsText:"",adjudicationsText:""});assert.equal(a.cases[0].status,"awaiting-two-independent-reviews");const b=auditRuntime30HumanValidation({casesText:jsonl([x]),reviewsText:jsonl([review(x,1,"reviewer-a"),review(x,2,"reviewer-b")]),adjudicationsText:""});assert.equal(b.cases[0].status,"awaiting-independent-adjudication");});
test("duplicate reviewers, slots and non-independent adjudicators are rejected",()=>{const x=item();assert.throws(()=>auditRuntime30HumanValidation({casesText:jsonl([x]),reviewsText:jsonl([review(x,1,"reviewer-a"),review(x,1,"reviewer-b")]),adjudicationsText:""}),/duplicate reviewer slot/u);assert.throws(()=>auditRuntime30HumanValidation({casesText:jsonl([x]),reviewsText:jsonl([review(x,1,"reviewer-a"),review(x,2,"reviewer-a")]),adjudicationsText:""}),/duplicate reviewer identity/u);assert.throws(()=>auditRuntime30HumanValidation({casesText:jsonl([x]),reviewsText:jsonl([review(x,1,"reviewer-a"),review(x,2,"reviewer-b")]),adjudicationsText:jsonl([adjudication(x,"reviewer-a")])}),/adjudicator must be independent/u);});

test("gold intake distinguishes ordinary, ambiguous and adversarial cases per language and binds both reviews to exact scenario",()=>{
 const cases=[item("zh","contextual-disambiguation","ordinary-case","ordinary"),item("zh","contextual-disambiguation","ambiguous-case","ambiguous"),item("zh","contextual-disambiguation","adversarial-case","adversarial")];
 const kit=buildRuntime30HumanValidationKit({cases});
 assert.deepEqual(kit.scenarioCoverageMatrix.filter(x=>x.languageTag==="zh"&&x.caseCount>0),[
  {languageTag:"zh",scenario:"ordinary",caseCount:1},
  {languageTag:"zh",scenario:"ambiguous",caseCount:1},
  {languageTag:"zh",scenario:"adversarial",caseCount:1}
 ]);
 assert.deepEqual(kit.scenarioDimensionCoverageMatrix.filter(x=>x.languageTag==="zh"&&x.dimension==="contextual-disambiguation"&&x.caseCount>0).map(({languageTag,dimension,scenario,caseCount})=>({languageTag,dimension,scenario,caseCount})),[
  {languageTag:"zh",dimension:"contextual-disambiguation",scenario:"ordinary",caseCount:1},
  {languageTag:"zh",dimension:"contextual-disambiguation",scenario:"ambiguous",caseCount:1},
  {languageTag:"zh",dimension:"contextual-disambiguation",scenario:"adversarial",caseCount:1}
 ]);
 const audited=auditRuntime30HumanValidation({casesText:jsonl(cases),reviewsText:"",adjudicationsText:""});
 assert.equal(audited.scenarioDimensionCoverageMatrix.length,4850);
 assert.equal(audited.scenarioDimensionCoverageMatrix.find(x=>x.languageTag==="zh"&&x.dimension==="contextual-disambiguation"&&x.scenario==="ambiguous").caseCount,1);
 const mixedReview=review(cases[0],1,"ordinary-reviewer");
 const wrongScenario={...review(cases[1],2,"ambiguous-reviewer"),scenario:"ordinary"};
 assert.throws(()=>auditRuntime30HumanValidation({
  casesText:jsonl(cases),
  reviewsText:jsonl([mixedReview,wrongScenario]),
  adjudicationsText:""
 }),/unknown case\/locale\/dimension/u);
});
test("legacy v1.0 cases and reviews without scenario remain backward compatible as ordinary",()=>{
 const legacyCase={...item(),"scenario":undefined};delete legacyCase.scenario;
 const legacyReview={...review(legacyCase,1,"legacy-reviewer")};delete legacyReview.scenario;
 const report=auditRuntime30HumanValidation({casesText:jsonl([legacyCase]),reviewsText:jsonl([legacyReview]),adjudicationsText:""});
 assert.equal(report.cases[0].scenario,"ordinary");
 assert.equal(report.cases[0].status,"awaiting-two-independent-reviews");
 assert.equal(report.scenarioCount,5);
 assert.equal(report.scenarioCoverageMatrix.find(x=>x.languageTag==="en"&&x.scenario==="ordinary").caseCount,1);
});
test("human review intake keeps all 67 catalogued regional variants separate from their base languages",()=>{
 assert.equal(RUNTIME30_HUMAN_REVIEW_LANGUAGES.length,30);
 assert.equal(RUNTIME30_HUMAN_REVIEW_TAGS.length,97);
 assert.ok(RUNTIME30_HUMAN_REVIEW_TAGS.includes("pt-BR"));
 assert.ok(RUNTIME30_HUMAN_REVIEW_TAGS.includes("pt-PT"));
 const kit=buildRuntime30HumanValidationKit({cases:[
  item("pt","semantics","pt-base-case","ordinary"),
  item("pt-BR","semantics","pt-br-case","ordinary")
 ]});
 assert.equal(kit.languageCount,30);
 assert.equal(kit.tagCount,97);
 assert.equal(kit.coverageMatrix.length,970);
 assert.equal(kit.scenarioDimensionCoverageMatrix.length,4850);
 assert.equal(kit.coverageMatrix.find(x=>x.languageTag==="pt"&&x.dimension==="semantics").caseCount,1);
 assert.equal(kit.coverageMatrix.find(x=>x.languageTag==="pt-BR"&&x.dimension==="semantics").caseCount,1);
 const audited=auditRuntime30HumanValidation({casesText:jsonl([
  item("pt","semantics","pt-base-a"),item("pt-BR","semantics","pt-br-a")
 ]),reviewsText:"",adjudicationsText:""});
 assert.equal(audited.tagCount,97);
 assert.equal(audited.speakerValidation.totalLanguageDimensions,970);
 assert.equal(audited.speakerValidation.totalLanguageScenarios,485);
 assert.equal(audited.speakerValidation.totalLanguageDimensionScenarios,4850);
});

test("regional adjudicators must provide exact-variant expertise evidence",()=>{
 const x=item("pt-BR","semantics","pt-br-adjudication","ambiguous");
 const reviews=[review(x,1,"pt-br-reviewer-a"),review(x,2,"pt-br-reviewer-b")];
 const missingExpertise=adjudication(x,"pt-br-adjudicator");
 delete missingExpertise.variantExpertiseEvidenceReference;
 assert.throws(()=>auditRuntime30HumanValidation({
  casesText:jsonl([x]),reviewsText:jsonl(reviews),adjudicationsText:jsonl([missingExpertise])
 }),/exact-variant expertise evidence/u);
 const accepted=auditRuntime30HumanValidation({
  casesText:jsonl([x]),reviewsText:jsonl(reviews),adjudicationsText:jsonl([adjudication(x,"pt-br-adjudicator")])
 });
 assert.equal(accepted.reviewConsensusAwaitingExternalAuthentication,1);
 assert.equal(accepted.cases[0].status,"review-consensus-awaiting-external-authentication");
 assert.equal(accepted.speakerValidation.status,"not-certified");
});

test("scenario labels outside the fixed evaluation protocol are rejected",()=>{
 assert.throws(()=>buildRuntime30HumanValidationKit({cases:[item("en","syntax","bad-scenario","sentiment")]}),/invalid gold case/u);
});

test("coverage aggregation preserves outcome counts across exact regional tags and scenarios",()=>{
 const accepted=item("en","morphology","accepted-case","ordinary");
 const pendingAdjudication=item("en","morphology","pending-adjudication","ordinary");
 const pendingReviews=item("en","morphology","pending-reviews","ordinary");
 const correction=item("en","morphology","correction-case","adversarial");
 const regional=item("pt-BR","semantics","regional-ambiguous","ambiguous");
 const reviews=[
  review(accepted,1,"reviewer-accepted-a"),review(accepted,2,"reviewer-accepted-b"),
  review(pendingAdjudication,1,"reviewer-pending-a"),review(pendingAdjudication,2,"reviewer-pending-b"),
  review(pendingReviews,1,"reviewer-only"),
  {...review(correction,1,"reviewer-correction-a"),decision:"revise"},
  review(correction,2,"reviewer-correction-b")
 ];
 const adjudications=[adjudication(accepted,"judge-accepted"),adjudication(correction,"judge-correction")];
 const report=auditRuntime30HumanValidation({casesText:jsonl([accepted,pendingAdjudication,pendingReviews,correction,regional]),reviewsText:jsonl(reviews),adjudicationsText:jsonl(adjudications)});
 const dimension=report.coverageMatrix.find(x=>x.languageTag==="en"&&x.dimension==="morphology");
 assert.deepEqual({
  caseCount:dimension.caseCount,
  reviewConsensusCount:dimension.reviewConsensusCount,
  awaitingTwoReviewsCount:dimension.awaitingTwoReviewsCount,
  awaitingAdjudicationCount:dimension.awaitingAdjudicationCount,
  correctionOrDisagreementCount:dimension.correctionOrDisagreementCount
 },{caseCount:4,reviewConsensusCount:1,awaitingTwoReviewsCount:1,awaitingAdjudicationCount:1,correctionOrDisagreementCount:1});
 const ordinary=report.scenarioDimensionCoverageMatrix.find(x=>x.languageTag==="en"&&x.dimension==="morphology"&&x.scenario==="ordinary");
 assert.equal(ordinary.caseCount,3);
 assert.equal(ordinary.reviewConsensusCount,1);
 const adversarial=report.scenarioDimensionCoverageMatrix.find(x=>x.languageTag==="en"&&x.dimension==="morphology"&&x.scenario==="adversarial");
 assert.equal(adversarial.correctionOrDisagreementCount,1);
 const regionalAmbiguous=report.scenarioDimensionCoverageMatrix.find(x=>x.languageTag==="pt-BR"&&x.dimension==="semantics"&&x.scenario==="ambiguous");
 assert.equal(regionalAmbiguous.caseCount,1);
 assert.equal(regionalAmbiguous.awaitingTwoReviewsCount,1);
 assert.equal(report.scenarioDimensionCoverageMatrix.length,4850);
});

test("sparse 97-tag coverage aggregation accounts for every case exactly once",()=>{
 const dimensions=RUNTIME30_HUMAN_REVIEW_DIMENSIONS;
 const scenarios=RUNTIME30_HUMAN_REVIEW_SCENARIOS;
 const cases=Array.from({length:5000},(_,i)=>item(
  RUNTIME30_HUMAN_REVIEW_TAGS[i%RUNTIME30_HUMAN_REVIEW_TAGS.length],
  dimensions[(i*7)%dimensions.length],
  "stress-"+i,
  scenarios[(i*3)%scenarios.length]
 ));
 const kit=buildRuntime30HumanValidationKit({cases});
 assert.equal(kit.coverageMatrix.reduce((sum,x)=>sum+x.caseCount,0),cases.length);
 assert.equal(kit.scenarioCoverageMatrix.reduce((sum,x)=>sum+x.caseCount,0),cases.length);
 assert.equal(kit.scenarioDimensionCoverageMatrix.reduce((sum,x)=>sum+x.caseCount,0),cases.length);
 const report=auditRuntime30HumanValidation({casesText:jsonl(cases),reviewsText:"",adjudicationsText:""});
 assert.equal(report.coverageMatrix.reduce((sum,x)=>sum+x.caseCount,0),cases.length);
 assert.equal(report.scenarioCoverageMatrix.reduce((sum,x)=>sum+x.caseCount,0),cases.length);
 assert.equal(report.scenarioDimensionCoverageMatrix.reduce((sum,x)=>sum+x.caseCount,0),cases.length);
 assert.equal(report.scenarioDimensionCoverageMatrix.length,4850);
});
