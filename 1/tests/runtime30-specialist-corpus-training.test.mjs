import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { segmentExtendedGraphemes } from "../dist/unicode-grapheme-segmentation.js";
import {
  RUNTIME30_SPECIALIST_TRAINING_LAYERS,
  trainRuntime30SpecialistCorpusProfiles
} from "../dist/index.js";
import {selectRuntime30SpecialistProfilesUsingInternalHoldout} from "../scripts/runtime30-specialist-distributional-evaluation.mjs";

const languages=["en","zh","es","fr","de","ru","ja","pt","it","ar","ko","nl","hi","bn","ur","tr","pl","sv","fa","id","vi","el","he","uk","ro","cs","th","da","no","ta"];

test("retains cross-document specialist evidence ahead of highly repetitive single-document patterns",()=>{
  const repeated=Array.from({length:420},(_,index)=>"token"+index).join(" ");
  const documents=[
    {sourceId:"long-repetitive-source",languageTag:"en",text:repeated+" repeated repeated repeated repeated repeated"},
    {sourceId:"independent-source-a",languageTag:"en",text:"cross context appears here."},
    {sourceId:"independent-source-b",languageTag:"en",text:"cross context appears there."},
  ];
  const result=trainRuntime30SpecialistCorpusProfiles(documents);
  const syntax=result.languages.find(language=>language.languageTag==="en")?.layers.syntax;
  assert.ok(syntax);
  assert.ok(syntax.distinctFeatureCount>512,"fixture must exceed the retained feature budget");
  const crossContextHash=createHash("sha256").update("adjacent:cross>context").digest("hex");
  assert.ok(syntax.features.some(feature=>feature.keyHash===crossContextHash),
    "a pattern supported by two independent documents must survive the compact profile");
  assert.ok(syntax.features.every((feature,index,array)=>
    index===0 ||
    array[index-1].sourceSupport>feature.sourceSupport ||
    (array[index-1].sourceSupport===feature.sourceSupport && array[index-1].documentSupport>=feature.documentSupport)),
  "retained evidence must prioritize independent source IDs before split-document support");
});

test("all nine specialist objectives receive language-specific corpus signals in one pass",()=>{
  const documents=languages.map((languageTag,index)=>({
    sourceId:"approved-source-"+languageTag,
    languageTag,
    text:["zh","ja","th"].includes(languageTag)
      ? "语言结构和语境关系。语言表达意义，语境影响解释！"
      : "The writer observes language, context, meaning and relations. Words change form and meaning in context!"
  }));
  const result=trainRuntime30SpecialistCorpusProfiles(documents);
  assert.equal(result.languagesTrained,30);
  assert.equal(result.documentsTrained,30);
  assert.deepEqual(result.layersTrained,RUNTIME30_SPECIALIST_TRAINING_LAYERS);
  assert.equal(result.schema,"runtime30-specialist-corpus-pretraining/1.10.0");
  assert.equal(result.trainingMode,"self-supervised-distributional-pretraining");
  assert.equal(result.privacy.rawTextStored,false);
  assert.equal(result.privacy.literalFeaturesStored,false);
  assert.ok(result.limitations.some(item=>/not anonymization.*dictionary-guessed/iu.test(item)),
    "SHA-256 feature keys must not be represented as anonymization");
  assert.equal(result.languages.length,30);
  for(const language of result.languages){
    assert.equal(Object.keys(language.layers).length,9);
    if(["zh","ja","th"].includes(language.languageTag)) {
      assert.ok(language.sentenceCount>=2,"CJK/Thai sentence boundaries must not depend on spaces");
    }
    assert.equal(language.tokenizationStrategy,
      ["zh","ja","th"].includes(language.languageTag)
        ? "project-deterministic-grapheme-character-ngrams"
        : "project-deterministic-grapheme-letter-number-runs",
      language.languageTag + ": tokenizer strategy must reflect actual locale-aware segmentation availability");
    assert.ok(language.tokenCount>0);
    if(["zh","ja","th"].includes(language.languageTag)) {
      assert.ok(language.tokenCount<language.codePointCount,
        language.languageTag+": overlapping character bigrams must replace isolated code-point units");
    }
    for(const layer of Object.values(language.layers)){
      assert.ok(layer.observations>0);
      assert.ok(layer.distinctFeatureCount>0);
      assert.ok(layer.retainedFeatureCount>0);
      assert.ok(layer.retainedFeatureCount<=512);
      assert.equal(layer.storedFeatureCount,layer.distinctFeatureCount);
      assert.ok(layer.storedFeatureCount<=20_000);
      assert.equal(typeof layer.featureCapacityReached,"boolean");
      assert.ok(Number.isSafeInteger(layer.truncatedFeatureObservations));
      assert.ok(layer.truncatedFeatureObservations>=0);
      assert.equal(layer.featureCapacityReached,layer.truncatedFeatureObservations>0);
      assert.ok(Number.isSafeInteger(layer.subwordObservations));
      assert.ok(Number.isSafeInteger(layer.storedSubwordFeatureCount));
      assert.ok(Number.isSafeInteger(layer.retainedSubwordFeatureCount));
      assert.ok(layer.retainedSubwordFeatureCount<=layer.storedSubwordFeatureCount);
      if(layer!==language.layers.morphology)assert.equal(layer.subwordObservations,0);
      assert.ok(layer.features.every(feature=>/^[a-f0-9]{64}$/u.test(feature.keyHash)));
      assert.ok(layer.features.every(feature=>Number.isSafeInteger(feature.sourceSupport)&&feature.sourceSupport>=1));
      assert.equal(new Set(layer.features.map(feature=>feature.keyHash)).size,layer.retainedFeatureCount,
        "distinct retained features must keep distinct SHA-256 identifiers");
    }
  }
});

