import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import { Runtime30LanguageDocumentSpecialistEngine } from "../dist/runtime30-language-specialist-engine.js";
import { trainRuntime30SpecialistCorpusProfiles } from "../dist/runtime30-specialist-corpus-training.js";
import { LANGUAGE_CATALOG } from "../dist/language-catalog.js";
import { processLanguageDocument } from "../dist/language-document-runtime.js";
import { loadRuntime30OwnApprovedLexiconPackages } from "../scripts/load-runtime30-own-approved-lexicon-packages.mjs";
import { loadRuntime30OwnSemanticContextPackages } from "../scripts/load-runtime30-own-approved-lexicon-packages.mjs";
import { loadRuntime30OwnApprovedPragmaticsPackages } from "../scripts/load-runtime30-own-approved-lexicon-packages.mjs";
import { MAX_LANGUAGE_PRAGMATICS_CONTEXT_WINDOW_UNITS, analyzeLanguagePragmatics } from "../dist/language-pragmatics.js";

test("runs the project-owned linguistic runtime and abstains without reviewed resources",async()=>{
 const engine=new Runtime30LanguageDocumentSpecialistEngine();
 const result=await engine.analyze({
  text:"The old key opened the door.",
  languageTag:"en",
  requestedLayers:["morphology","syntax","grammatical-relations","semantics","semantic-relations","pragmatics","ambiguity","idioms","cultural-pragmatics"],
 });
 assert.equal(result.engine,"linguistic-specialist");
 assert.equal(result.evidence.length,9);
 assert.ok(result.evidence.every(item=>item.status==="unavailable"));
 assert.deepEqual(result.evidence.map(item=>item.layer),["morphology","syntax","grammatical-relations","semantics","semantic-relations","pragmatics","ambiguity","idioms","cultural-pragmatics"]);
 assert.ok(result.diagnostics.some(item=>item.includes("explicit abstentions are preserved")));
 assert.ok(result.diagnostics.length>0);
});

test("safely abstains for all 30 base languages when no reviewed linguistic resources exist", async () => {
 const engine = new Runtime30LanguageDocumentSpecialistEngine();
 for (const language of LANGUAGE_CATALOG) {
  const result = await engine.analyze({
   text: "A short neutral sentence for coverage.",
   languageTag: language.tag,
   requestedLayers: ["morphology", "syntax", "semantics", "pragmatics"],
  });
  assert.equal(result.engine, "linguistic-specialist", language.tag);
  assert.ok(result.evidence.every(item => item.status === "unavailable"), language.tag);
  assert.ok(result.evidence.length > 0, language.tag);
 }
});

test("pretrains and routes provisional Unicode corpus profiles across all 30 base languages", async () => {
 const samples = {
  en:"the quiet garden",zh:"汉字中文语言",es:"ñandú canción",fr:"éèçœ",de:"äöüß",
  ru:"Жизнь язык",ja:"日本語かな漢字",pt:"ação coração",it:"perché città",ar:"العربية لغة",
  ko:"한국어 문자",nl:"ijsselmeerë",hi:"हिन्दी भाषा",bn:"বাংলা ভাষা",ur:"اردو زبان",
  tr:"İğdır ş ç",pl:"Łódź żółć",sv:"åäö",fa:"فارسی زبان",id:"bahasa indonesia",
  vi:"tiếng việt đ",el:"ελληνικά γλώσσα",he:"עברית שפה",uk:"українська мова",
  ro:"șțăîâ",cs:"příliš žluťoučký",th:"ภาษาไทย",da:"rødgrød æøå",no:"norsk språk æøå",ta:"தமிழ் மொழி",
 };
 assert.deepEqual(Object.keys(samples).sort(),LANGUAGE_CATALOG.map(item=>item.tag).sort());
 const documents=LANGUAGE_CATALOG.flatMap(language=>[
  {sourceId:"specialist-unicode-"+language.tag+"-a",languageTag:language.tag,text:samples[language.tag]+" narrative"},
  {sourceId:"specialist-unicode-"+language.tag+"-b",languageTag:language.tag,text:samples[language.tag]+" literature"},
 ]);
 const checkpoint=trainRuntime30SpecialistCorpusProfiles(documents);
 assert.equal(checkpoint.languagesTrained,30);
 assert.equal(checkpoint.documentsTrained,60);
 const engine=new Runtime30LanguageDocumentSpecialistEngine({
  corpusPretraining:checkpoint,corpusPretrainingSha256:"e".repeat(64),
 });
 for(const language of LANGUAGE_CATALOG){
  const result=await engine.analyze({
   text:samples[language.tag],languageTag:language.tag,requestedLayers:["morphology","syntax"],
  });
  const evidence=result.evidence.filter(item=>item.sourceKind==="authorized-statistical-profile");
  assert.equal(evidence.length,2,"missing specialist pretraining evidence for "+language.tag);
  assert.ok(evidence.every(item=>item.payload.profileLanguageTag===language.tag));
  assert.ok(evidence.every(item=>item.payload.evidenceKind==="self-supervised-distributional-observation"));
 }
});

test("uses exact specialist locale profiles or the canonical base only, never a sibling locale", async () => {
 const build = (languageTag) => trainRuntime30SpecialistCorpusProfiles([
  {sourceId:"locale-a-"+languageTag,languageTag,text:"una frase distinta para comprobar perfiles"},
  {sourceId:"locale-b-"+languageTag,languageTag,text:"otra frase narrativa para el perfil"},
 ]);
 const siblingCheckpoint = build("pt-PT");
 const siblingEngine = new Runtime30LanguageDocumentSpecialistEngine({
  corpusPretraining:siblingCheckpoint,corpusPretrainingSha256:"a".repeat(64),
 });
 const siblingResult = await siblingEngine.analyze({
  text:"uma frase narrativa",languageTag:"pt-BR",requestedLayers:["morphology"],
 });
 assert.equal(siblingResult.evidence.some(item=>item.sourceKind==="authorized-statistical-profile"),false);

 const baseCheckpoint = build("pt");
 const baseEngine = new Runtime30LanguageDocumentSpecialistEngine({
  corpusPretraining:baseCheckpoint,corpusPretrainingSha256:"b".repeat(64),
 });
 const baseResult = await baseEngine.analyze({
  text:"una frase narrativa",languageTag:"pt-BR",requestedLayers:["morphology"],
 });
 const baseEvidence = baseResult.evidence.find(item=>item.sourceKind==="authorized-statistical-profile");
 assert.equal(baseEvidence?.payload.profileLanguageTag,"pt");
 assert.equal(baseEvidence?.payload.profileResolution,"base-language-fallback");

 const exactCheckpoint = build("pt-BR");
 const exactEngine = new Runtime30LanguageDocumentSpecialistEngine({
  corpusPretraining:exactCheckpoint,corpusPretrainingSha256:"c".repeat(64),
 });
 const exactResult = await exactEngine.analyze({
  text:"uma frase narrativa",languageTag:"pt-BR",requestedLayers:["morphology"],
 });
 const exactEvidence = exactResult.evidence.find(item=>item.sourceKind==="authorized-statistical-profile");
 assert.equal(exactEvidence?.payload.profileLanguageTag,"pt-BR");
 assert.equal(exactEvidence?.payload.profileResolution,"exact-locale");
});

