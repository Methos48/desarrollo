const MAX_BYTES = 8 * 1024 * 1024;
const MAX_ROWS = 20_000;
const LANGUAGE_DIRECTORIES = Object.freeze({
  ace: new Set(["ace","acehnese"]),
  bal: new Set(["bal","balinese"]),
  ban: new Set(["bal","balinese"]),
  bug: new Set(["bug","buginese"]),
  ind: new Set(["id","ind","indonesia","indonesian"]),
  min: new Set(["min","minangkabau"]),
  jav: new Set(["jav","javanese"]),
  sun: new Set(["sun","sundanese"]),
});
const ALLOWED_LANGUAGES = new Set([...Object.keys(LANGUAGE_DIRECTORIES), "id"]);
const CANONICAL_LANGUAGE = Object.freeze({ id: "ind" });
function invalid(message, code = "LIBRIVOX_METADATA_INVALID") {
  throw Object.assign(new Error(message), { code });
}
function parseCsv(value) {
  const rows = [];
  let row = [], field = "", quoted = false, closedQuote = false;
  for (let i = 0; i < value.length; i++) {
    const char = value[i];
    if (quoted) {
      if (char === '"') {
        if (value[i + 1] === '"') { field += '"'; i++; }
        else { quoted = false; closedQuote = true; }
      } else field += char;
      continue;
    }
    if (closedQuote && char !== "," && char !== "\r" && char !== "\n") invalid("Unexpected character after a quoted CSV field.");
    if (char === '"' && field.length === 0 && !closedQuote) quoted = true;
    else if (char === ",") { row.push(field); field = ""; closedQuote = false; }
    else if (char === "\n" || char === "\r") {
      if (char === "\r" && value[i + 1] === "\n") i++;
      row.push(field);
      if (row.some(cell => cell.length > 0)) rows.push(row);
      row = []; field = ""; closedQuote = false;
      if (rows.length > MAX_ROWS + 1) invalid("CSV contains too many rows.", "LIBRIVOX_ROW_LIMIT");
    } else {
      if (closedQuote) invalid("Unexpected character after a quoted CSV field.");
      field += char;
    }
  }
  if (quoted) invalid("CSV ends inside a quoted field.");
  if (field.length || row.length) { row.push(field); if (row.some(cell => cell.length > 0)) rows.push(row); }
  return rows;
}
function validateRelativeAudioPath(value) {
  if (typeof value !== "string" || value.length === 0 ||
      value.includes("\\") || value.startsWith("/") ||
      /^[a-z]+:\/\//iu.test(value)) {
    invalid("LibriVox metadata contains an unsafe relative audio path.", "LIBRIVOX_PATH_INVALID");
  }
  const parts = value.split("/");
  if (parts.some(part => part === "" || part === "." || part === "..") ||
      !parts.at(-1).toLowerCase().endsWith(".mp3")) {
    invalid("LibriVox metadata path is not a safe relative audio path.", "LIBRIVOX_PATH_INVALID");
  }
  const hasArchivePrefix = parts[0].toLowerCase() === "librivox-indonesia";
  let directoryIndex = hasArchivePrefix ? 1 : 0;
  // The pinned source is metadata_train.csv.gz, whose paths are relative to
  // the training split and therefore begin with the exact "train/" prefix.
  // Accept that one partition only; validation/test folders remain rejected.
  if (parts[directoryIndex]?.toLowerCase() === "train") directoryIndex++;
  if (parts.length < directoryIndex + 2) {
    invalid("LibriVox metadata path is missing its language directory or audio filename.", "LIBRIVOX_PATH_INVALID");
  }
  const directory = parts[directoryIndex].normalize("NFC").trim().toLowerCase();
  const knownDirectory = Object.values(LANGUAGE_DIRECTORIES).some(allowed => allowed.has(directory));
  if (!knownDirectory) {
    // Expose only a short sanitized path-segment token, never the full path or
    // transcript, so a newly observed public language folder can be audited.
    const safeDirectory = /^[a-z0-9_-]{1,40}$/u.test(directory) ? directory : "<non-ascii-or-invalid>";
    invalid("LibriVox metadata path has an unrecognized language directory token: " + safeDirectory + ".", "LIBRIVOX_PATH_INVALID");
  }
  return directory;
}
export function parseRuntime30LibriVoxIndonesiaMetadata(value) {
  if (typeof value !== "string" || value.length === 0 || Buffer.byteLength(value, "utf8") > MAX_BYTES) invalid("Metadata CSV must be non-empty UTF-8 and no larger than 8 MiB.");
  const rows = parseCsv(value.replace(/^\uFEFF/u, ""));
  if (rows.length < 2 || rows.length - 1 > MAX_ROWS) invalid("Metadata CSV row count is outside the supported range.");
  const header = rows.shift().map(cell => cell.trim().toLowerCase());
  const required = ["path","sentence","reader","language"];
  if (header.length !== required.length ||
      new Set(header).size !== required.length ||
      required.some(name => !header.includes(name))) {
    invalid("Metadata CSV header must contain exactly path,language,reader,sentence.");
  }
  const column = Object.fromEntries(required.map(name => [name, header.indexOf(name)]));
  const languageRowCounts = Object.create(null), selected = [], seen = new Set();
  for (let index = 0; index < rows.length; index++) {
    const cells = rows[index];
    if (cells.length !== header.length) invalid("Metadata CSV row " + (index + 2) + " has the wrong column count.");
    const audioPath = cells[column.path].trim();
    const sentence = cells[column.sentence];
    const reader = cells[column.reader];
    const languageRaw = cells[column.language];
    const languageTag = languageRaw.trim().toLowerCase();
    if (!ALLOWED_LANGUAGES.has(languageTag)) invalid("Metadata CSV contains an unrecognized language code.", "LIBRIVOX_LANGUAGE_INVALID");
    const language = CANONICAL_LANGUAGE[languageTag] ?? languageTag;
    languageRowCounts[language] = (languageRowCounts[language] ?? 0) + 1;
    // LibriVox metadata uses the ISO 639-1 tag "id"; RUNTIME-30's base
    // catalog uses ISO 639-3 "ind". Normalize before selecting the authorized
    // Indonesian transcript subset. All other language rows are discarded.
    if (language !== "ind") continue;
    const directory = validateRelativeAudioPath(audioPath);
    if (!LANGUAGE_DIRECTORIES.ind.has(directory)) invalid("Indonesian language label does not match the audio directory.", "LIBRIVOX_LANGUAGE_PATH_MISMATCH");
    if (seen.has(audioPath)) invalid("Metadata CSV contains a duplicate Indonesian audio path.", "LIBRIVOX_DUPLICATE_FILE");
    seen.add(audioPath);
    const transcript = sentence.trim();
    if (!transcript || transcript.length > 4000 || !reader.trim()) invalid("Indonesian metadata row has an empty or oversized transcript/reader.", "LIBRIVOX_TRANSCRIPT_INVALID");
    selected.push(Object.freeze({ path: audioPath, sentence: transcript }));
  }
  if (selected.length < 25) invalid("Metadata CSV has fewer than 25 Indonesian transcript rows.", "LIBRIVOX_INDONESIAN_ROWS_MISSING");
  return Object.freeze({ schemaVersion:"runtime30-librivox-indonesia-csv/1.0.0", selectedLanguage:"ind", selectedRowCount:selected.length, languageRowCounts:Object.freeze({...languageRowCounts}), rows:Object.freeze(selected) });
}