test("specialist pretraining uses deterministic project-owned tokenization instead of host ICU",()=>{
  const samples=[
    ["ar","هذا اختبار لغوي باللغة العربية.","project-deterministic-grapheme-letter-number-runs"],
    ["hi","यह हिंदी भाषा का परीक्षण है।","project-deterministic-grapheme-letter-number-runs"],
    ["bn","এটি বাংলা ভাষার একটি পরীক্ষা।","project-deterministic-grapheme-letter-number-runs"],
    ["ur","یہ اردو زبان کا ایک امتحان ہے۔","project-deterministic-grapheme-letter-number-runs"],
    ["ta","இது தமிழ் மொழி சோதனை.","project-deterministic-grapheme-letter-number-runs"],
    ["ru","Это проверка русского языка.","project-deterministic-grapheme-letter-number-runs"],
    ["zh","语言结构和上下文。","project-deterministic-grapheme-character-ngrams"],
    ["ja","これは日本語の文章です。","project-deterministic-grapheme-character-ngrams"],
    ["th","นี่คือข้อความภาษาไทย","project-deterministic-grapheme-character-ngrams"]
  ];
  for(const [languageTag,text,strategy] of samples){
    const result=trainRuntime30SpecialistCorpusProfiles([{sourceId:"deterministic-"+languageTag,languageTag,text}]);
    assert.equal(result.languages[0].tokenizationStrategy,strategy,languageTag);
    assert.ok(result.languages[0].tokenCount>1,languageTag+": deterministic training units must be produced");
  }
  const thai=trainRuntime30SpecialistCorpusProfiles([{
    sourceId:"thai-combining-cluster",
    languageTag:"th",
    text:"กิขุ"
  }]).languages[0];
  assert.equal(thai.codePointCount,4);
  assert.equal(thai.tokenCount,1,
    "Thai combining vowels must remain attached to their base character before bigram creation");
});