test("maps only requested layers from the actual runtime result to candidate evidence",async()=>{
 const engine=new Runtime30LanguageDocumentSpecialistEngine({
  runtime:()=>({
   status:"complete",engineVersion:"test-runtime",
   warnings:[],limitations:[],
   morphologyProfiles:[{nodeId:"m1",startUtf16:0,endUtf16:3,analysis:{
    status:"complete",lemma:"run",tokens:[{status:"analyzed",candidates:[{lemma:"run"}]}]
   }}],
   syntaxProfiles:[{nodeId:"s1",startUtf16:0,endUtf16:9,analysis:{
    status:"partial",sentences:[{status:"ambiguous",candidates:[{entryId:"reviewed-svo"}]}]
   }}],
   grammaticalRelationProfiles:[],semanticContextProfiles:[],semanticRelationProfiles:[],
   pragmaticsProfiles:[],interpretationProfiles:[],
  }),
 });
 const result=await engine.analyze({text:"ran quickly",languageTag:"en",requestedLayers:["morphology","syntax"]});
 assert.equal(result.evidence.length,2);
 const morphology=result.evidence.find(item=>item.layer==="morphology");
 const syntax=result.evidence.find(item=>item.layer==="syntax");
 assert.equal(morphology?.status,"candidate");
 assert.deepEqual(morphology?.span,{start:0,end:3});
 assert.equal(morphology?.payload.lemma,"run");
 assert.equal(morphology?.sourceKind,"project-owned");
 // Partial analysis with an actual ambiguous, reviewed syntax annotation is still evidence.
 assert.equal(syntax?.status,"candidate");
 assert.equal(syntax?.payload.sentences[0].candidates.length,1);
});

test("abstains when partial linguistic layers contain no matching annotations", async () => {
 const engine = new Runtime30LanguageDocumentSpecialistEngine({
  runtime:() => ({
   status:"complete",engineVersion:"partial-no-match-runtime",warnings:[],limitations:[],
   morphologyProfiles:[{
    nodeId:"m-none",startUtf16:0,endUtf16:27,
    analysis:{status:"partial",tokens:[{status:"unmatched",candidates:[]}]}
   }],
   syntaxProfiles:[{
    nodeId:"s-none",startUtf16:0,endUtf16:27,
    analysis:{status:"partial",sentences:[{status:"unmatched",candidates:[]}]}
   }],
   grammaticalRelationProfiles:[{
    nodeId:"g-none",startUtf16:0,endUtf16:27,
    analysis:{status:"partial",candidates:[{relations:[],clauseEvidence:null}]}
   }],
   semanticContextProfiles:[{
    nodeId:"sem-none",startUtf16:0,endUtf16:27,
    analysis:{status:"partial",occurrences:[]}
   }],
   semanticRelationProfiles:[{
    nodeId:"sr-none",startUtf16:0,endUtf16:27,
    analysis:{status:"partial",candidates:[]}
   }],
   pragmaticsProfiles:[{
    nodeId:"p-none",startUtf16:0,endUtf16:27,
    analysis:{status:"partial",occurrences:[]}
   }],
   interpretationProfiles:[{
    nodeId:"i-none",startUtf16:0,endUtf16:27,
    analysis:{status:"partial",senseDecisions:[],semanticRoleDecisions:[],pragmaticDecisions:[],findings:[]}
   }]
  })
 });
 const layers=["morphology","syntax","grammatical-relations","semantics","semantic-relations","pragmatics","ambiguity"];
 const result=await engine.analyze({
  text:"The meeting begins at noon.",
  languageTag:"en",
  requestedLayers:layers
 });
 assert.equal(result.evidence.length,layers.length);
 for(const layer of layers){
  const item=result.evidence.find(evidence=>evidence.layer===layer);
  assert.equal(item?.status,"abstained",layer);
  assert.match(item?.abstentionReason??"",/no matching reviewed annotation/u,layer);
 }
});

test("preserves runtime rejection as a diagnostic rather than inventing evidence",async()=>{
 const engine=new Runtime30LanguageDocumentSpecialistEngine({
  runtime:()=>({status:"rejected",engineVersion:"test-runtime",error:{code:"bad-input",message:"Rejected",stage:"input"}}),
 });
 const result=await engine.analyze({text:"x",languageTag:"en",requestedLayers:["syntax"]});
 assert.equal(result.evidence.length,0);
 assert.match(result.diagnostics[0]??"",/bad-input/);
});


test("passes caller-supplied adjacent context and rebases semantic relation offsets to the target segment",async()=>{
 let observedText="";
 let observedDocumentId="";
 const semanticAnalysis={
  status:"complete",
  source:{startUtf16:6,endUtf16:10,textLengthUtf16:4},
  candidates:[{
   frameId:"WORD_FRAME",
   relations:[{
    predicate:{text:"word",lemma:"word",upos:"VERB",startUtf16:6,endUtf16:10},
    argument:{text:"word",lemma:"word",upos:"PROPN",startUtf16:6,endUtf16:10},
   }],
   narrativeStates:[{
    predicate:{text:"word",lemma:"word",upos:"VERB",startUtf16:6,endUtf16:10},
    attribute:"goal",
    subject:{text:"word",lemma:"word",upos:"PROPN",startUtf16:6,endUtf16:10},
    value:{text:"word",startUtf16:6,endUtf16:10},
    evidence:{text:"word",startUtf16:6,endUtf16:10},
   }]
  }]
 };
 const engine=new Runtime30LanguageDocumentSpecialistEngine({
  runtime:input=>{
   observedText=new TextDecoder().decode(input.bytes);
   observedDocumentId=input.documentId;
   return {
    status:"complete",engineVersion:"context-runtime",warnings:[],limitations:[],
    morphologyProfiles:[{nodeId:"m-context",startUtf16:6,endUtf16:10,analysis:{status:"complete",lemma:"word"}}],
    syntaxProfiles:[],grammaticalRelationProfiles:[],semanticContextProfiles:[],
    semanticRelationProfiles:[{nodeId:"sr-context",kind:"text-paragraph",sentenceIndex:0,startUtf16:6,endUtf16:10,analysis:semanticAnalysis}],
    pragmaticsProfiles:[],interpretationProfiles:[]
   };
  }
 });
 const result=await engine.analyze({
  text:"word",contextBefore:"prior!",contextAfter:"after",
  languageTag:"en",requestedLayers:["morphology","semantic-relations"]
 });
 assert.equal(observedText,"prior!wordafter");
 assert.ok(observedDocumentId.includes("1"));
 const morphology=result.evidence.find(item=>item.layer==="morphology");
 const semantic=result.evidence.find(item=>item.layer==="semantic-relations");
 assert.deepEqual(morphology.span,{start:0,end:4});
 assert.deepEqual(semantic.span,{start:0,end:4});
 assert.deepEqual(semantic.payload.source,{startUtf16:0,endUtf16:4,textLengthUtf16:4});
 assert.deepEqual(semantic.payload.candidates[0].relations[0].predicate,{
  text:"word",lemma:"word",upos:"VERB",startUtf16:0,endUtf16:4
 });
 assert.deepEqual(semantic.payload.candidates[0].relations[0].argument,{
  text:"word",lemma:"word",upos:"PROPN",startUtf16:0,endUtf16:4
 });
 assert.deepEqual(semantic.payload.candidates[0].narrativeStates[0].predicate,{
  text:"word",lemma:"word",upos:"VERB",startUtf16:0,endUtf16:4
 });
 assert.deepEqual(semantic.payload.candidates[0].narrativeStates[0].subject,{
  text:"word",lemma:"word",upos:"PROPN",startUtf16:0,endUtf16:4
 });
 assert.deepEqual(semantic.payload.candidates[0].narrativeStates[0].value,{
  text:"word",startUtf16:0,endUtf16:4
 });
 assert.deepEqual(semantic.payload.candidates[0].narrativeStates[0].evidence,{
  text:"word",startUtf16:0,endUtf16:4
 });
 assert.ok(result.diagnostics.some(item=>item.includes("Caller-supplied context")));
});

