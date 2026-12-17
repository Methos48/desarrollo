import test from "node:test";
import assert from "node:assert/strict";
import {
  auditRuntime30LanguageLayerCoverage,
  createRuntime30LanguageLayerCoverage
} from "../scripts/audit-runtime30-language-layer-coverage.mjs";

const resource=(resourceId,family,review={status:"approved",mode:"ai-internal",reviewerReferences:[]})=>({
  resourceId,family,relativePath:"resources/"+resourceId+".jsonl",
  review,integrityStatus:"verified",entryCount:2
});

test("actual 30-language package matrix reports verified resources and exact specialist gaps",async()=>{
  const report=await auditRuntime30LanguageLayerCoverage();
  assert.equal(report.status,"incomplete");
  assert.equal(report.integrityStatus,"valid");
  assert.equal(report.runtimeCapabilityStatus,"not-evaluated-by-package-registry-audit");
  assert.equal(report.languageCount,30);
  assert.equal(report.basePackageCount,30);
  assert.equal(report.semanticContextPackageCount,30);
  assert.equal(report.pragmaticsPackageCount,30);
  assert.equal(report.assetIntegrityFailureCount,0);
  assert.equal(report.draftParseErrorCount,0);
  assert.equal(report.familyCoverage.lexicon,30);
  assert.equal(report.familyCoverage["semantic-context"],30);
  assert.equal(report.familyCoverage.morphology??0,0);
  assert.equal(report.familyCoverage.syntax??0,0);
  assert.equal(report.familyCoverage["semantic-relations"]??0,0);
  assert.equal(report.familyCoverage.pragmatics,30);
  assert.deepEqual(report.specialistResourceCoverage,{morphology:0,syntax:0,"semantic-relations":0,pragmatics:30});
  assert.deepEqual(report.humanReviewedSpecialistResourceCoverage,{morphology:0,syntax:0,"semantic-relations":0,pragmatics:0});
  assert.deepEqual(report.languagesMissingSpecialistResources.pragmatics,[]);
  assert.equal(report.specialistResourceCoverageComplete,false);
  assert.equal(report.semanticContextSinglePhenomenonLanguages.length,30);
  assert.equal(report.draftsPromoted,false);
  assert.ok(report.draftRowsByFamily.morphology>0);
  assert.ok(report.draftRowsByFamily.syntax>0);
  assert.ok(report.draftRowsByFamily.semantics>0);
  assert.ok(report.draftRowsByFamily.pragmatics>0);
  assert.ok(report.draftCandidateRows>0);
  assert.ok(report.draftNativeSpeakerPendingRows>0);
  assert.ok(report.draftRightsPendingRows>0);
  assert.ok(report.draftNotGoldRows>0);
});

test("draft morphology, syntax, semantics and pragmatics never fill registered package coverage",()=>{
  const report=createRuntime30LanguageLayerCoverage({
    languages:["ar"],
    basePackages:[{
      manifest:{baseLanguage:"ar"},
      resources:[
        resource("ar-lexicon","lexicon"),
        resource("ar-orthography","orthography-unicode",{status:"pending",reviewerReferences:[]})
      ]
    }],
    semanticContextPackages:[{
      manifest:{baseLanguage:"ar"},
      resources:[resource("ar-open-polysemy","semantic-context")]
    }],
    draftRows:[
      {languageBase:"ar",languageTag:"ar",family:"morphology",annotationStatus:"candidate",nativeSpeakerPending:true,rightsPending:true,notGold:true},
      {languageBase:"ar",languageTag:"ar",family:"syntax",annotationStatus:"candidate",nativeSpeakerPending:true,rightsPending:true,notGold:true},
      {languageBase:"ar",languageTag:"ar",family:"lexical-semantics",annotationStatus:"candidate",nativeSpeakerPending:true,rightsPending:true,notGold:true},
      {languageBase:"ar",languageTag:"ar",family:"literary-pragmatics-speech-acts",annotationStatus:"candidate",nativeSpeakerPending:true,rightsPending:true,notGold:true}
    ],
    draftFilesScanned:4
  });
  const row=report.perLanguage[0];
  assert.deepEqual(row.missingSpecialistFamilies,["morphology","syntax","semantic-relations","pragmatics"]);
  assert.equal(row.semanticContextScope,"single-open-polysemy-pattern-only");
  assert.equal(row.draftCandidateRowCount,4);
  assert.equal(row.draftNativeSpeakerPendingCount,4);
  assert.equal(row.draftRightsPendingCount,4);
  assert.equal(row.draftNotGoldCount,4);
  assert.equal(report.familyCoverage["semantic-context"],1);
  assert.equal(report.familyCoverage.morphology??0,0);
  assert.equal(report.familyCoverage.syntax??0,0);
  assert.equal(report.familyCoverage["semantic-relations"]??0,0);
  assert.equal(report.familyCoverage.pragmatics??0,0);
  assert.equal(report.status,"invalid");
  assert.equal(report.integrityStatus,"invalid");
  assert.deepEqual(report.missingPragmaticsLanguages,["ar"]);
  assert.equal(report.specialistResourceCoverage.morphology,0);
  assert.equal(report.draftsPromoted,false);
});

test("registered speech-act packages count as narrow pragmatics coverage, not Gold validation",()=>{
  const report=createRuntime30LanguageLayerCoverage({
    languages:["ar"],
    basePackages:[{
      manifest:{baseLanguage:"ar"},
      resources:[resource("ar-lexicon","lexicon")]
    }],
    semanticContextPackages:[{
      manifest:{baseLanguage:"ar"},
      resources:[resource("ar-open-polysemy","semantic-context")]
    }],
    pragmaticsPackages:[{
      manifest:{baseLanguage:"ar"},
      resources:[resource("ar-speech-act","lexicon")]
    }]
  });
  const row=report.perLanguage[0];
  const pragmaticResource=row.resources.find(item=>item.resourceId==="ar-speech-act");
  assert.equal(report.integrityStatus,"valid");
  assert.equal(report.familyCoverage.pragmatics,1);
  assert.equal(report.specialistResourceCoverage.pragmatics,1);
  assert.equal(report.humanReviewedSpecialistResourceCoverage.pragmatics,0);
  assert.deepEqual(row.missingSpecialistFamilies,["morphology","syntax","semantic-relations"]);
  assert.equal(pragmaticResource.scope,"speech-act-only");
  assert.equal(pragmaticResource.reviewMode,"ai-internal");
  assert.equal(report.runtimeCapabilityStatus,"not-evaluated-by-package-registry-audit");
});