test("morphology pretraining links recurring prefix and suffix families without promoting them to reviewed parses",()=>{
  const documents=[
    {sourceId:"morphology-work-a",languageTag:"en",text:"cat cats sleep. unhappy happy now."},
    {sourceId:"morphology-work-b",languageTag:"en",text:"cat cats rest. unhappy happy again."}
  ];
  const result=trainRuntime30SpecialistCorpusProfiles(documents);
  const morphology=result.languages[0]?.layers.morphology;
  assert.ok(morphology);
  const digest=value=>createHash("sha256").update(value).digest("hex");
  const prefix=morphology.features.find(feature=>
    feature.keyHash===digest("subword:family-prefix:cat:|s")
  );
  const suffix=morphology.features.find(feature=>
    feature.keyHash===digest("subword:family-suffix:happy:|un")
  );
  assert.ok(prefix,"recurring shared-prefix forms must become a matchable morphology candidate");
  assert.ok(suffix,"recurring shared-suffix forms must become a matchable morphology candidate");
  assert.equal(prefix.sourceSupport,2,"prefix family support must be counted across independent works");
  assert.equal(suffix.sourceSupport,2,"suffix family support must be counted across independent works");
  assert.ok(morphology.subwordObservations>0);
  assert.equal(result.trainingMode,"self-supervised-distributional-pretraining");
  assert.ok(result.limitations.some(item=>/not gold.*annotations/iu.test(item)),
    "unlabelled morphology families must remain explicitly provisional");
});

test("morphology family candidates reject short shared fragments and stay deterministic",()=>{
  const sample={sourceId:"short-fragment-work",languageTag:"en",text:"at atom in inside."};
  const first=trainRuntime30SpecialistCorpusProfiles([sample]);
  const second=trainRuntime30SpecialistCorpusProfiles([sample]);
  assert.deepEqual(first,second);
  const morphology=first.languages[0]?.layers.morphology;
  assert.ok(morphology);
  const digest=value=>createHash("sha256").update(value).digest("hex");
  assert.equal(morphology.features.some(feature=>
    feature.keyHash===digest("subword:family-prefix:at:m|")
  ),false,"two-grapheme fragments must not be treated as morphology roots");
  assert.ok(morphology.features.every(feature=>/^[a-f0-9]{64}$/u.test(feature.keyHash)));
});

test("specialist tokenization uses pinned Unicode NFC across Latin, Indic, Japanese and Hangul corpora",()=>{
  const cases=[
    ["es","café y acción; el niño está aquí.","cafe\u0301 y accio\u0301n; el nin\u0303o esta\u0301 aqui\u0301."],
    ["hi","क़िला और भाषा।","क\u093cिला और भाषा।"],
    ["bn","ড় বাংলা ভাষা","ড\u09bc বাংলা ভাষা"],
    ["ja","がくせいは日本語を学ぶ。","か\u3099くせいは日本語を学ぶ。"],
    ["ko","한국어 문장을 이해합니다.","한국어 문장을 이해합니다."]
  ];
  for(const [languageTag,composed,decomposed] of cases){
    const left=trainRuntime30SpecialistCorpusProfiles([{
      sourceId:"unicode-composed-"+languageTag,languageTag,text:composed
    }]).languages[0];
    const right=trainRuntime30SpecialistCorpusProfiles([{
      sourceId:"unicode-decomposed-"+languageTag,languageTag,text:decomposed
    }]).languages[0];
    assert.ok(left&&right,languageTag);
    assert.equal(left.tokenCount,right.tokenCount,languageTag+": canonical equivalents must yield identical token counts");
    assert.deepEqual(left.layers,right.layers,languageTag+": canonical equivalents must yield identical specialist evidence hashes");
  }
});

test("counts Unicode code points without changing supplementary and combining-character accounting",()=>{
  const text="A😀e\u0301世界。";
  const result=trainRuntime30SpecialistCorpusProfiles([
    {sourceId:"unicode-count-source",languageTag:"en",text}
  ]);
  assert.equal(result.languages[0].codePointCount,Array.from(text).length);
});