test("rebases reviewed temporal clause spans from adjacent context to target offsets",async()=>{
 const clauseAnalysis={
  status:"partial",
  source:{startUtf16:6,endUtf16:33,textLengthUtf16:27},
  candidates:[{relations:[{
   dependent:{startUtf16:12,endUtf16:16,surfaceForm:"when"},
   head:{startUtf16:18,endUtf16:22,surfaceForm:"when"}
  }],clauseEvidence:{
   relation:"temporal",
   construction:"subordinate-temporal",
   clauses:[
    {text:"Mara leaves",role:"principal",startUtf16:6,endUtf16:17},
    {text:"when tides fall",role:"subordinada",startUtf16:18,endUtf16:33}
   ],
   connector:{text:"when",role:"nexo",startUtf16:18,endUtf16:22},
   connectorAlignmentStatus:"within-clause"
  }}]
 };
 const engine=new Runtime30LanguageDocumentSpecialistEngine({
  runtime:()=>({
   status:"complete",engineVersion:"clause-context-runtime",warnings:[],limitations:[],
   morphologyProfiles:[],syntaxProfiles:[],
   grammaticalRelationProfiles:[{nodeId:"g-context",startUtf16:6,endUtf16:33,analysis:clauseAnalysis}],
   semanticContextProfiles:[],semanticRelationProfiles:[],pragmaticsProfiles:[],interpretationProfiles:[]
  })
 });
 const result=await engine.analyze({
  text:"Mara leaves when tides fall",contextBefore:"prior!",languageTag:"en",
  requestedLayers:["grammatical-relations"]
 });
 const grammatical=result.evidence.find(item=>item.layer==="grammatical-relations");
 assert.equal(grammatical?.status,"candidate");
 assert.deepEqual(grammatical?.payload.source,{startUtf16:0,endUtf16:27,textLengthUtf16:27});
 assert.deepEqual(grammatical?.payload.candidates[0].clauseEvidence.clauses.map(item=>[
  item.startUtf16,item.endUtf16
 ]),[[0,11],[12,27]]);
 assert.deepEqual(grammatical?.payload.candidates[0].clauseEvidence.connector,{
  text:"when",role:"nexo",startUtf16:12,endUtf16:16
 });
 assert.deepEqual(grammatical?.payload.candidates[0].relations[0].dependent,{
  startUtf16:6,endUtf16:10,surfaceForm:"when"
 });
 assert.deepEqual(grammatical?.payload.candidates[0].relations[0].head,{
  startUtf16:12,endUtf16:16,surfaceForm:"when"
 });
});

test("separates idiom evidence from explicit cultural notes without universalizing culture",async()=>{
 const provenance={
  resourceId:"own-pragmatics-en-v1",resourceSha256:"a".repeat(64),
  sourceReference:"project-owned:en:idiom-pack",reviewEvidenceReference:"ai-review:en:idiom-pack",
  reviewerReferences:[],reviewMode:"ai-internal",
  aiReviewReferences:["ai-primary:en:idiom-pack","ai-adversarial:en:idiom-pack"],
  reviewedAt:"2026-12-06T00:00:00.000Z"
 };
 const candidate={
  entryId:"en-spill-beans",expression:"spill the beans",patternType:"idiom",
  interpretation:"reveal a secret",literalInterpretation:"spill beans",
  culturalNote:"A figurative expression recorded for this exact locale and register.",
  register:"colloquial",score:3,positiveCueHits:2,counterCueHits:0,
  positiveEvidence:[],counterEvidence:[],minimumEvidenceHits:2,minimumScoreMargin:1,provenance
 };
 const analysis={
  schemaVersion:"1.1.0",engineVersion:"0.5.1",operation:"analyze-language-pragmatics",
  status:"complete",language:{tag:"en",baseLanguage:"en",resolution:"exact-variant"},
  source:{startUtf16:0,endUtf16:15,textLengthUtf16:15},
  contextWindow:{startUtf16:0,endUtf16:15,textLengthUtf16:15,scope:"target-sentence"},
  method:"reviewed-expression-match-with-context-evidence-abstention-and-score-margin",
  coverage:{occurrenceCount:1,recognizedCount:1,ambiguousCount:0,candidateCount:0,complete:true},
  occurrences:[{expression:"spill the beans",startUtf16:0,endUtf16:15,decision:"recognized",
    interpretationStatus:"figurative",selectedEntryId:"en-spill-beans",candidates:[candidate],
    reason:"context-evidence-supports-one-reviewed-pattern"}],
  warnings:[],limitations:[]
 };
 const engine=new Runtime30LanguageDocumentSpecialistEngine({
  runtime:()=>({
   status:"complete",engineVersion:"idiom-runtime",warnings:[],limitations:[],
   morphologyProfiles:[],syntaxProfiles:[],grammaticalRelationProfiles:[],
   semanticContextProfiles:[],semanticRelationProfiles:[],
   pragmaticsProfiles:[{nodeId:"p-idiom",sentenceIndex:0,startUtf16:0,endUtf16:15,analysis}],
   interpretationProfiles:[]
  })
 });
 const result=await engine.analyze({text:"spill the beans",languageTag:"en",requestedLayers:["idioms","cultural-pragmatics"]});
 const idioms=result.evidence.find(item=>item.layer==="idioms");
 const culture=result.evidence.find(item=>item.layer==="cultural-pragmatics");
 assert.equal(idioms?.status,"candidate");
 assert.equal(idioms?.payload.matchCount,1);
 assert.equal(culture?.status,"candidate");
 assert.equal(culture?.payload.matchCount,1);
 assert.match(culture?.payload.culturalNotes[0]??"",/exact locale/u);
 assert.ok(culture?.provenance.includes("own-pragmatics-en-v1"));
 assert.ok(idioms?.provenance.includes("ai-internal"));
 assert.ok(idioms?.provenance.includes("ai-primary:en:idiom-pack"));
 assert.ok(idioms?.provenance.includes("ai-adversarial:en:idiom-pack"));
});

