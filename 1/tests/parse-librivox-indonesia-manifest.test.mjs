import test from "node:test";
import assert from "node:assert/strict";
import { parseRuntime30LibriVoxIndonesiaManifest } from "../scripts/parse-librivox-indonesia-manifest.mjs";

test("selects Indonesian transcript rows and never returns other Indonesian-archipelago languages", () => {
  const manifest = [
    "file\tduration\ttranscript",
    "audio/ind/book-a/001.mp3\t4.2\tSelamat pagi.",
    "audio/jav/book-b/001.mp3\t3.1\tSugeng enjing.",
    "audio/sun/book-c/001.mp3\t5.0\tWilujeng enjing.",
    "audio/ind/book-a/002.mp3\t8\tApa kabar?"
  ].join("\n");
  const result = parseRuntime30LibriVoxIndonesiaManifest(manifest);
  assert.equal(result.selectedRowCount, 2);
  assert.deepEqual(result.rows.map(row => row.transcript), ["Selamat pagi.", "Apa kabar?"]);
  assert.deepEqual(result.languageRowCounts, { ind: 2, jav: 1, sun: 1 });
  assert.equal(JSON.stringify(result).includes("Sugeng enjing."), false);
});

test("accepts the full Indonesian directory name used by some archive exports", () => {
  const result = parseRuntime30LibriVoxIndonesiaManifest([
    "file\tduration\ttranscript",
    "audio/indonesian/book/1.mp3\t3\tSelamat datang."
  ].join("\n"));
  assert.equal(result.selectedRowCount, 1);
  assert.equal(result.rows[0].transcript, "Selamat datang.");
});

test("excludes Indonesian clips longer than 30 seconds without losing short clips", () => {
  const result = parseRuntime30LibriVoxIndonesiaManifest([
    "file\tduration\ttranscript",
    "audio/ind/book/short.mp3\t30\tKalimat pendek.",
    "audio/ind/book/long.mp3\t30.01\tKalimat panjang."
  ].join("\n"));
  assert.equal(result.selectedRowCount, 1);
  assert.equal(result.skippedLongIndonesianRowCount, 1);
  assert.equal(result.rows[0].file.endsWith("short.mp3"), true);
});

test("normalizes BOM and Windows line endings", () => {
  const result = parseRuntime30LibriVoxIndonesiaManifest("\uFEFFfile\tduration\ttranscript\r\naudio/ind/book/1.mp3\t2\tHalo.\r\n");
  assert.equal(result.rows[0].transcript, "Halo.");
});

test("rejects malformed headers, unsafe paths, duplicate files and missing Indonesian rows", () => {
  assert.throws(() => parseRuntime30LibriVoxIndonesiaManifest("path\tduration\ttext\naudio/ind/a/b.mp3\t1\tX"), { code: "LIBRIVOX_MANIFEST_INVALID" });
  assert.throws(() => parseRuntime30LibriVoxIndonesiaManifest("file\tduration\ttranscript\naudio/ind/../escape.mp3\t1\tX"), { code: "LIBRIVOX_PATH_INVALID" });
  assert.throws(() => parseRuntime30LibriVoxIndonesiaManifest("file\tduration\ttranscript\naudio/ind/a/1.mp3\t1\tX\naudio/ind/a/1.mp3\t1\tY"), { code: "LIBRIVOX_DUPLICATE_FILE" });
  assert.throws(() => parseRuntime30LibriVoxIndonesiaManifest("file\tduration\ttranscript\naudio/jav/a/1.mp3\t1\tX"), { code: "LIBRIVOX_INDONESIAN_ROWS_MISSING" });
});

test("rejects invalid durations and empty Indonesian transcripts", () => {
  assert.throws(() => parseRuntime30LibriVoxIndonesiaManifest("file\tduration\ttranscript\naudio/ind/a/1.mp3\tNaN\tX"), { code: "LIBRIVOX_DURATION_INVALID" });
  assert.throws(() => parseRuntime30LibriVoxIndonesiaManifest("file\tduration\ttranscript\naudio/ind/a/1.mp3\t1\t   "), { code: "LIBRIVOX_TRANSCRIPT_EMPTY" });
});