test("specialist tokenization preserves complete pinned Unicode grapheme clusters",()=>{
  const samples=[
    ["hi","क्षि"],                       // Indic linker/consonant sequence
    ["bn","ক্ষি"],                       // Bengali conjunct plus vowel sign
    ["ta","கி"],                         // Tamil base plus dependent vowel (one default EGC)
    ["ko","한"],                       // Hangul L/V/T jamo sequence
    ["th","กิ"],                         // Thai base plus combining vowel
    ["ar","شَّ"],                        // Arabic letter plus shadda/haraka
    ["ja","か\u3099"],                   // Japanese decomposed voiced kana
    ["en","👩‍👩‍👧‍👦"]                  // Extended pictographic ZWJ sequence
  ];
  for(const [languageTag,text] of samples){
    const segmentation=segmentExtendedGraphemes(text,Array.from(text).length);
    assert.ok(segmentation,languageTag+": valid grapheme segmentation");
    assert.equal(segmentation.graphemeCount,1,languageTag+": sequence must stay one grapheme cluster");
  }
  // Tamil's virama-linked orthographic consonant sequence is not an InCB
  // conjunct in the Unicode default profile. Keep generic UAX #29 boundaries
  // intact; editors may add a separately documented Tamil tailoring.
  const tamilViramaSequence=segmentExtendedGraphemes("க்ஷி",8);
  assert.ok(tamilViramaSequence,"Tamil orthographic sequence remains valid text");
  assert.equal(tamilViramaSequence.graphemeCount,2,
    "default UAX #29 segmentation does not merge Tamil consonants across this virama sequence");
  const conjunct=trainRuntime30SpecialistCorpusProfiles([{
    sourceId:"indic-grapheme-integrity",
    languageTag:"hi",
    text:"क्षि"
  }]).languages[0];
  assert.ok(conjunct);
  const morphology=conjunct.layers.morphology;
  const digest=value=>createHash("sha256").update(value).digest("hex");
  assert.equal(morphology.features.some(feature=>
    feature.keyHash===digest("subword:2:prefix:क्")||
    feature.keyHash===digest("subword:2:internal:्‍")
  ),false,"subword features must not cut inside the Indic grapheme cluster");
});

test("specialist pretraining rejects duplicate source/language content",()=>{
  const duplicate=[
    {sourceId:"same-approved-source",languageTag:"en",text:"A first sentence."},
    {sourceId:"same-approved-source",languageTag:"en",text:"A first sentence."}
  ];
  assert.throws(()=>trainRuntime30SpecialistCorpusProfiles(duplicate),/Duplicate specialist training content across sources/u);
});

test("duplicate detection uses project-owned canonical NFC, independent of host ICU",()=>{
  const equivalent=[
    {sourceId:"canonical-source",languageTag:"es",text:"café y acción"},
    {sourceId:"canonical-source",languageTag:"es",text:"cafe\u0301 y accio\u0301n"}
  ];
  assert.throws(
    ()=>trainRuntime30SpecialistCorpusProfiles(equivalent),
    /Duplicate specialist training content across sources/u
  );
});


test("copied text under a second allowlisted source cannot inflate independent specialist support",()=>{
  const duplicated=[
    {sourceId:"approved-work-a",languageTag:"en",text:"The same normalized passage appears in two source records."},
    {sourceId:"approved-work-b",languageTag:"en",text:"The same normalized passage appears in two source records."}
  ];
  assert.throws(
    ()=>trainRuntime30SpecialistCorpusProfiles(duplicated),
    /Duplicate specialist training content across sources/u
  );
});

test("tracks independent source-work support separately from split-document support",()=>{
  const result=trainRuntime30SpecialistCorpusProfiles([
    {sourceId:"source-work-a",languageTag:"en",text:"Blue bird sings outside."},
    {sourceId:"source-work-b",languageTag:"en",text:"Blue bird flies above trees."}
  ]);
  const semantic=result.languages[0]?.layers.semantics;
  assert.ok(semantic);
  const blueBird=createHash("sha256").update("Blue|bird").digest("hex");
  const shared=semantic.features.find(feature=>feature.keyHash===blueBird);
  assert.ok(shared,"the shared semantic co-occurrence must be retained");
  assert.equal(shared.sourceSupport,2,"the same feature must be attributed to two distinct source works");
  assert.equal(shared.documentSupport,2);
  assert.equal(shared.occurrences,2);
});