test("abstains from reviewed idiom and cultural-pragmatics resources when no pattern matches", async () => {
 const analysis = {
  status:"complete",
  occurrences:[],
  coverage:{occurrenceCount:0,recognizedCount:0,ambiguousCount:0,candidateCount:0,complete:true},
 };
 const engine = new Runtime30LanguageDocumentSpecialistEngine({
  runtime:() => ({
   status:"complete",engineVersion:"empty-reviewed-pattern-runtime",warnings:[],limitations:[],
   morphologyProfiles:[],syntaxProfiles:[],grammaticalRelationProfiles:[],
   semanticContextProfiles:[],semanticRelationProfiles:[],
   pragmaticsProfiles:[{
    nodeId:"p-empty",sentenceIndex:0,startUtf16:0,endUtf16:27,analysis
   }],
   interpretationProfiles:[]
  })
 });
 const result = await engine.analyze({
  text:"The meeting begins at noon.",
  languageTag:"en",
  requestedLayers:["idioms","cultural-pragmatics"]
 });
 for (const layer of ["idioms","cultural-pragmatics"]) {
  const evidence = result.evidence.find(item => item.layer === layer);
  assert.equal(evidence?.status,"abstained",layer);
  assert.equal(evidence?.payload.matchCount,0,layer);
  assert.match(evidence?.abstentionReason ?? "",/No reviewed exact-locale/u,layer);
 }
});

test("redacts rejected runtime messages that may contain manuscript text",async()=>{
 const secret="PRIVATE-SENTENCE-MUST-NOT-LEAK";
 const engine=new Runtime30LanguageDocumentSpecialistEngine({
  runtime:()=>({status:"rejected",engineVersion:"test-runtime",error:{code:"unsafe-input",message:"Rejected near "+secret,stage:"input"}})
 });
 const result=await engine.analyze({text:"x",languageTag:"en",requestedLayers:["syntax"]});
 assert.doesNotMatch(JSON.stringify(result),new RegExp(secret));
 assert.match(result.diagnostics[0]??"",/details withheld to protect source text/);
});


test("skips specialist runtime execution when no specialist layer is requested",async()=>{
 let calls=0;
 const engine=new Runtime30LanguageDocumentSpecialistEngine({
  runtime:()=>{calls++;throw new Error("must not run");}
 });
 const result=await engine.analyze({
  text:"only orthography",languageTag:"en",requestedLayers:["orthography"]
 });
 assert.equal(calls,0);
 assert.equal(result.evidence.length,0);
 assert.match(result.diagnostics.join(" "),/parsing was skipped/);
});

test("uses distinct evidence IDs for repeated unavailable specialist analyses",async()=>{
 const engine=new Runtime30LanguageDocumentSpecialistEngine();
 const request={
  text:"The old key opened the door.",languageTag:"en",
  requestedLayers:["morphology","idioms"]
 };
 const first=await engine.analyze(request);
 const second=await engine.analyze(request);
 assert.equal(first.evidence.length,2);
 assert.equal(second.evidence.length,2);
 assert.notEqual(first.evidence[0]?.evidenceId,second.evidence[0]?.evidenceId);
 assert.notEqual(first.evidence[1]?.evidenceId,second.evidence[1]?.evidenceId);
});


test("abstains before specialist runtime for unsupported and non-canonical language tags",async()=>{
 let calls=0;
 const engine=new Runtime30LanguageDocumentSpecialistEngine({
  runtime:()=>{calls++;throw new Error("runtime must not be called");}
 });
 for(const languageTag of ["xx","EN-us","es-CO","pt-AO"]){
  const result=await engine.analyze({
   text:"The manuscript fragment",languageTag,requestedLayers:["morphology","idioms"]
  });
  assert.equal(result.evidence.length,0);
  assert.match(result.diagnostics.join(" "),/not an exact canonical RUNTIME-30 catalogue entry/);
 }
 assert.equal(calls,0);
});

test("allows exact catalogue variants to reach the specialist runtime",async()=>{
 let calls=0;
 const engine=new Runtime30LanguageDocumentSpecialistEngine({
  runtime:input=>{
   calls++;
   assert.equal(input.languageTag,"pt-BR");
   return {status:"complete",engineVersion:"variant-runtime",warnings:[],limitations:[],
    morphologyProfiles:[],syntaxProfiles:[],grammaticalRelationProfiles:[],
    semanticContextProfiles:[],semanticRelationProfiles:[],pragmaticsProfiles:[],interpretationProfiles:[]};
  }
 });
 const result=await engine.analyze({text:"A menina chegou.",languageTag:"pt-BR",requestedLayers:["morphology"]});
 assert.equal(calls,1);
 assert.equal(result.evidence.length,1);
 assert.equal(result.evidence[0]?.status,"unavailable");
});


test("keeps specialist evidence non-assertive across every catalogued language variant and all nine layers",async()=>{
 const engine=new Runtime30LanguageDocumentSpecialistEngine();
 const layers=["morphology","syntax","grammatical-relations","semantics","semantic-relations","pragmatics","idioms","cultural-pragmatics","ambiguity"];
 let checked=0;
 for(const language of LANGUAGE_CATALOG){
  for(const languageTag of [language.tag,...language.variants]){
   const result=await engine.analyze({
    text:"A neutral sentence used only to verify safe runtime coverage.",
    languageTag,
    requestedLayers:layers,
   });
   assert.equal(result.engine,"linguistic-specialist",languageTag);
   for(const layer of layers){
    const items=result.evidence.filter(item=>item.layer===layer);
    assert.ok(items.length>0,languageTag+":"+layer);
    assert.ok(items.every(item=>["candidate","unavailable","abstained"].includes(item.status)),languageTag+":"+layer);
   }
   checked++;
  }
 }
 assert.equal(checked,97);
});

test("computes only the requested specialist distributional layers during inference", async () => {
 const text = "The quiet garden opened at dawn.";
 const checkpoint = trainRuntime30SpecialistCorpusProfiles([
  {sourceId:"selective-layer-a",languageTag:"en",text},
  {sourceId:"selective-layer-b",languageTag:"en",text:"The quiet river opened at dawn."},
 ]);
 const engine = new Runtime30LanguageDocumentSpecialistEngine({corpusPretraining:checkpoint});
 const result = await engine.analyze({text,languageTag:"en",requestedLayers:["morphology"]});
 const distributional = result.evidence.filter(item => item.sourceKind === "authorized-statistical-profile");
 assert.deepEqual(distributional.map(item => item.layer),["morphology"]);
 assert.ok(distributional[0].payload.inputFeatureCount > 0);
 assert.ok(distributional[0].provenance.includes("checkpoint-sha256:not-supplied"));
 assert.ok(result.diagnostics.some(item => item.includes("artifact integrity is not independently verified")));
});

test("uses accepted surrounding context for separate distributional signals without attributing them to the target span",async()=>{
  const corpusPretraining=trainRuntime30SpecialistCorpusProfiles([
   {sourceId:"context-family-work-a",languageTag:"en",text:"The quiet cat follows the old road."},
   {sourceId:"context-family-work-b",languageTag:"en",text:"The quiet cat follows the old road again."}
  ]);
  const engine=new Runtime30LanguageDocumentSpecialistEngine({
   corpusPretraining,corpusPretrainingSha256:"d".repeat(64)
  });
  const target="unseenmarker";
  const withoutContext=await engine.analyze({
   text:target,languageTag:"en",requestedLayers:["semantics"]
  });
  const withContext=await engine.analyze({
   text:target,contextBefore:"The quiet cat follows the old road. ",
   contextAfter:"The quiet cat follows the old road again.",
   languageTag:"en",requestedLayers:["semantics"]
  });
  const plain=withoutContext.evidence.find(item=>item.sourceKind==="authorized-statistical-profile");
  const contextual=withContext.evidence.find(item=>item.sourceKind==="authorized-statistical-profile");
  assert.ok(plain);
  assert.ok(contextual);
  assert.equal(plain.payload.inputFeatureCount,contextual.payload.inputFeatureCount,
   "target-only observations must not be replaced with the wider context");
  assert.equal(contextual.payload.contextualEvidence.used,true);
  assert.equal(contextual.payload.contextualEvidence.accepted,true);
  assert.ok(contextual.payload.contextualEvidence.matchedFeatureCount>0,
   "features that occur only in caller-supplied context must be measured");
  assert.equal(contextual.payload.contextualEvidence.statusPromotionAllowed,false);
  assert.deepEqual(contextual.span,{start:0,end:target.length},
   "contextual matches must not expand the evidence span beyond the target fragment");
  assert.equal(contextual.status,plain.status,
   "context-only matches cannot promote an unsupported target fragment into a candidate");
  assert.ok(contextual.payload.contextualEvidence.matchedFeatureHashes.every(hash=>/^[a-f0-9]{64}$/u.test(hash)));
});

