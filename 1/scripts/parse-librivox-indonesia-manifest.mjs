/**
 * Strict, text-only parser for the LibriVox-Indonesia manifest candidate.
 * This is NOT an acquisition/training adapter. Rights approval, archive and
 * manifest hash verification, and registry admission are still mandatory.
 */
const MAX_MANIFEST_BYTES = 64 * 1024 * 1024;
const MAX_MANIFEST_ROWS = 100_000;
const INDONESIAN_DIRECTORY_ALIASES = new Set(["ind", "indonesian"]);

function invalid(message, code = "LIBRIVOX_MANIFEST_INVALID") {
  throw Object.assign(new Error(message), { code });
}

function parseRow(line, lineNumber) {
  const first = line.indexOf("\t");
  const second = first < 0 ? -1 : line.indexOf("\t", first + 1);
  if (first < 1 || second < 0) {
    invalid("Manifest row " + lineNumber + " must contain file, duration and transcript columns.");
  }
  return {
    file: line.slice(0, first),
    duration: line.slice(first + 1, second),
    transcript: line.slice(second + 1)
  };
}

function resolveManifestLanguage(file) {
  if (typeof file !== "string" || file.length === 0 || file.includes("\\") ||
      file.startsWith("/") || /^[a-z]+:\/\//iu.test(file)) {
    invalid("Manifest file path is not a safe relative archive path.", "LIBRIVOX_PATH_INVALID");
  }
  const parts = file.split("/");
  if (parts.length < 4 || parts[0] !== "audio" ||
      parts.some(part => part === "" || part === "." || part === "..")) {
    invalid("Manifest file path must be audio/<language>/<book>/<clip>.", "LIBRIVOX_PATH_INVALID");
  }
  if (!parts.at(-1).toLowerCase().endsWith(".mp3")) {
    invalid("Manifest audio entries must point to MP3 files.", "LIBRIVOX_PATH_INVALID");
  }
  return parts[1].toLowerCase();
}

/**
 * Parse file<TAB>duration<TAB>transcript rows and retain only audio/ind/ or audio/indonesian/.
 * Non-Indonesian transcript values are never returned or copied to the result.
 */
export function parseRuntime30LibriVoxIndonesiaManifest(value) {
  if (typeof value !== "string" || value.length === 0 ||
      Buffer.byteLength(value, "utf8") > MAX_MANIFEST_BYTES) {
    invalid("Manifest must be a non-empty UTF-8 string within the 64 MiB limit.");
  }
  const normalized = value.replace(/^\uFEFF/u, "").replace(/\r\n?/gu, "\n");
  const lines = normalized.split("\n");
  while (lines.length && lines.at(-1) === "") lines.pop();
  if (lines.length < 2 || lines.length - 1 > MAX_MANIFEST_ROWS) {
    invalid("Manifest row count is outside the supported range.");
  }
  const header = lines.shift().split("\t");
  if (header.length !== 3 || header[0] !== "file" ||
      header[1] !== "duration" || header[2] !== "transcript") {
    invalid("Manifest header must be exactly file, duration, transcript.");
  }

  const selected = [];
  const seenFiles = new Set();
  const languageRowCounts = Object.create(null);
  let overThirtySeconds = 0;
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    if (line.length === 0) continue;
    const row = parseRow(line, index + 2);
    const language = resolveManifestLanguage(row.file);
    languageRowCounts[language] = (languageRowCounts[language] ?? 0) + 1;
    const duration = Number(row.duration);
    if (!Number.isFinite(duration) || duration <= 0 || duration > 3600) {
      invalid("Manifest row " + (index + 2) + " has an invalid duration.", "LIBRIVOX_DURATION_INVALID");
    }
    if (!INDONESIAN_DIRECTORY_ALIASES.has(language)) continue;
    if (seenFiles.has(row.file)) {
      invalid("Manifest contains a duplicate Indonesian audio path.", "LIBRIVOX_DUPLICATE_FILE");
    }
    seenFiles.add(row.file);
    const transcript = row.transcript.trim();
    if (transcript.length === 0) {
      invalid("Indonesian manifest row " + (index + 2) + " has an empty transcript.", "LIBRIVOX_TRANSCRIPT_EMPTY");
    }
    if (duration > 30) {
      overThirtySeconds++;
      continue;
    }
    selected.push(Object.freeze({
      file: row.file,
      durationSeconds: duration,
      transcript
    }));
  }
  if (selected.length === 0) {
    invalid("Manifest contains no eligible Indonesian transcript rows.", "LIBRIVOX_INDONESIAN_ROWS_MISSING");
  }
  return Object.freeze({
    schemaVersion: "runtime30-librivox-indonesia-manifest/1.0.0",
    selectedLanguageDirectories: Object.freeze(["ind", "indonesian"]),
    selectedRowCount: selected.length,
    skippedLongIndonesianRowCount: overThirtySeconds,
    languageRowCounts: Object.freeze({ ...languageRowCounts }),
    rows: Object.freeze(selected)
  });
}