test("semantic co-occurrence ignores distant words in the same long sentence",()=>{
  const result=trainRuntime30SpecialistCorpusProfiles([
    {sourceId:"long-context-work",languageTag:"en",text:"Blue slowly crossed the old stone bridge before the bird arrived."}
  ]);
  const semantic=result.languages[0]?.layers.semantics;
  assert.ok(semantic);
  const distantPair=createHash("sha256").update("Blue|bird").digest("hex");
  assert.equal(semantic.features.some(feature=>feature.keyHash===distantPair),false,
    "words outside the four-token context window must not be treated as a local semantic association");
});

test("split documents from one source do not inflate independent source support",()=>{
  const result=trainRuntime30SpecialistCorpusProfiles([
    {sourceId:"one-original-work",languageTag:"en",text:"Blue bird sings outside."},
    {sourceId:"one-original-work",languageTag:"en",text:"Blue bird flies nearby."},
    {sourceId:"separate-unrelated-work",languageTag:"en",text:"A mountain rises above distant clouds."}
  ]);
  const semantic=result.languages[0]?.layers.semantics;
  assert.ok(semantic);
  const blueBird=createHash("sha256").update("Blue|bird").digest("hex");
  const shared=semantic.features.find(feature=>feature.keyHash===blueBird);
  assert.ok(shared);
  assert.equal(shared.documentSupport,2,"two segments from the same source work are two documents");
  assert.equal(shared.sourceSupport,1,"but they remain one independent source ID");
  assert.equal(shared.occurrences,2);
});

test("specialist pretraining rejects empty or duplicated layer selections instead of reporting a no-op training cycle",()=>{
  const document={sourceId:"layer-selection-source",languageTag:"en",text:"A useful sentence for layer selection."};
  assert.throws(
    ()=>trainRuntime30SpecialistCorpusProfiles([document],undefined,[]),
    /non-empty list of unique known specialist layers/u
  );
  assert.throws(
    ()=>trainRuntime30SpecialistCorpusProfiles([document],undefined,["syntax","syntax"]),
    /non-empty list of unique known specialist layers/u
  );
});

test("specialist pretraining rejects empty or malformed input",()=>{
  assert.throws(()=>trainRuntime30SpecialistCorpusProfiles([]),/non-empty approved training documents/u);
  assert.throws(()=>trainRuntime30SpecialistCorpusProfiles([{sourceId:"x",languageTag:"en",text:" "}]),/metadata and text are required/u);
});

test("specialist pretraining rejects unsupported and non-canonical language tags",()=>{
  for(const languageTag of ["xx","en-ZZ"," EN "]) {
    assert.throws(
      ()=>trainRuntime30SpecialistCorpusProfiles([{sourceId:"invalid-tag",languageTag,text:"A valid-looking sentence."}]),
      /exact canonical RUNTIME-30 language tag/u
    );
  }
});

test("sentence pretraining uses locale-aware Unicode boundaries across scripts",()=>{
  const samples=[
    {languageTag:"zh",text:"你好世界。世界你好！"},
    {languageTag:"ja",text:"これは一文です。これは二文です！"},
    {languageTag:"ar",text:"هل هذا صحيح؟ نعم، بالتأكيد."},
    {languageTag:"hi",text:"यह पहला वाक्य है। यह दूसरा वाक्य है॥"},
    {languageTag:"th",text:"นี่คือประโยคแรก!นี่คือประโยคที่สอง?"}
  ];
  for(const sample of samples){
    const result=trainRuntime30SpecialistCorpusProfiles([{
      sourceId:"sentence-boundary-"+sample.languageTag,
      languageTag:sample.languageTag,
      text:sample.text
    }]);
    assert.ok(result.languages[0].sentenceCount>=2,
      sample.languageTag+": sentence count must recognize locale-specific punctuation");
    for(const layer of Object.values(result.languages[0].layers)){
      assert.ok(layer.observations>0,sample.languageTag+": every specialist layer receives sentence-level signals ("+Object.entries(result.languages[0].layers).find(([,value])=>value===layer)?.[0]+")");
    }
  }
});