test("does not use over-limit or empty surrounding context in distributional evidence",async()=>{
  const textValue="The quiet cat follows the old road.";
  const checkpoint=trainRuntime30SpecialistCorpusProfiles([
   {sourceId:"bounded-context-a",languageTag:"en",text:textValue},
   {sourceId:"bounded-context-b",languageTag:"en",text:textValue+" again."}
  ]);
  const engine=new Runtime30LanguageDocumentSpecialistEngine({corpusPretraining:checkpoint});
  const empty=await engine.analyze({text:textValue,languageTag:"en",requestedLayers:["semantics"]});
  const oversized=await engine.analyze({
   text:textValue,contextBefore:"x".repeat(MAX_LANGUAGE_PRAGMATICS_CONTEXT_WINDOW_UNITS),
   languageTag:"en",requestedLayers:["semantics"]
  });
  const emptyPayload=empty.evidence.find(item=>item.sourceKind==="authorized-statistical-profile")?.payload;
  const oversizedPayload=oversized.evidence.find(item=>item.sourceKind==="authorized-statistical-profile")?.payload;
  assert.equal(emptyPayload?.contextualEvidence.used,false);
  assert.equal(oversizedPayload?.contextualEvidence.used,false);
  assert.equal(oversizedPayload?.contextualEvidence.accepted,false);
  assert.equal(oversizedPayload?.contextualEvidence.matchedFeatureCount,0);
});

test("consumes private corpus pretraining as provisional distributional evidence only",async()=>{
 const text="The quiet cat follows the old road.";
 const corpusPretraining=trainRuntime30SpecialistCorpusProfiles([
  {sourceId:"authorized-fixture-en",languageTag:"en",text},
  {sourceId:"authorized-fixture-en-2",languageTag:"en",text:"The old road follows the quiet river."},
 ]);
 const engine=new Runtime30LanguageDocumentSpecialistEngine({
  corpusPretraining,
  corpusPretrainingSha256:"a".repeat(64),
 });
 const result=await engine.analyze({
  text,languageTag:"en",
  requestedLayers:["morphology","syntax","grammatical-relations","semantics","semantic-relations","pragmatics","cultural-pragmatics","idioms","ambiguity"],
 });
 const distributional=result.evidence.filter(item=>item.sourceKind==="authorized-statistical-profile");
 assert.equal(distributional.length,9);
 assert.ok(distributional.every(item=>item.status==="candidate"||item.status==="abstained"));
 assert.ok(distributional.every(item=>item.payload.evidenceKind==="self-supervised-distributional-observation"));
 assert.ok(distributional.every(item=>item.payload.interpretation.includes("not a validated")));
  assert.ok(distributional.every(item=>item.payload.contextualEvidence.used===false));
 assert.ok(distributional.every(item=>item.payload.matchedFeatureCoverage>=0&&item.payload.matchedFeatureCoverage<=1));
 assert.ok(distributional.every(item=>Number.isSafeInteger(item.payload.matchedObservedOccurrences)&&item.payload.matchedObservedOccurrences>=0));
 assert.ok(distributional.every(item=>Number.isSafeInteger(item.payload.matchedProfileOccurrenceSupport)&&item.payload.matchedProfileOccurrenceSupport>=0));
 assert.ok(distributional.every(item=>Number.isSafeInteger(item.payload.matchedProfileDocumentSupport)&&item.payload.matchedProfileDocumentSupport>=0));
 assert.ok(distributional.every(item=>Number.isSafeInteger(item.payload.matchedProfileIndependentSourceSupport)&&item.payload.matchedProfileIndependentSourceSupport>=0));
 assert.ok(distributional.every(item=>item.payload.metricDefinitions&&typeof item.payload.metricDefinitions.matchedFeatureCoverage==="string"));
 assert.ok(distributional.every(item=>item.provenance.some(value=>value==="checkpoint-sha256:"+"a".repeat(64))));
 assert.ok(distributional.every(item=>item.score===undefined));
 assert.ok(distributional.every(item=>item.payload.candidateSupportRequirementsMet===(item.status==="candidate")));
 const cultural=distributional.find(item=>item.layer==="cultural-pragmatics");
 assert.equal(cultural?.status,"abstained","distributional co-occurrence must never create a cultural-pragmatics candidate");
 assert.equal(cultural?.payload.candidateSupportRequirementsMet,false);
 assert.match(cultural?.abstentionReason??"",/cannot establish cultural pragmatics without reviewed exact-locale cultural notes/u);
 assert.ok(distributional.every(item=>item.payload.profileSourceCount===2));
 assert.ok(distributional.every(item=>item.payload.candidateSupportThresholds.minimumProfileSources===2));
});

test("requires the same matched feature to recur across two independent source works before emitting a candidate",async()=>{
 const corpusPretraining=trainRuntime30SpecialistCorpusProfiles([
  {sourceId:"semantic-work-a",languageTag:"en",text:"Blue bird sings outside."},
  {sourceId:"semantic-work-b",languageTag:"en",text:"Blue bird flies above trees."},
 ]);
 const engine=new Runtime30LanguageDocumentSpecialistEngine({
  corpusPretraining,corpusPretrainingSha256:"f".repeat(64),
 });
 const result=await engine.analyze({
  text:"Blue bird sings outside.",languageTag:"en",requestedLayers:["semantics"],
 });
 const evidence=result.evidence.find(item=>item.sourceKind==="authorized-statistical-profile"&&item.layer==="semantics");
 assert.ok(evidence);
 assert.equal(evidence.status,"candidate");
 assert.ok(evidence.payload.matchedProfileIndependentSourceSupport>=2);
 assert.equal(evidence.payload.candidateSupportThresholds.minimumMatchedIndependentSourceSupport,2);
 assert.ok(evidence.payload.metricDefinitions.matchedProfileIndependentSourceSupport.includes("distinct authorized source works"));
});

test("does not mistake repeated fragments from one work for independent semantic evidence",async()=>{
 const corpusPretraining=trainRuntime30SpecialistCorpusProfiles([
  {sourceId:"only-matching-work",languageTag:"en",text:"The quiet cat follows the old road."},
  {sourceId:"unrelated-second-work",languageTag:"en",text:"A mountain rises above distant clouds."},
 ]);
 const engine=new Runtime30LanguageDocumentSpecialistEngine({corpusPretraining});
 const result=await engine.analyze({
  text:"The quiet cat follows the old road.",languageTag:"en",requestedLayers:["semantics"],
 });
 const evidence=result.evidence.find(item=>item.sourceKind==="authorized-statistical-profile"&&item.layer==="semantics");
 assert.ok(evidence);
 assert.equal(evidence.payload.profileSourceCount,2);
 assert.equal(evidence.status,"abstained");
 assert.equal(evidence.payload.matchedProfileIndependentSourceSupport,1);
 assert.match(evidence.abstentionReason??"",/two independent authorized source works/u);
});

