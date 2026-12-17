import test from "node:test";
import assert from "node:assert/strict";
import { parseRuntime30LibriVoxIndonesiaMetadata } from "../scripts/parse-librivox-indonesia-metadata.mjs";
const header = "path,language,reader,sentence";
const makeRows = (count = 25) => Array.from({length:count}, (_,i) =>
  "indonesian/book/clip-" + i + ".mp3,id,reader-" + i + ",Kalimat bahasa Indonesia " + i);
test("normalizes the dataset-native ISO 639-1 id tag to runtime ISO 639-3 ind", () => {
  const native = [header, ...makeRows(25)].join("\n");
  const result = parseRuntime30LibriVoxIndonesiaMetadata(native);
  assert.equal(result.selectedLanguage,"ind");
  assert.equal(result.selectedRowCount,25);
  assert.equal(result.languageRowCounts.ind,25);
});
test("continues to accept the canonical ISO 639-3 ind alias", () => {
  const canonical = [header, ...Array.from({length:25}, (_,i) =>
    "indonesian/book/clip-" + i + ".mp3,ind,reader-" + i + ",Kalimat kanonis " + i)].join("\n");
  assert.equal(parseRuntime30LibriVoxIndonesiaMetadata(canonical).selectedRowCount,25);
});
test("selects only Indonesian rows and discards transcripts from the other six languages", () => {
  const csv = [header, ...makeRows(25),
    "javanese/book/a.mp3,jav,reader,Sugeng enjing",
    "sundanese/book/b.mp3,sun,reader,Wilujeng enjing",
    "balinese/book/c.mp3,ban,reader,Om swastiastu"].join("\n");
  const result = parseRuntime30LibriVoxIndonesiaMetadata(csv);
  assert.equal(result.selectedRowCount, 25);
  assert.equal(result.languageRowCounts.ind, 25);
  assert.equal(result.languageRowCounts.jav, 1);
  assert.equal(JSON.stringify(result).includes("Sugeng enjing"), false);
  assert.equal(JSON.stringify(result).includes("Wilujeng enjing"), false);
});
test("discards excluded-language rows before inspecting their audio paths or transcripts", () => {
  const csv = [header, ...makeRows(25),
    ",jav,reader,excluded transcript",
    "not-an-audio-path,bal,reader,also excluded"].join("\n");
  const result = parseRuntime30LibriVoxIndonesiaMetadata(csv);
  assert.equal(result.selectedRowCount,25);
  assert.equal(result.languageRowCounts.jav,1);
  assert.equal(result.languageRowCounts.bal,1);
  assert.equal(JSON.stringify(result).includes("excluded transcript"),false);
  assert.equal(JSON.stringify(result).includes("also excluded"),false);
});
test("handles quoted commas, escaped quotes and line breaks inside transcript cells", () => {
  const csv = [header, ...makeRows(24),
    '"indonesian/book/last.mp3",ind,reader,"Ia berkata, ""selamat pagi"".\nLalu pergi."'].join("\n");
  const result = parseRuntime30LibriVoxIndonesiaMetadata(csv);
  assert.equal(result.selectedRowCount, 25);
  assert.match(result.rows.at(-1).sentence, /"selamat pagi"/u);
  assert.match(result.rows.at(-1).sentence, /\n/u);
});
test("accepts only documented Indonesian path aliases with or without the archive prefix", () => {
  for (const directory of ["id","ind","indonesia","indonesian"]) {
    const relative = ["path,language,reader,sentence", ...Array.from({length:25}, (_,i) =>
      directory + "/clip-" + i + ".mp3,id,reader-" + i + ",Kalimat valid " + i)].join("\n");
    const prefixed = ["path,language,reader,sentence", ...Array.from({length:25}, (_,i) =>
      "librivox-indonesia/" + directory + "/book/clip-" + i + ".mp3,id,reader-" + i + ",Kalimat valid " + i)].join("\n");
    assert.equal(parseRuntime30LibriVoxIndonesiaMetadata(relative).selectedRowCount,25,directory);
    assert.equal(parseRuntime30LibriVoxIndonesiaMetadata(prefixed).selectedRowCount,25,directory);
  }
});
test("accepts only the pinned training split prefix before Indonesian language folders", () => {
  const training = [header, ...makeRows(25).map(row =>
    row.replace(/^indonesian\//u, "train/indonesian/")
  )].join("\n");
  const archivedTraining = [header, ...makeRows(25).map(row =>
    row.replace(/^indonesian\//u, "librivox-indonesia/train/indonesian/")
  )].join("\n");
  assert.equal(parseRuntime30LibriVoxIndonesiaMetadata(training).selectedRowCount, 25);
  assert.equal(parseRuntime30LibriVoxIndonesiaMetadata(archivedTraining).selectedRowCount, 25);

  const unapprovedPartition = [header, ...makeRows(24),
    "validation/indonesian/book/clip-24.mp3,id,reader-24,Kalimat tidak diizinkan"
  ].join("\n");
  assert.throws(() => parseRuntime30LibriVoxIndonesiaMetadata(unapprovedPartition), {
    code: "LIBRIVOX_PATH_INVALID"
  });
  const nestedPartition = [header, ...makeRows(24),
    "train/train/indonesian/book/clip-24.mp3,id,reader-24,Kalimat tidak diizinkan"
  ].join("\n");
  assert.throws(() => parseRuntime30LibriVoxIndonesiaMetadata(nestedPartition), {
    code: "LIBRIVOX_PATH_INVALID"
  });
});
test("maps validated columns by header name when a pinned CSV uses a different order", () => {
  const reordered = ["sentence,reader,path,language", ...makeRows(25).map(row => {
    const [audioPath, language, reader, sentence] = row.split(",");
    return [sentence, reader, audioPath, language].join(",");
  })].join("\n");
  const result = parseRuntime30LibriVoxIndonesiaMetadata(reordered);
  assert.equal(result.selectedRowCount, 25);
  assert.match(result.rows[0].sentence, /^Kalimat bahasa Indonesia 0$/u);
});
test("rejects malformed headers, unsafe paths, duplicate paths and unknown language codes", () => {
  assert.throws(() => parseRuntime30LibriVoxIndonesiaMetadata("file,text,reader,language\n" + makeRows(25).join("\n")));
  assert.throws(() => parseRuntime30LibriVoxIndonesiaMetadata([header, ...makeRows(24), "indonesian/../escape.mp3,ind,reader,X"].join("\n")), {code:"LIBRIVOX_PATH_INVALID"});
  assert.throws(() => parseRuntime30LibriVoxIndonesiaMetadata([header, ...makeRows(24), makeRows(1)[0]].join("\n")), {code:"LIBRIVOX_DUPLICATE_FILE"});
  assert.throws(() => parseRuntime30LibriVoxIndonesiaMetadata([header, ...makeRows(24), "indonesian/book/x.mp3,zzz,reader,X"].join("\n")), {code:"LIBRIVOX_LANGUAGE_INVALID"});
});
test("reports only a sanitized unknown path segment and never includes transcript text", () => {
  const hiddenSentence = "PRIVATE_SENTENCE_MUST_NOT_APPEAR_IN_ERRORS";
  const row = "unapproved-folder/book/x.mp3,id,reader," + hiddenSentence;
  assert.throws(() => parseRuntime30LibriVoxIndonesiaMetadata([header, ...makeRows(24), row].join("\n")), error => {
    assert.equal(error.code,"LIBRIVOX_PATH_INVALID");
    assert.match(error.message,/unapproved-folder/u);
    assert.doesNotMatch(error.message,/PRIVATE_SENTENCE/u);
    return true;
  });
});
test("trims surrounding whitespace from approved path metadata", () => {
  const rows = makeRows(25);
  rows[0] = "  " + rows[0].replace("id,reader","id,reader") + "  ";
  assert.equal(parseRuntime30LibriVoxIndonesiaMetadata([header,...rows].join("\n")).selectedRowCount,25);
});
test("rejects language/path mismatches, empty transcripts and insufficient Indonesian rows", () => {
  assert.throws(() => parseRuntime30LibriVoxIndonesiaMetadata([header, ...makeRows(24), "javanese/book/x.mp3,ind,reader,X"].join("\n")), {code:"LIBRIVOX_LANGUAGE_PATH_MISMATCH"});
  assert.throws(() => parseRuntime30LibriVoxIndonesiaMetadata([header, ...makeRows(24), "indonesian/book/x.mp3,ind,reader,"].join("\n")), {code:"LIBRIVOX_TRANSCRIPT_INVALID"});
  assert.throws(() => parseRuntime30LibriVoxIndonesiaMetadata([header, ...makeRows(24)].join("\n")), {code:"LIBRIVOX_INDONESIAN_ROWS_MISSING"});
});