test("specialist checkpoint ordering is deterministic across input and host locale order",()=>{
  const documents=[
    {sourceId:"source-z",languageTag:"zh",text:"语言关系和上下文。语境影响解释！"},
    {sourceId:"source-en",languageTag:"en",text:"Context changes meaning. Words have different forms!"},
    {sourceId:"source-en-2",languageTag:"en",text:"Meaning depends on context. Forms vary with usage!"},
    {sourceId:"source-zh-2",languageTag:"zh",text:"上下文影响意义。语言形式各不相同！"}
  ];
  const forward=trainRuntime30SpecialistCorpusProfiles(documents);
  const reverse=trainRuntime30SpecialistCorpusProfiles([...documents].reverse());
  assert.deepEqual(forward,reverse,
    "sorted language summaries and tied feature hashes must not depend on insertion order or host locale");
});


test("specialist feature-cap truncation is explicit and visible instead of silently biasing a profile",()=>{
  const text=Array.from({length:21_000},(_,index)=>"word"+String(index).padStart(5,"0")).join(" ")+".";
  const result=trainRuntime30SpecialistCorpusProfiles([{sourceId:"feature-capacity-source",languageTag:"en",text}]);
  const syntax=result.languages[0]?.layers.syntax;
  assert.ok(syntax);
  assert.equal(syntax.featureCapacityReached,true);
  assert.ok(syntax.truncatedFeatureObservations>0);
  assert.equal(syntax.retainedFeatureCount,512);
  assert.equal(syntax.storedFeatureCount,20_000);
  assert.equal(syntax.distinctFeatureCount,20_000);
  const uncapped=result.languages[0]?.layers.pragmatics;
  assert.ok(uncapped);
  assert.equal(uncapped.featureCapacityReached,false);
  assert.equal(uncapped.truncatedFeatureObservations,0);
});

test("learns hashed prefix, internal and suffix subword candidates across independent works",()=>{
  const result=trainRuntime30SpecialistCorpusProfiles([
    {sourceId:"subword-work-a",languageTag:"en",text:"running and unhappy"},
    {sourceId:"subword-work-b",languageTag:"en",text:"runner and unhappiness"}
  ]);
  const morphology=result.languages.find(language=>language.languageTag==="en")?.layers.morphology;
  assert.ok(morphology);
  const hashes=new Set(morphology.features.map(feature=>feature.keyHash));
  const digest=value=>createHash("sha256").update(value).digest("hex");
  const sharedPrefix=digest("subword:3:prefix:run");
  const internalFragment=digest("subword:4:internal:happ");
  const sharedSuffix=digest("subword:2:suffix:ng");
  assert.ok(hashes.has(sharedPrefix),"shared prefix should be represented across running/runner");
  assert.ok(hashes.has(internalFragment),"internal character fragments should be represented");
  assert.ok(hashes.has(sharedSuffix),"suffix candidates should be represented");
  const prefix=morphology.features.find(feature=>feature.keyHash===sharedPrefix);
  assert.equal(prefix?.sourceSupport,2,"shared subword evidence must retain independent source support");
  assert.ok(morphology.subwordObservations>0);
  assert.ok(morphology.storedSubwordFeatureCount>=3);
  assert.ok(morphology.retainedSubwordFeatureCount>0);
  assert.ok(morphology.retainedSubwordFeatureCount<=Math.min(512,morphology.storedSubwordFeatureCount));
  assert.ok(morphology.features.every(feature=>Object.keys(feature).sort().join(",")==="documentSupport,keyHash,occurrences,sourceSupport"),
    "serialized subword features must expose hashes and support counts, never literal subword text");
});