test("abstains from corpus-derived candidates when the exact language profile has only one source work",async()=>{
 const text="The quiet cat follows the old road.";
 const corpusPretraining=trainRuntime30SpecialistCorpusProfiles([
  {sourceId:"single-authorized-source-en",languageTag:"en",text},
 ]);
 const engine=new Runtime30LanguageDocumentSpecialistEngine({corpusPretraining});
 const result=await engine.analyze({
  text,languageTag:"en",
  requestedLayers:["morphology","syntax","grammatical-relations","semantics","semantic-relations","pragmatics","cultural-pragmatics","idioms","ambiguity"],
 });
 const distributional=result.evidence.filter(item=>item.sourceKind==="authorized-statistical-profile");
 assert.equal(distributional.length,9);
 assert.ok(distributional.every(item=>item.status==="abstained"));
 assert.ok(distributional.every(item=>item.payload.profileSourceCount===1));
 assert.ok(distributional.every(item=>item.payload.candidateSupportRequirementsMet===false));
 const cultural=distributional.find(item=>item.layer==="cultural-pragmatics");
 assert.equal(cultural?.abstentionReason,"Self-supervised distributional evidence cannot establish cultural pragmatics without reviewed exact-locale cultural notes.");
 assert.ok(distributional.filter(item=>item.layer!=="cultural-pragmatics").every(item=>
  /at least two authorized source works/u.test(item.abstentionReason??"")
 ));
});

test("regional variants use an exact base-language profile, never a sibling regional profile",async()=>{
 const corpusPretraining=trainRuntime30SpecialistCorpusProfiles([
  {sourceId:"authorized-fixture-pt-base-a",languageTag:"pt",text:"A menina chegou cedo."},
  {sourceId:"authorized-fixture-pt-base-b",languageTag:"pt",text:"A menina chegou cedo hoje."},
  {sourceId:"authorized-fixture-pt-pt",languageTag:"pt-PT",text:"A rapariga chegou cedo."},
 ]);
 const engine=new Runtime30LanguageDocumentSpecialistEngine({corpusPretraining});
 const result=await engine.analyze({
  text:"A menina chegou cedo.",languageTag:"pt-BR",requestedLayers:["morphology"],
 });
 const signal=result.evidence.find(item=>item.sourceKind==="authorized-statistical-profile");
 assert.equal(signal?.payload.profileResolution,"base-language-fallback");
 assert.equal(signal?.payload.profileLanguageTag,"pt");
 assert.equal(signal?.status,"candidate");
 assert.equal(signal?.payload.profileSourceCount,2);
 assert.equal(signal?.payload.candidateSupportRequirementsMet,true);
});

test("resolves Norwegian Bokmål and Nynorsk aliases to the catalogued Norwegian base profile",async()=>{
 const corpusPretraining=trainRuntime30SpecialistCorpusProfiles([
  {sourceId:"authorized-fixture-no-base",languageTag:"no",text:"Jeg leser en bok hver dag."},
 ]);
 const engine=new Runtime30LanguageDocumentSpecialistEngine({corpusPretraining});
 for(const languageTag of ["nb","nb-NO","nn","nn-NO"]){
  const result=await engine.analyze({
   text:"Jeg leser en bok hver dag.",languageTag,requestedLayers:["morphology","syntax"],
  });
  const signals=result.evidence.filter(item=>item.sourceKind==="authorized-statistical-profile");
  assert.equal(signals.length,2,languageTag);
  assert.ok(signals.every(item=>item.payload.profileLanguageTag==="no"),languageTag);
  assert.ok(signals.every(item=>item.payload.profileResolution==="base-language-fallback"),languageTag);
 }
});

test("abstains when only a sibling regional profile exists for a requested variant",async()=>{
 const corpusPretraining=trainRuntime30SpecialistCorpusProfiles([
  {sourceId:"authorized-fixture-pt-pt-only",languageTag:"pt-PT",text:"A rapariga chegou cedo."},
 ]);
 const engine=new Runtime30LanguageDocumentSpecialistEngine({corpusPretraining});
 const result=await engine.analyze({
  text:"A menina chegou cedo.",languageTag:"pt-BR",requestedLayers:["morphology"],
 });
 assert.equal(result.evidence.some(item=>item.sourceKind==="authorized-statistical-profile"),false);
 assert.ok(result.evidence.some(item=>item.layer==="morphology"&&item.status==="unavailable"));
});

test("uses an exact regional specialist checkpoint before considering the base-language fallback",async()=>{
 const regional=trainRuntime30SpecialistCorpusProfiles([
  {sourceId:"authorized-fixture-pt-pt-a",languageTag:"pt-PT",text:"A rapariga chegou cedo à escola."},
  {sourceId:"authorized-fixture-pt-pt-b",languageTag:"pt-PT",text:"O comboio parte da estação antiga."},
 ]);
 const engine=new Runtime30LanguageDocumentSpecialistEngine({corpusPretraining:regional,corpusPretrainingSha256:"b".repeat(64)});
 const result=await engine.analyze({
  text:"A rapariga chegou cedo à escola.",languageTag:"pt-PT",
  requestedLayers:["morphology","syntax","semantics"],
 });
 const evidence=result.evidence.filter(item=>item.sourceKind==="authorized-statistical-profile");
 assert.equal(evidence.length,3);
 assert.ok(evidence.every(item=>item.payload.profileLanguageTag==="pt-PT"));
 assert.ok(evidence.every(item=>item.payload.profileResolution==="exact-locale"));
 assert.ok(evidence.every(item=>item.provenance.includes("checkpoint-sha256:"+"b".repeat(64))));
});

test("rejects malformed private specialist checkpoint digests before analysis",()=>{
 assert.throws(
  ()=>new Runtime30LanguageDocumentSpecialistEngine({
   corpusPretraining:trainRuntime30SpecialistCorpusProfiles([
    {sourceId:"authorized-fixture-en",languageTag:"en",text:"A small approved fixture."},
   ]),
   corpusPretrainingSha256:"not-a-sha256",
  }),
  /64-character hexadecimal digest/,
 );
});

test("rejects non-canonical and unknown language tags without invoking the linguistic runtime",async()=>{
 let runtimeCalls=0;
 const engine=new Runtime30LanguageDocumentSpecialistEngine({
  runtime:()=>{runtimeCalls++;throw new Error("runtime must not be invoked");},
 });
 for(const languageTag of ["EN-us","en-XX","xx","pt_br"]){
  const result=await engine.analyze({
   text:"A short test sentence.",
   languageTag,
   requestedLayers:["morphology","syntax","semantics"],
  });
  assert.equal(result.engineVersion,"language-document-runtime@not-invoked",languageTag);
  assert.equal(result.evidence.length,0,languageTag);
  assert.ok(result.diagnostics.some(item=>item.includes("not an exact canonical")),languageTag);
 }
 assert.equal(runtimeCalls,0);
});

