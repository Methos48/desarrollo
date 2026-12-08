import test from "node:test";
import assert from "node:assert/strict";
import { parseRuntime30LibriVoxIndonesiaMetadata } from "../scripts/parse-librivox-indonesia-metadata.mjs";
const header = "path,sentence,reader,language";
const makeRows = (count = 25) => Array.from({length:count}, (_,i) =>
  "librivox-indonesia/indonesian/book/clip-" + i + ".mp3,Kalimat bahasa Indonesia " + i + ",reader-" + i + ",ind");
test("selects only Indonesian rows and discards transcripts from the other six languages", () => {
  const csv = [header, ...makeRows(25),
    "librivox-indonesia/javanese/book/a.mp3,Sugeng enjing,reader,jav",
    "librivox-indonesia/sundanese/book/b.mp3,Wilujeng enjing,reader,sun",
    "librivox-indonesia/balinese/book/c.mp3,Om swastiastu,reader,ban"].join("\n");
  const result = parseRuntime30LibriVoxIndonesiaMetadata(csv);
  assert.equal(result.selectedRowCount, 25);
  assert.equal(result.languageRowCounts.ind, 25);
  assert.equal(result.languageRowCounts.jav, 1);
  assert.equal(JSON.stringify(result).includes("Sugeng enjing"), false);
  assert.equal(JSON.stringify(result).includes("Wilujeng enjing"), false);
});
test("handles quoted commas, escaped quotes and line breaks inside transcript cells", () => {
  const csv = [header, ...makeRows(24),
    '"librivox-indonesia/indonesian/book/last.mp3","Ia berkata, ""selamat pagi"".\nLalu pergi.",reader,ind'].join("\n");
  const result = parseRuntime30LibriVoxIndonesiaMetadata(csv);
  assert.equal(result.selectedRowCount, 25);
  assert.match(result.rows.at(-1).sentence, /"selamat pagi"/u);
  assert.match(result.rows.at(-1).sentence, /\n/u);
});
test("rejects malformed headers, unsafe paths, duplicate paths and unknown language codes", () => {
  assert.throws(() => parseRuntime30LibriVoxIndonesiaMetadata("file,text,reader,language\n" + makeRows(25).join("\n")));
  assert.throws(() => parseRuntime30LibriVoxIndonesiaMetadata([header, ...makeRows(24), "librivox-indonesia/indonesian/../escape.mp3,X,reader,ind"].join("\n")), {code:"LIBRIVOX_PATH_INVALID"});
  assert.throws(() => parseRuntime30LibriVoxIndonesiaMetadata([header, ...makeRows(24), makeRows(1)[0]].join("\n")), {code:"LIBRIVOX_DUPLICATE_FILE"});
  assert.throws(() => parseRuntime30LibriVoxIndonesiaMetadata([header, ...makeRows(24), "librivox-indonesia/other/book/x.mp3,X,reader,zzz"].join("\n")), {code:"LIBRIVOX_LANGUAGE_INVALID"});
});
test("rejects language/path mismatches, empty transcripts and insufficient Indonesian rows", () => {
  assert.throws(() => parseRuntime30LibriVoxIndonesiaMetadata([header, ...makeRows(24), "librivox-indonesia/javanese/book/x.mp3,X,reader,ind"].join("\n")), {code:"LIBRIVOX_LANGUAGE_PATH_MISMATCH"});
  assert.throws(() => parseRuntime30LibriVoxIndonesiaMetadata([header, ...makeRows(24), "librivox-indonesia/indonesian/book/x.mp3,,reader,ind"].join("\n")), {code:"LIBRIVOX_TRANSCRIPT_INVALID"});
  assert.throws(() => parseRuntime30LibriVoxIndonesiaMetadata([header, ...makeRows(24)].join("\n")), {code:"LIBRIVOX_INDONESIAN_ROWS_MISSING"});
});