test("subword extraction executes across all 30 base-language scripts without claiming linguistic gold",()=>{
  const samples=[
    ["en","Running language patterns preserve context."],
    ["zh","语言结构和语境影响理解。文字形式随上下文变化！"],
    ["es","Las palabras cambian de forma según el contexto."],
    ["fr","Les formes des mots changent selon le contexte."],
    ["de","Wortformen verändern sich je nach Zusammenhang."],
    ["ru","Формы слов меняются в зависимости от контекста."],
    ["ja","言葉の形は文脈によって変化します。"],
    ["pt","As formas das palavras mudam conforme o contexto."],
    ["it","Le forme delle parole cambiano secondo il contesto."],
    ["ar","تتغير أشكال الكلمات بحسب السياق والمعنى."],
    ["ko","문맥에 따라 단어의 형태와 의미가 달라집니다."],
    ["nl","Woordvormen veranderen afhankelijk van de context."],
    ["hi","संदर्भ के अनुसार शब्दों के रूप बदलते हैं।"],
    ["bn","প্রসঙ্গ অনুযায়ী শব্দের রূপ বদলে যায়।"],
    ["ur","سیاق کے مطابق الفاظ کی شکل بدلتی ہے۔"],
    ["tr","Sözcüklerin biçimleri bağlama göre değişir."],
    ["pl","Formy wyrazów zmieniają się zależnie od kontekstu."],
    ["sv","Ordformer förändras beroende på sammanhanget."],
    ["fa","شکل واژه‌ها با توجه به بافت تغییر می‌کند."],
    ["id","Bentuk kata berubah sesuai dengan konteks."],
    ["vi","Hình thái từ thay đổi tùy theo ngữ cảnh."],
    ["el","Οι μορφές των λέξεων αλλάζουν ανάλογα με τα συμφραζόμενα."],
    ["he","צורות המילים משתנות בהתאם להקשר."],
    ["uk","Форми слів змінюються залежно від контексту."],
    ["ro","Formele cuvintelor se schimbă în funcție de context."],
    ["cs","Tvary slov se mění podle kontextu."],
    ["th","รูปคำเปลี่ยนไปตามบริบทและความหมาย"],
    ["da","Ordformer ændres afhængigt af sammenhængen."],
    ["no","Ordformer endres etter sammenhengen."],
    ["ta","சூழலுக்கு ஏற்ப சொற்களின் வடிவம் மாறும்."]
  ];
  assert.equal(samples.length,30);
  const result=trainRuntime30SpecialistCorpusProfiles(samples.map(([languageTag,text])=>({
    sourceId:"subword-script-fixture-"+languageTag,languageTag,text
  })));
  assert.equal(result.languagesTrained,30);
  for(const language of result.languages){
    const morphology=language.layers.morphology;
    assert.ok(morphology.observations>0,language.languageTag);
    assert.ok(morphology.features.length>0,language.languageTag);
    assert.ok(morphology.subwordObservations>0,language.languageTag);
    assert.ok(morphology.storedSubwordFeatureCount>0,language.languageTag);
    assert.ok(morphology.retainedSubwordFeatureCount>0,language.languageTag);
    assert.ok(morphology.features.every(feature=>/^[a-f0-9]{64}$/u.test(feature.keyHash)),language.languageTag);
    assert.equal(language.layers.syntax.features.length>0,true,language.languageTag);
  }
  assert.equal(result.privacy.literalFeaturesStored,false);
  assert.equal(result.privacy.rawTextStored,false);
  // These synthetic script fixtures validate code paths only, not comprehension or accuracy.
});


function createSpecialistInternalSelectionFixture() {
  const baselineDocuments = languages.map(languageTag => ({
    sourceId:"baseline-" + languageTag + "@old",
    languageTag,
    text:Array.from({length:8},() =>
      "Shared " + languageTag + " baseline context and grammatical pattern. Writer links form to stable meaning!"
    ).join(" ")
  }));
  const addedTrainingDocuments = [];
  const internalHoldoutDocuments = [];
  for (const languageTag of languages) {
    for (const work of ["a","b"]) {
      const sourceId="new-" + work + "-" + languageTag + "@v1";
      addedTrainingDocuments.push({
        sourceId,languageTag,
        text:Array.from({length:8},() =>
          "Novel " + languageTag + " cross-source phrase reveals syntax relations and semantic context in work " + work + " training."
        ).join(" ")
      });
      internalHoldoutDocuments.push({
        sourceId,languageTag,
        text:Array.from({length:8},() =>
          "Shared " + languageTag + " baseline context and grammatical pattern. Novel " +
          languageTag + " cross-source phrase reveals syntax relations and semantic context in work " +
          work + " holdout."
        ).join(" ")
      });
    }
  }
  const baselineCheckpoint=trainRuntime30SpecialistCorpusProfiles(baselineDocuments);
  const candidateCheckpoint=trainRuntime30SpecialistCorpusProfiles([
    ...baselineDocuments,...addedTrainingDocuments
  ]);
  return {
    baselineCheckpoint,candidateCheckpoint,internalHoldoutDocuments,
    baselineTrainingSources:baselineDocuments.map(document=>({
      languageTag:document.languageTag,sourceId:document.sourceId
    })),
    candidateTrainingSourceVersions:addedTrainingDocuments.map(document=>document.sourceId)
  };
}