test("honors cancellation raised while the injected document runtime is executing",async()=>{
 const controller=new AbortController();
 const engine=new Runtime30LanguageDocumentSpecialistEngine({
  runtime:()=>{
   controller.abort();
   return {status:"unavailable"};
  },
 });
 await assert.rejects(
  ()=>engine.analyze({
   text:"A short sentence.",
   languageTag:"en",
   requestedLayers:["syntax"],
  },controller.signal),
  error=>error?.code==="ENGINE_ABORTED",
 );
});

test("specialist corpus pretraining rejects an already-aborted signal",()=>{
 const controller=new AbortController();
 controller.abort();
 assert.throws(
  ()=>trainRuntime30SpecialistCorpusProfiles([
   {sourceId:"approved-test-source",languageTag:"en",text:"A small training sentence."},
  ],controller.signal),
  error=>error?.code==="ENGINE_ABORTED",
 );
});


test("loads only hash-verified exact-locale own lexicons with explicit review mode and provenance",async()=>{
 const loaded=await loadRuntime30OwnApprovedLexiconPackages();
 assert.equal(loaded.coverage.cataloguedLanguageCount,30);
 assert.equal(loaded.coverage.loadedLanguageCount,30);
 assert.equal(loaded.coverage.aiInternalLanguageCount,30);
 assert.equal(loaded.coverage.loadedLanguages.length+loaded.coverage.pendingLanguages.length+
  loaded.coverage.unavailableLanguages.length,30);
 for(const languageTag of ["ar","bn","cs","da","de","el","en","es","fa","fr","he","hi","id","it","ja","ko","nl","no","pl","pt","ro","ru","sv","ta","th","tr","uk","ur","vi","zh"]){
  assert.ok(loaded.entriesByLanguage.has(languageTag),languageTag+": expected internally reviewed package missing");
 }
 assert.equal(loaded.coverage.loadedEntryCount,[...loaded.entriesByLanguage.values()].reduce((sum,entries)=>sum+entries.length,0));
 for(const [languageTag,entries] of loaded.entriesByLanguage){
  assert.ok(entries.length>=16,languageTag);
  assert.ok(entries.every(entry=>entry.languageTag===languageTag&&entry.variantTag===languageTag),
   languageTag+": no sibling or base-locale leakage");
  const provenance=loaded.coverage.perLanguage.find(item=>item.languageTag===languageTag);
  assert.ok(provenance,languageTag);
  assert.equal(provenance.status,"loaded");
  assert.ok(["ai-internal","human-double"].includes(provenance.reviewMode));
  assert.ok(provenance.resources.length>0);
  assert.ok(provenance.resources.every(resource=>
   /^[a-f0-9]{64}$/u.test(resource.sha256)&&resource.sha256===resource.actualSha256
  ));
 }
 const thai=loaded.entriesByLanguage.get("th");
 assert.ok(thai);
 assert.equal(thai.length,48);
 assert.equal(loaded.entriesByLanguage.has("th-TH"),false,
  "a base-language lexicon must not be implicitly promoted to a regional variant");
 const result=processLanguageDocument({
  projectId:"runtime30-own-thai-lexicon",
  documentId:"thai-approved-book",
  revision:1,
  fileName:"thai.txt",
  bytes:new TextEncoder().encode("หนังสือ"),
  languageTag:"th",
  approvedLexiconEntries:thai
 });
 assert.notEqual(result.status,"rejected",JSON.stringify(result.error));
 assert.equal(result.source.reconstructionExact,true);
 assert.ok(result.segmentation.word.segments.some(piece=>piece.kind==="word"&&piece.text==="หนังสือ"),
  "the verified Thai lexicon must produce an actual word boundary in the document runtime");
});

test("passes approved lexicon entries to the document runtime only for an exact matching locale",async()=>{
 const received=[];
 const supplied=[
  {entryId:"thai-base",languageTag:"th",variantTag:"th"},
  {entryId:"thai-regional",languageTag:"th",variantTag:"th-TH"},
  {entryId:"spanish-base",languageTag:"es",variantTag:"es"}
 ];
 const engine=new Runtime30LanguageDocumentSpecialistEngine({
  resources:{approvedLexiconEntries:supplied},
  runtime:input=>{
   received.push(input.approvedLexiconEntries);
   return {
    status:"complete",engineVersion:"exact-lexicon-routing-test",warnings:[],limitations:[],
    morphologyProfiles:[],syntaxProfiles:[],grammaticalRelationProfiles:[],
    semanticContextProfiles:[],semanticRelationProfiles:[],pragmaticsProfiles:[],interpretationProfiles:[]
   };
  }
 });
 for(const languageTag of ["th","th-TH","en"]){
  await engine.analyze({text:"test",languageTag,requestedLayers:["morphology"]});
 }
 assert.deepEqual(received[0]?.map(entry=>entry.entryId),["thai-base"]);
 assert.deepEqual(received[1]?.map(entry=>entry.entryId),["thai-regional"]);
 assert.equal(received[2],undefined,"entries for unrelated locales must never reach the runtime");
});

test("loads and executes the 30 exact-locale semantic packages with both reviewed senses",async()=>{
 const loaded=await loadRuntime30OwnSemanticContextPackages();
 assert.equal(loaded.coverage.cataloguedLanguageCount,30);
 assert.equal(loaded.coverage.loadedLanguageCount,30);
 assert.equal(loaded.coverage.loadedEntryCount,60);
 assert.equal(loaded.coverage.aiInternalLanguageCount,30);
 assert.equal(loaded.coverage.humanDoubleLanguageCount,0);
 assert.equal(loaded.coverage.resourceIntegrityCount,30);
 assert.equal(loaded.entries.length,60);
 assert.equal(loaded.entriesByLanguage.size,30);
 const sourceUrl=new URL("../data/own-language-packs/drafts/own-original-lexical-polysemy-open-60-v0.1.0.jsonl",import.meta.url);
 const sourceRows=(await readFile(sourceUrl,"utf8")).trim().split("\n").map(line=>JSON.parse(line));
 assert.equal(sourceRows.length,60);
 for(const language of LANGUAGE_CATALOG){
  const entries=loaded.entriesByLanguage.get(language.tag);
  assert.ok(entries,language.tag);
  assert.equal(entries.length,2,language.tag);
  assert.deepEqual([...new Set(entries.map(entry=>entry.senseId))].sort(),[
   "institutional-commencement","physical-opening"
  ],language.tag);
  assert.ok(entries.every(entry=>entry.variantTag===language.tag),language.tag+": no locale leakage");
  const provenance=loaded.coverage.perLanguage.find(item=>item.languageTag===language.tag);
  assert.ok(provenance,language.tag);
  assert.equal(provenance.reviewMode,"ai-internal");
  assert.match(provenance.sha256,/^[a-f0-9]{64}$/u);
  assert.ok(provenance.byteLength>0);
  const engine=new Runtime30LanguageDocumentSpecialistEngine({
   // Pass the full verified collection. Runtime30LanguageDocumentSpecialistEngine
   // must select only the exact canonical language while preserving its
   // verified collection marker.
   resources:{approvedSemanticContextEntries:loaded.entries}
  });
  for(const senseId of ["physical-opening","institutional-commencement"]){
   const row=sourceRows.find(item=>item.languageCode===language.tag&&item.senseId===senseId);
   assert.ok(row,language.tag+"/"+senseId);
   const result=await engine.analyze({text:row.sentence,languageTag:language.tag,requestedLayers:["semantics"]});
   const evidence=result.evidence.find(item=>item.layer==="semantics");
   assert.ok(evidence,language.tag+"/"+senseId+": semantics evidence");
   assert.equal(evidence.status,"candidate",language.tag+"/"+senseId);
   const occurrence=evidence.payload.occurrences.find(item=>item.surfaceForm===row.surfaceForm);
   assert.ok(occurrence,language.tag+"/"+senseId+": contextual occurrence");
   assert.equal(occurrence.decision,"resolved",language.tag+"/"+senseId);
   assert.equal(occurrence.selectedSenseId,senseId,language.tag+"/"+senseId);
  }
 }
});


