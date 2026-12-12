import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { chmod, mkdir, readFile, realpath, stat, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { basename, dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const execFileAsync = promisify(execFile);
const PROJECT_ROOT = resolve(fileURLToPath(new URL("../", import.meta.url)));
const MAX_ARCHIVE_BYTES = 8 * 1024 * 1024 * 1024;
const MAX_TSV_BYTES = 96 * 1024 * 1024;
const MAX_ROWS = 500_000;
const TEXT_SCHEMA = "runtime30-common-voice-text-candidate/1";

function fail(message, code) {
  throw Object.assign(new Error(message), { code });
}

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

async function hashFile(filePath) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(filePath)) hash.update(chunk);
  return hash.digest("hex");
}

function isWithin(root, target) {
  const rel = relative(root, target);
  return rel === "" || (!rel.startsWith(".." + sep) && rel !== ".." && !isAbsolute(rel));
}

function parseTsvRecords(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"' && field.length === 0) {
      quoted = true;
    } else if (ch === "\t") {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field.endsWith("\r") ? field.slice(0, -1) : field);
      if (!(row.length === 1 && row[0] === "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (quoted) fail("TSV parsing stopped at an unterminated quoted field.", "CV_TSV_QUOTE_INVALID");
  if (field.length > 0 || row.length > 0) {
    row.push(field.endsWith("\r") ? field.slice(0, -1) : field);
    rows.push(row);
  }
  return rows;
}

function recordsFromTsv(buffer, requiredColumns) {
  if (buffer.byteLength > MAX_TSV_BYTES) fail("The selected TSV exceeds the private extraction size limit.", "CV_TSV_TOO_LARGE");
  let text = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const rows = parseTsvRecords(text);
  if (rows.length === 0) fail("The selected TSV is empty.", "CV_TSV_EMPTY");
  const headers = rows[0];
  if (new Set(headers).size !== headers.length) fail("TSV contains duplicate column headers.", "CV_TSV_DUPLICATE_HEADER");
  const positions = new Map(headers.map((name, index) => [name, index]));
  const missing = requiredColumns.filter(name => !positions.has(name));
  if (missing.length > 0) fail("TSV is missing required fields: " + missing.join(", "), "CV_TSV_REQUIRED_FIELD_MISSING");
  if (rows.length - 1 > MAX_ROWS) fail("The TSV exceeds the maximum row count.", "CV_TSV_TOO_MANY_ROWS");
  const output = [];
  for (let rowIndex = 1; rowIndex < rows.length; rowIndex++) {
    const cells = rows[rowIndex];
    if (cells.length !== headers.length) {
      fail("TSV row " + (rowIndex + 1) + " has " + cells.length + " fields; expected " + headers.length + ".", "CV_TSV_ROW_WIDTH_INVALID");
    }
    const record = Object.create(null);
    for (const name of requiredColumns) record[name] = cells[positions.get(name)];
    output.push(record);
  }
  return output;
}

async function listArchiveMembers(archivePath) {
  let stdout;
  try {
    ({ stdout } = await execFileAsync("tar", ["-tzf", archivePath], {
      encoding: "utf8",
      maxBuffer: 32 * 1024 * 1024,
      windowsHide: true
    }));
  } catch {
    fail("The official archive could not be listed as a readable gzip tar.", "CV_ARCHIVE_INVALID");
  }
  return stdout.split(/\r?\n/u).filter(Boolean).map(raw => ({raw, normalized: normalizeArchiveMember(raw)})).filter(item => item.normalized !== null);
}

function normalizeArchiveMember(member) {
  if (typeof member !== "string" || member.includes("\\") || member.startsWith("/")) {
    fail("Archive contains an unsafe member path.", "CV_ARCHIVE_PATH_UNSAFE");
  }
  let normalized = member;
  while (normalized.startsWith("./")) normalized = normalized.slice(2);
  if (normalized === "" || normalized === ".") return null;
  if (normalized.split("/").some(part => part === ".." || part === ".")) {
    fail("Archive contains an unsafe member path.", "CV_ARCHIVE_PATH_UNSAFE");
  }
  return normalized;
}

function selectExactMember(members, kind, locale) {
  const leaf = kind === "scripted"
    ? "validated_sentences.tsv"
    : "ss-corpus-" + locale + ".tsv";
  const matches = members.filter(({normalized}) => {
    const parts = normalized.split("/");
    const localePathMatches = kind === "scripted"
      ? parts.includes(locale)
      : parts.some(part => part.startsWith("sps-corpus-5.0-") && part.endsWith("-" + locale));
    return basename(normalized) === leaf && localePathMatches;
  });
  if (matches.length !== 1) {
    fail("Archive must contain exactly one locale-matched " + leaf + "; found " + matches.length + ".", "CV_ARCHIVE_MEMBER_AMBIGUOUS");
  }
  const member = matches[0].raw;
  const normalized = matches[0].normalized;
  if (kind === "scripted" && !normalized.includes("cv-corpus-27.0-")) {
    fail("Scripted archive member does not identify the pinned Common Voice 27.0 release.", "CV_ARCHIVE_RELEASE_MISMATCH");
  }
  if (kind === "spontaneous" && !normalized.includes("sps-corpus-5.0-")) {
    fail("Spontaneous archive member does not identify the pinned Common Voice 5.0 release.", "CV_ARCHIVE_RELEASE_MISMATCH");
  }
  return member;
}

async function readExactArchiveMember(archivePath, member) {
  try {
    const { stdout } = await execFileAsync("tar", ["-xOzf", archivePath, "--", member], {
      encoding: "buffer",
      maxBuffer: MAX_TSV_BYTES,
      windowsHide: true
    });
    if (!Buffer.isBuffer(stdout)) fail("Archive extraction did not return bytes.", "CV_ARCHIVE_MEMBER_READ_FAILED");
    return stdout;
  } catch (error) {
    if (error?.code?.startsWith?.("CV_")) throw error;
    fail("The selected text-only member could not be read from the archive.", "CV_ARCHIVE_MEMBER_READ_FAILED");
  }
}

function cleanText(value, field) {
  if (typeof value !== "string") fail(field + " is not text.", "CV_TEXT_INVALID");
  const text = value.normalize("NFC");
  if (text.length === 0 || text.trim().length === 0) return "";
  if (text.includes("\u0000") || /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(text)) {
    fail(field + " contains invalid Unicode.", "CV_TEXT_UNICODE_INVALID");
  }
  return text;
}

function privateJsonlRow(row, base) {
  return JSON.stringify({
    schema: TEXT_SCHEMA,
    datasetId: base.datasetId,
    release: base.release,
    locale: base.locale,
    languageBase: base.languageBase,
    recordIdSha256: row.recordIdSha256,
    text: row.text,
    ...(row.source === undefined ? {} : { source: row.source }),
    ...(row.variant === undefined ? {} : { variant: row.variant }),
    ...(row.sentenceDomain === undefined ? {} : { sentenceDomain: row.sentenceDomain }),
    ...(row.clipsCount === undefined ? {} : { clipsCount: row.clipsCount }),
    ...(row.split === undefined ? {} : { split: row.split }),
    ...(row.isEdited === undefined ? {} : { isEdited: row.isEdited })
  });
}

function buildScriptedRows(records, base) {
  const required = ["sentence_id", "sentence", "variant", "sentence_domain", "source", "is_used", "clips_count"];
  const rows = recordsFromTsv(records, required);
  const seenIds = new Set();
  const seenText = new Set();
  const output = [];
  let retired = 0;
  let duplicates = 0;
  for (const row of rows) {
    if (row.is_used !== "true") {
      retired++;
      continue;
    }
    const id = row.sentence_id.trim();
    const text = cleanText(row.sentence, "sentence");
    if (!id || !text) continue;
    if (seenIds.has(id)) fail("The validated sentence file contains a duplicate sentence_id.", "CV_SENTENCE_ID_DUPLICATE");
    seenIds.add(id);
    const textHash = sha256(Buffer.from(text, "utf8"));
    if (seenText.has(textHash)) {
      duplicates++;
      continue;
    }
    seenText.add(textHash);
    const clipsCount = Number(row.clips_count);
    if (!Number.isSafeInteger(clipsCount) || clipsCount < 0) fail("clips_count must be a non-negative integer.", "CV_CLIPS_COUNT_INVALID");
    output.push({
      recordIdSha256: sha256(Buffer.from(base.datasetId + "\0" + id, "utf8")),
      text,
      source: row.source.slice(0, 512),
      variant: row.variant.slice(0, 128),
      sentenceDomain: row.sentence_domain.slice(0, 256),
      clipsCount
    });
  }
  return { rows: output, counts: { rowsRead: rows.length, retiredExcluded: retired, duplicatesSkipped: duplicates } };
}

function buildSpontaneousRows(records, base, expectedLanguageName) {
  const required = ["audio_id", "transcription", "votes", "language", "split", "quality_tags", "is_edited"];
  const rows = recordsFromTsv(records, required);
  const seenIds = new Set();
  const seenText = new Set();
  const output = [];
  const excluded = { nonTrainSplit: 0, invalidVotes: 0, qualityTagged: 0, duplicateText: 0, emptyText: 0 };
  for (const row of rows) {
    if (row.language.trim().toLowerCase() !== expectedLanguageName.trim().toLowerCase()) {
      fail("Spontaneous TSV contains a row with an unexpected language label.", "CV_SPONTANEOUS_LANGUAGE_MISMATCH");
    }
    if (row.split !== "train") {
      excluded.nonTrainSplit++;
      continue;
    }
    if (row.quality_tags.trim() !== "") {
      excluded.qualityTagged++;
      continue;
    }
    const votes = Number(row.votes);
    if (!Number.isSafeInteger(votes) || votes < 1) {
      excluded.invalidVotes++;
      continue;
    }
    const audioId = row.audio_id.trim();
    if (!audioId || seenIds.has(audioId)) fail("Spontaneous TSV contains a missing or duplicate audio_id.", "CV_SPONTANEOUS_AUDIO_ID_INVALID");
    seenIds.add(audioId);
    const text = cleanText(row.transcription, "transcription");
    if (!text) {
      excluded.emptyText++;
      continue;
    }
    const textHash = sha256(Buffer.from(text, "utf8"));
    if (seenText.has(textHash)) {
      excluded.duplicateText++;
      continue;
    }
    seenText.add(textHash);
    output.push({
      recordIdSha256: sha256(Buffer.from(base.datasetId + "\0" + audioId, "utf8")),
      text,
      split: "train",
      isEdited: row.is_edited === "1"
    });
  }
  return { rows: output, counts: { rowsRead: rows.length, ...excluded } };
}

async function ensurePrivateExternalPaths(archivePath, outputPath) {
  const archiveReal = await realpath(archivePath);
  const archiveStats = await stat(archiveReal);
  if (!archiveStats.isFile() || archiveStats.size < 1 || archiveStats.size > MAX_ARCHIVE_BYTES) {
    fail("Archive must be a non-empty regular file no larger than 8 GiB.", "CV_ARCHIVE_SIZE_INVALID");
  }
  if (isWithin(PROJECT_ROOT, archiveReal)) fail("External archives must stay outside the Git working tree.", "CV_ARCHIVE_MUST_STAY_PRIVATE");
  const outputParent = dirname(resolve(outputPath));
  await mkdir(outputParent, { recursive: true, mode: 0o700 });
  const outputParentReal = await realpath(outputParent);
  const outputReal = resolve(outputParentReal, basename(outputPath));
  if (isWithin(PROJECT_ROOT, outputReal)) fail("Extracted text must stay outside the Git working tree.", "CV_OUTPUT_MUST_STAY_PRIVATE");
  const outputParentStats = await stat(outputParentReal);
  if (!outputParentStats.isDirectory() || (outputParentStats.mode & 0o077) !== 0) {
    fail("The output directory must be private (owner-only permissions); the extractor will not chmod a shared directory.", "CV_OUTPUT_DIRECTORY_NOT_PRIVATE");
  }
  return { archiveReal, archiveStats, outputReal };
}

export async function extractRuntime30CommonVoiceTextCandidate(options) {
  const {
    archivePath,
    expectedArchiveSha256,
    expectedArchiveBytes,
    outputPath,
    datasetId,
    locale,
    languageBase,
    datasetKind,
    expectedLanguageName
  } = options ?? {};
  if (!["scripted-v27", "spontaneous-v5"].includes(datasetKind)) {
    fail("datasetKind must be scripted-v27 or spontaneous-v5.", "CV_DATASET_KIND_INVALID");
  }
  if (typeof archivePath !== "string" || archivePath.trim() === "" ||
      typeof outputPath !== "string" || outputPath.trim() === "" ||
      typeof datasetId !== "string" || datasetId.trim() === "" ||
      typeof locale !== "string" || locale.trim() === "" ||
      typeof languageBase !== "string" || languageBase.trim() === "" ||
      !/^[a-f0-9]{64}$/u.test(expectedArchiveSha256) ||
      !Number.isSafeInteger(expectedArchiveBytes) || expectedArchiveBytes < 1) {
    fail("Archive path, output path, source identity and expected SHA-256/byte length are required.", "CV_INPUT_INVALID");
  }
  if (datasetKind === "spontaneous-v5" && (typeof expectedLanguageName !== "string" || expectedLanguageName.trim() === "")) {
    fail("Spontaneous extraction requires the exact language name from the dataset card.", "CV_LANGUAGE_NAME_REQUIRED");
  }
  const paths = await ensurePrivateExternalPaths(archivePath, outputPath);
  if (paths.archiveStats.size !== expectedArchiveBytes) fail("Downloaded archive byte length does not match the pinned MDC metadata.", "CV_ARCHIVE_SIZE_MISMATCH");
  const archiveSha256 = await hashFile(paths.archiveReal);
  if (archiveSha256 !== expectedArchiveSha256) fail("Downloaded archive SHA-256 does not match the pinned MDC metadata.", "CV_ARCHIVE_SHA256_MISMATCH");
  const members = await listArchiveMembers(paths.archiveReal);
  const kind = datasetKind === "scripted-v27" ? "scripted" : "spontaneous";
  const member = selectExactMember(members, kind, locale);
  const tsvBuffer = await readExactArchiveMember(paths.archiveReal, member);
  const base = {
    datasetId,
    release: datasetKind === "scripted-v27" ? "27.0" : "5.0",
    locale,
    languageBase
  };
  const result = datasetKind === "scripted-v27"
    ? buildScriptedRows(tsvBuffer, base)
    : buildSpontaneousRows(tsvBuffer, base, expectedLanguageName);
  if (result.rows.length === 0) fail("No eligible validated text rows remain after filtering.", "CV_NO_ELIGIBLE_TEXT_ROWS");
  const jsonl = result.rows.map(row => privateJsonlRow(row, base)).join("\n") + "\n";
  const outputBytes = Buffer.from(jsonl, "utf8");
  const outputSha256 = sha256(outputBytes);
  const manifest = {
    schemaVersion: "runtime30-common-voice-candidate-extraction/1",
    policyId: "OWNER-CC0-PD-TRAINING-2026-12-05",
    status: "extracted-private-candidate-not-authorized",
    datasetKind,
    datasetId,
    release: base.release,
    locale,
    languageBase,
    archiveMember: member,
    archiveBytes: paths.archiveStats.size,
    archiveSha256,
    sourceLicense: "CC0-1.0",
    restrictions: ["do-not-identify-speakers", "do-not-rehost", "do-not-reshare"],
    outputBytes: outputBytes.byteLength,
    outputSha256,
    eligibleRows: result.rows.length,
    ...result.counts,
    privacyReviewRequired: true,
    allowlistEntryCreated: false,
    trainingAuthorized: false,
    reason: "A private text-only candidate was extracted. It remains quarantined until privacy/content review and a separate owner-approved allowlist entry are recorded."
  };
  let dataWritten = false;
  try {
    await writeFile(paths.outputReal, outputBytes, { flag: "wx", mode: 0o600 });
    dataWritten = true;
    await chmod(paths.outputReal, 0o600);
    await writeFile(paths.outputReal + ".manifest.json", JSON.stringify(manifest, null, 2) + "\n", { flag: "wx", mode: 0o600 });
    await chmod(paths.outputReal + ".manifest.json", 0o600);
  } catch (error) {
    if (dataWritten) {
      const { unlink } = await import("node:fs/promises");
      await unlink(paths.outputReal).catch(() => undefined);
      await unlink(paths.outputReal + ".manifest.json").catch(() => undefined);
    }
    throw error;
  }
  return Object.freeze({
    status: manifest.status,
    datasetId,
    locale,
    languageBase,
    rows: result.rows.length,
    archiveSha256,
    outputSha256,
    outputBytes: outputBytes.byteLength,
    privacyReviewRequired: true,
    allowlistEntryCreated: false,
    trainingAuthorized: false,
    filtered: result.counts
  });
}

function parseCliArgs(args) {
  const out = {};
  for (const arg of args) {
    if (!arg.startsWith("--") || !arg.includes("=")) fail("Use --key=value CLI arguments.", "CV_CLI_ARGUMENT_INVALID");
    const split = arg.indexOf("=");
    const key = arg.slice(2, split);
    const value = arg.slice(split + 1);
    if (!key || Object.hasOwn(out, key)) fail("CLI argument names must be unique and non-empty.", "CV_CLI_ARGUMENT_DUPLICATE");
    out[key] = value;
  }
  return out;
}

async function main() {
  try {
    const args = parseCliArgs(process.argv.slice(2));
    const summary = await extractRuntime30CommonVoiceTextCandidate({
      archivePath: args.archive,
      expectedArchiveSha256: args.sha256,
      expectedArchiveBytes: Number(args.bytes),
      outputPath: args.output,
      datasetId: args["dataset-id"],
      locale: args.locale,
      languageBase: args["language-base"],
      datasetKind: args.kind,
      expectedLanguageName: args["language-name"]
    });
    process.stdout.write(JSON.stringify(summary) + "\n");
  } catch (error) {
    process.stderr.write(JSON.stringify({
      code: error?.code ?? "CV_TEXT_EXTRACTION_FAILED",
      message: String(error?.message ?? error)
    }) + "\n");
    process.exitCode = 1;
  }
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main();
}