test("specialist selector retains only per-language improvements on two new-work internal holdouts",()=>{
  const fixture=createSpecialistInternalSelectionFixture();
  const selected=selectRuntime30SpecialistProfilesUsingInternalHoldout(fixture);
  assert.equal(selected.selectionScope,"per-work-new-source-internal-holdout");
  assert.equal(selected.independentHoldoutUsedForSelection,false);
  assert.equal(selected.promotionEligible,false);
  assert.ok(selected.retainedLanguageTags.includes("en"));
  assert.equal(selected.perLanguage.find(row=>row.languageTag==="en")?.decision,"retained");
  assert.equal(selected.checkpoint.languagesTrained,30);
  assert.equal(selected.checkpoint.documentsTrained,
    selected.checkpoint.languages.reduce((sum,profile)=>sum+profile.documentCount,0));
});

test("specialist selector rolls back a language without safe holdout improvement and retains accepted peers",()=>{
  const fixture=createSpecialistInternalSelectionFixture();
  const unrelated=trainRuntime30SpecialistCorpusProfiles([{
    sourceId:"unrelated-es@v1",languageTag:"es",
    text:Array.from({length:20},()=>"unrelated zyxw qqqq vvvv xxxxx zzzzz qqqqq!").join(" ")
  }]).languages[0];
  const candidateCheckpoint=Object.freeze({
    ...fixture.candidateCheckpoint,
    languages:Object.freeze(fixture.candidateCheckpoint.languages.map(profile=>
      profile.languageTag==="es"?unrelated:profile
    ))
  });
  const selected=selectRuntime30SpecialistProfilesUsingInternalHoldout({
    ...fixture,candidateCheckpoint
  });
  assert.ok(selected.rejectedLanguageTags.includes("es"));
  assert.ok(selected.retainedLanguageTags.includes("en"));
  assert.equal(selected.perLanguage.find(row=>row.languageTag==="es")?.decision,"rejected");
  assert.ok([
    "internal-holdout-regression",
    "no-measurable-internal-holdout-improvement"
  ].includes(selected.perLanguage.find(row=>row.languageTag==="es")?.reason));
  assert.deepEqual(
    selected.checkpoint.languages.find(profile=>profile.languageTag==="es")?.layers,
    fixture.baselineCheckpoint.languages.find(profile=>profile.languageTag==="es")?.layers
  );
});

test("specialist selector rejects changed profiles without enough new-work internal holdouts",()=>{
  const fixture=createSpecialistInternalSelectionFixture();
  const selected=selectRuntime30SpecialistProfilesUsingInternalHoldout({
    ...fixture,
    internalHoldoutDocuments:fixture.internalHoldoutDocuments.filter(document=>document.languageTag!=="en")
  });
  assert.ok(selected.rejectedLanguageTags.includes("en"));
  assert.equal(selected.perLanguage.find(row=>row.languageTag==="en")?.reason,"insufficient-new-work-internal-holdouts");
});

test("specialist selector refuses overlap between an internal holdout and baseline training source",()=>{
  const fixture=createSpecialistInternalSelectionFixture();
  const baselineSource=fixture.baselineTrainingSources[0];
  const leakingSourceId=baselineSource.sourceId;
  assert.throws(()=>selectRuntime30SpecialistProfilesUsingInternalHoldout({
    ...fixture,
    candidateTrainingSourceVersions:[...fixture.candidateTrainingSourceVersions,leakingSourceId],
    internalHoldoutDocuments:[{
      sourceId:leakingSourceId,languageTag:baselineSource.languageTag,text:"leaking baseline work"
    }]
  }),{code:"SPECIALIST_DISTRIBUTIONAL_EVALUATION_INVALID"});
});