test("loads and executes two exact-locale speech-act patterns for every base language",async()=>{
 const loaded=await loadRuntime30OwnApprovedPragmaticsPackages();
 assert.equal(loaded.coverage.cataloguedLanguageCount,30);
 assert.equal(loaded.coverage.loadedLanguageCount,30);
 assert.equal(loaded.coverage.loadedEntryCount,60);
 assert.equal(loaded.coverage.aiInternalLanguageCount,30);
 assert.equal(loaded.coverage.humanDoubleLanguageCount,0);
 assert.equal(loaded.coverage.resourceIntegrityCount,30);
 assert.equal(loaded.entriesByLanguage.size,30);
 const sourceUrl=new URL("../data/own-language-packs/drafts/own-original-pragmatics-acceptance-refusal-60-v0.1.0.jsonl",import.meta.url);
 const sourceRows=(await readFile(sourceUrl,"utf8")).trim().split("\n").map(line=>JSON.parse(line));
 assert.equal(sourceRows.length,60);
 for(const language of LANGUAGE_CATALOG){
  const entries=loaded.entriesByLanguage.get(language.tag);
  assert.ok(entries,language.tag);
  assert.equal(entries.length,2,language.tag);
  assert.ok(entries.every(entry=>entry.languageTag===language.tag&&entry.variantTag===language.tag),language.tag+": exact-locale only");
  assert.ok(entries.every(entry=>entry.patternType==="speech-act"),language.tag+": no unreviewed idiom/cultural claims");
  const provenance=loaded.coverage.perLanguage.find(item=>item.languageTag===language.tag);
  assert.ok(provenance,language.tag);
  assert.equal(provenance.reviewMode,"ai-internal");
  assert.match(provenance.sha256,/^[a-f0-9]{64}$/u);
  assert.ok(provenance.byteLength>0);
  const engine=new Runtime30LanguageDocumentSpecialistEngine({
   resources:{approvedPragmaticsEntries:entries}
  });
  for(const sampleKind of ["acceptance-commitment","refusal-with-alternative"]){
   const row=sourceRows.find(item=>item.languageCode===language.tag&&item.sampleKind===sampleKind);
   assert.ok(row,language.tag+"/"+sampleKind);
   const analyzed=analyzeLanguagePragmatics({
    languageTag:language.tag,startUtf16:0,text:row.responseTurn.text,entries
   });
   assert.notEqual(analyzed.status,"rejected",language.tag+"/"+sampleKind+": "+JSON.stringify(analyzed));
   const recognized=analyzed.occurrences.filter(item=>item.decision==="recognized");
   assert.equal(analyzed.coverage.recognizedCount,1,language.tag+"/"+sampleKind);
   assert.equal(recognized.length,1,language.tag+"/"+sampleKind+": only the fully evidenced intended speech act may be recognized");
   assert.equal(recognized[0]?.selectedEntryId,row.entryId,language.tag+"/"+sampleKind+": selected entry must match the source-bound annotation");
   assert.equal(recognized[0]?.interpretationStatus,"pragmatic",language.tag+"/"+sampleKind);
   const runtime=await engine.analyze({
    text:row.responseTurn.text,languageTag:language.tag,requestedLayers:["pragmatics"]
   });
   const evidence=runtime.evidence.find(item=>item.layer==="pragmatics");
   assert.ok(evidence,language.tag+"/"+sampleKind+": runtime evidence");
   assert.equal(evidence.status,"candidate",language.tag+"/"+sampleKind);
   assert.ok(evidence.payload.occurrences.some(item=>item.decision==="recognized"&&item.selectedEntryId===row.entryId),
    language.tag+"/"+sampleKind+": runtime preserves the recognized speech act");
  }
 }
});


test("uses structured narrative context without shifting target evidence offsets", async () => {
  let observedText = "";
  const narrativeContext = "[PRIOR STORY GRAPH] [candidate] Mara opened the gate.";
  const targetStart = "prior!".length + 2 + narrativeContext.length + 2;
  const semanticAnalysis = {
    status: "complete",
    source: { startUtf16: targetStart, endUtf16: targetStart + 4, textLengthUtf16: targetStart + 4 },
    candidates: [{
      frameId: "WORD_FRAME",
      relations: [{
        predicate: { text: "word", lemma: "word", upos: "VERB", startUtf16: targetStart, endUtf16: targetStart + 4 },
        argument: { text: "word", lemma: "word", upos: "PROPN", startUtf16: targetStart, endUtf16: targetStart + 4 },
      }],
    }],
  };
  const engine = new Runtime30LanguageDocumentSpecialistEngine({
    runtime: input => {
      observedText = new TextDecoder().decode(input.bytes);
      return {
        status: "complete", engineVersion: "structured-narrative-context", warnings: [], limitations: [],
        morphologyProfiles: [{
          nodeId: "m-context", startUtf16: targetStart, endUtf16: targetStart + 4,
          analysis: { status: "complete", lemma: "word" },
        }],
        syntaxProfiles: [], grammaticalRelationProfiles: [{
          nodeId: "gr-context", kind: "text-paragraph", sentenceIndex: 0,
          startUtf16: targetStart, endUtf16: targetStart + 4, analysis: semanticAnalysis,
        }], semanticContextProfiles: [],
        semanticRelationProfiles: [{
          nodeId: "sr-context", kind: "text-paragraph", sentenceIndex: 0,
          startUtf16: targetStart, endUtf16: targetStart + 4, analysis: semanticAnalysis,
        }],
        pragmaticsProfiles: [], interpretationProfiles: [],
      };
    },
  });
  const result = await engine.analyze({
    text: "word",
    contextBefore: "prior!",
    narrativeContext,
    contextAfter: "after",
    languageTag: "en",
    requestedLayers: ["morphology", "grammatical-relations", "semantic-relations"],
  });
  assert.equal(observedText, "prior!\n\n" + narrativeContext + "\n\nwordafter");
  const morphology = result.evidence.find(item => item.layer === "morphology");
  const semantic = result.evidence.find(item => item.layer === "semantic-relations");
  assert.deepEqual(morphology.span, { start: 0, end: 4 });
  assert.deepEqual(semantic.span, { start: 0, end: 4 });
  assert.deepEqual(semantic.payload.source, { startUtf16: 0, endUtf16: 4, textLengthUtf16: 4 });
  const grammatical = result.evidence.find(item => item.layer === "grammatical-relations");
  assert.ok(grammatical);
  assert.deepEqual(grammatical.payload.source, { startUtf16: 0, endUtf16: 4, textLengthUtf16: 4 });
});
