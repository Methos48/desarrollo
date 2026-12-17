import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { chmod, mkdtemp, mkdir, readFile, realpath, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import test from "node:test";
import { extractRuntime30CommonVoiceTextCandidate } from "../scripts/extract-runtime30-common-voice-text.mjs";

async function makeArchive(files) {
  const root = await mkdtemp(join(tmpdir(), "runtime30-cv-fixture-"));
  for (const [path, text] of Object.entries(files)) {
    const target = join(root, path);
    await mkdir(join(target, ".."), {recursive:true});
    await writeFile(target, text, "utf8");
  }
  const archive = root + ".tar.gz";
  execFileSync("tar", ["-czf", archive, "-C", dirname(root), basename(root)], {stdio:"ignore"});
  const bytes = await readFile(archive);
  return {root, archive, bytes, sha256:createHash("sha256").update(bytes).digest("hex")};
}

async function privateOutputPath(t, label) {
  const directory=await mkdtemp(join(tmpdir(),"runtime30-cv-private-"+label+"-"));
  const output=join(directory,"candidate.jsonl");
  t.after(()=>rm(directory,{recursive:true,force:true}));
  return output;
}

async function cleanFixture(fixture) {
  await rm(fixture.root, {recursive:true,force:true});
  await rm(fixture.archive, {force:true});
}

test("extracts only currently used validated Scripted sentences and strips all non-text columns",async t=>{
  const tsv=[
    "sentence_id\tsentence\tvariant\tsentence_domain\tsource\tis_used\tclips_count\tclient_id\tage",
    "s-1\t你好，世界。\tcmn-TW\tgeneral\tuser-provided\ttrue\t12\tshould-not-appear\t40s",
    "s-2\t這句已退役。\tcmn-TW\tgeneral\tuser-provided\tfalse\t2\tsecret\t30s",
    "s-3\t你好，世界。\tcmn-TW\tgeneral\tuser-provided\ttrue\t4\tsecret\t20s"
  ].join("\n") + "\n";
  const fixture=await makeArchive({
    "cv-corpus-27.0-2026-09-11/zh-TW/validated_sentences.tsv":tsv,
    "cv-corpus-27.0-2026-09-11/zh-TW/clips/unused.mp3":"not extracted"
  });
  t.after(()=>cleanFixture(fixture));
  const output=await privateOutputPath(t,"scripted");
  const result=await extractRuntime30CommonVoiceTextCandidate({
    archivePath:fixture.archive,expectedArchiveSha256:fixture.sha256,expectedArchiveBytes:fixture.bytes.length,
    outputPath:output,datasetId:"cv-zh-tw",locale:"zh-TW",languageBase:"zh",datasetKind:"scripted-v27"
  });
  assert.equal(result.rows,1);
  assert.equal(result.filtered.retiredExcluded,1);
  assert.equal(result.filtered.duplicatesSkipped,1);
  assert.equal(result.privacyReviewRequired,true);
  assert.equal(result.allowlistEntryCreated,false);
  assert.equal(result.trainingAuthorized,false);
  const rows=(await readFile(output,"utf8")).trim().split("\n").map(JSON.parse);
  assert.equal(rows.length,1);
  assert.equal(rows[0].text,"你好，世界。");
  assert.equal(rows[0].locale,"zh-TW");
  assert.equal(rows[0].languageBase,"zh");
  assert.equal("client_id" in rows[0],false);
  assert.equal("age" in rows[0],false);
  assert.equal("sentence_id" in rows[0],false);
  assert.equal((await stat(output)).mode & 0o777,0o600);
  const manifest=JSON.parse(await readFile(output+".manifest.json","utf8"));
  assert.equal(manifest.archiveSha256,fixture.sha256);
  assert.equal(manifest.status,"extracted-private-candidate-not-authorized");
  assert.deepEqual(manifest.restrictions,["do-not-identify-speakers","do-not-rehost","do-not-reshare"]);
  await rm(output,{force:true});
  await rm(output+".manifest.json",{force:true});
});

test("extracts only clean train-split spontaneous transcriptions without speaker/audio/prompt fields",async t=>{
  const tsv=[
    "client_id\taudio_id\taudio_file\tduration_ms\tprompt_id\tprompt\ttranscription\tvotes\tage\tgender\tlanguage\tsplit\tchar_per_sec\tquality_tags\tis_edited",
    "client-secret\t1\ta.mp3\t5000\t10\tQuestion?\tΚυπριακή απάντηση.\t2\t30s\tfemale\tCypriot Greek\ttrain\t8\t\t1",
    "client-secret-2\t2\tb.mp3\t5000\t10\tQuestion?\tΔοκιμαστικό.\t2\t40s\tmale\tCypriot Greek\tdev\t8\t\t0",
    "client-secret-3\t3\tc.mp3\t5000\t10\tQuestion?\tΆλλο.\t2\t40s\tmale\tCypriot Greek\ttest\t8\t\t0",
    "client-secret-4\t4\td.mp3\t5000\t10\tQuestion?\tΜε προβληματική γραφή.\t2\t40s\tmale\tCypriot Greek\ttrain\t8\tnon-allowed-script\t0"
  ].join("\n") + "\n";
  const fixture=await makeArchive({
    "sps-corpus-5.0-2026-09-11-el-CY/ss-corpus-el-CY.tsv":tsv,
    "sps-corpus-5.0-2026-09-11-el-CY/audios/clip.mp3":"not extracted"
  });
  t.after(()=>cleanFixture(fixture));
  const output=await privateOutputPath(t,"spontaneous");
  const result=await extractRuntime30CommonVoiceTextCandidate({
    archivePath:fixture.archive,expectedArchiveSha256:fixture.sha256,expectedArchiveBytes:fixture.bytes.length,
    outputPath:output,datasetId:"cv-el-cy",locale:"el-CY",languageBase:"el",datasetKind:"spontaneous-v5",
    expectedLanguageName:"Cypriot Greek"
  });
  assert.equal(result.rows,1);
  assert.equal(result.filtered.rowsRead,4);
  assert.equal(result.filtered.nonTrainSplit,2);
  assert.equal(result.filtered.qualityTagged,1);
  const rows=(await readFile(output,"utf8")).trim().split("\n").map(JSON.parse);
  assert.equal(rows[0].text,"Κυπριακή απάντηση.");
  assert.equal(rows[0].split,"train");
  for(const field of ["client_id","audio_id","audio_file","age","gender","prompt","prompt_id","quality_tags","votes"]) {
    assert.equal(field in rows[0],false);
  }
  assert.equal(result.allowlistEntryCreated,false);
  assert.equal(result.trainingAuthorized,false);
  await rm(output,{force:true});
  await rm(output+".manifest.json",{force:true});
});

test("rejects spontaneous archives whose directory locale suffix does not match the requested locale",async t=>{
  const tsv=[
    "client_id\taudio_id\taudio_file\tduration_ms\tprompt_id\tprompt\ttranscription\tvotes\tage\tgender\tlanguage\tsplit\tchar_per_sec\tquality_tags\tis_edited",
    "client-secret\t1\ta.mp3\t5000\t10\tQuestion?\tGreek text.\t2\t30s\tfemale\tGreek\ttrain\t8\t\t1"
  ].join("\n")+"\n";
  const fixture=await makeArchive({
    "sps-corpus-5.0-2026-09-11-el-GR/ss-corpus-el-CY.tsv":tsv
  });
  t.after(()=>cleanFixture(fixture));
  const output=await privateOutputPath(t,"spontaneous-locale-mismatch");
  await assert.rejects(()=>extractRuntime30CommonVoiceTextCandidate({
    archivePath:fixture.archive,expectedArchiveSha256:fixture.sha256,expectedArchiveBytes:fixture.bytes.length,
    outputPath:output,datasetId:"cv-el-cy",locale:"el-CY",languageBase:"el",datasetKind:"spontaneous-v5",
    expectedLanguageName:"Cypriot Greek"
  }),error=>error.code==="CV_ARCHIVE_MEMBER_AMBIGUOUS");
  await assert.rejects(()=>stat(output));
});

test("rejects a mismatched archive hash before reading any corpus text",async t=>{
  const fixture=await makeArchive({
    "cv-corpus-27.0-2026-09-11/zh-TW/validated_sentences.tsv":
      "sentence_id\tsentence\tvariant\tsentence_domain\tsource\tis_used\tclips_count\ns1\t文本\tcmn-TW\tgeneral\tsource\ttrue\t1\n"
  });
  t.after(()=>cleanFixture(fixture));
  const output=await privateOutputPath(t,"bad-hash");
  await assert.rejects(()=>extractRuntime30CommonVoiceTextCandidate({
    archivePath:fixture.archive,expectedArchiveSha256:"0".repeat(64),expectedArchiveBytes:fixture.bytes.length,
    outputPath:output,datasetId:"cv-zh-tw",locale:"zh-TW",languageBase:"zh",datasetKind:"scripted-v27"
  }),error=>error.code==="CV_ARCHIVE_SHA256_MISMATCH");
  await assert.rejects(()=>stat(output));
});

test("rejects an archive whose locale does not match the requested locale",async t=>{
  const fixture=await makeArchive({
    "cv-corpus-27.0-2026-09-11/zh-HK/validated_sentences.tsv":
      "sentence_id\tsentence\tvariant\tsentence_domain\tsource\tis_used\tclips_count\ns1\t文本\tzh-HK\tgeneral\tsource\ttrue\t1\n"
  });
  t.after(()=>cleanFixture(fixture));
  const output=await privateOutputPath(t,"locale-mismatch");
  await assert.rejects(()=>extractRuntime30CommonVoiceTextCandidate({
    archivePath:fixture.archive,expectedArchiveSha256:fixture.sha256,expectedArchiveBytes:fixture.bytes.length,
    outputPath:output,datasetId:"cv-zh-tw",locale:"zh-TW",languageBase:"zh",datasetKind:"scripted-v27"
  }),error=>error.code==="CV_ARCHIVE_MEMBER_AMBIGUOUS");
  await assert.rejects(()=>stat(output));
});


test("refuses a shared system temporary directory instead of changing its permissions",async t=>{
  const fixture=await makeArchive({
    "cv-corpus-27.0-2026-09-11/zh-TW/validated_sentences.tsv":
      "sentence_id\\tsentence\\tvariant\\tsentence_domain\\tsource\\tis_used\\tclips_count\\ns1\\t文本\\tcmn-TW\\tgeneral\\tsource\\ttrue\\t1\\n"
  });
  t.after(()=>cleanFixture(fixture));
  const output=join(tmpdir(),"runtime30-cv-shared-output-"+Date.now()+".jsonl");
  await assert.rejects(()=>extractRuntime30CommonVoiceTextCandidate({
    archivePath:fixture.archive,expectedArchiveSha256:fixture.sha256,expectedArchiveBytes:fixture.bytes.length,
    outputPath:output,datasetId:"cv-zh-tw",locale:"zh-TW",languageBase:"zh",datasetKind:"scripted-v27"
  }),error=>error.code==="CV_OUTPUT_DIRECTORY_NOT_PRIVATE");
});

test("refuses archives and extracted text inside the public Git working tree",async t=>{
  const fixture=await makeArchive({
    "cv-corpus-27.0-2026-09-11/zh-TW/validated_sentences.tsv":
      "sentence_id\tsentence\tvariant\tsentence_domain\tsource\tis_used\tclips_count\ns1\t文本\tcmn-TW\tgeneral\tsource\ttrue\t1\n"
  });
  t.after(()=>cleanFixture(fixture));
  await assert.rejects(()=>extractRuntime30CommonVoiceTextCandidate({
    archivePath:fixture.archive,expectedArchiveSha256:fixture.sha256,expectedArchiveBytes:fixture.bytes.length,
    outputPath:resolve("data","should-not-exist.jsonl"),datasetId:"cv-zh-tw",locale:"zh-TW",languageBase:"zh",datasetKind:"scripted-v27"
  }),error=>error.code==="CV_OUTPUT_MUST_STAY_PRIVATE");
});
