import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { assertExternalCorpusOperationDisabled, EXTERNAL_CORPUS_POLICY_ID, TATOEBA_REFERENCE_ONLY_POLICY_ID, LEGACY_REFERENCE_ONLY_POLICY_ID } from "../scripts/external-corpus-policy.mjs";
import { loadSourceRegistry } from "../scripts/acquire-tatoeba-corpus.mjs";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("owner permission enables the dedicated literature trainer while generic adapters remain blocked", () => {
  assert.equal(EXTERNAL_CORPUS_POLICY_ID, "OWNER-CC0-PD-TRAINING-2026-12-11");
  assert.equal(TATOEBA_REFERENCE_ONLY_POLICY_ID, "OWNER-CC0-PD-TRAINING-2026-12-05");
  assert.equal(LEGACY_REFERENCE_ONLY_POLICY_ID, "OWNER-COPYRIGHT-REFERENCE-ONLY-2026-12-03");
  for (const operation of [
    "acquire-tatoeba-corpus.mjs","audit-tatoeba-corpus.mjs",
    "prepare-private-external-training-data.mjs","train-character-ngram-profiles.mjs",
    "prepare-and-train-external-corpus-profiles.mjs","import-common-voice-transcripts.mjs",
    "prepare-ud-word-segmentation-profiles.mjs"
  ]) assert.throws(() => assertExternalCorpusOperationDisabled(operation), { code:"EXTERNAL_CORPUS_OPERATION_DISABLED" });
});

test("the historical Tatoeba registry remains independently suspended", async () => {
  const { registry, tatoeba } = await loadSourceRegistry();
  assert.equal(registry.authorization.currentPolicyId, TATOEBA_REFERENCE_ONLY_POLICY_ID);
  assert.equal(registry.authorization.externalDownloadAllowed, false);
  assert.equal(registry.authorization.externalImportAllowed, false);
  assert.equal(registry.authorization.trainingAllowed, false);
  assert.equal(registry.authorization.evaluationAllowed, false);
  assert.equal(registry.authorization.productIncorporationAuthorized, false);
  assert.equal(registry.authorization.redistributionAllowed, false);
  assert.deepEqual(tatoeba.licensesAllowed, []);
  assert.deepEqual(tatoeba.trainingLicensePolicy.allowed, []);
  assert.equal(tatoeba.projectOwnerTrainingAllowed, false);
  assert.match(tatoeba.trainingLicensePolicy.adapterStatus, /SUSPENDED/u);
  assert.equal(tatoeba.languageCodes.length, 30);
});

test("the dedicated private trainer acquires the exact allowlist and never writes artifacts into the repository", async () => {
  const packageJson = JSON.parse(await read("../package.json", "utf8"));
  const trainer = await read("../scripts/train-approved-literature-runtime30.mjs");
  const acquisition = await read("../scripts/acquire-train-approved-literature-runtime30.mjs");
  assert.match(packageJson.scripts["train:approved-literature-runtime30"], /audit:runtime30-authorized-registry/u);
  assert.match(packageJson.scripts["train:approved-literature-runtime30"], /train-encrypted-approved-literature-runtime30.mjs/u);
  assert.match(trainer, /validateApprovedLiteratureRuntime30/u);
  assert.match(trainer, /auditRuntime30AuthorizedRegistry/u);
  assert.match(trainer, /OUTPUT_PATH_INSIDE_REPOSITORY/u);
  assert.match(trainer, /RUNNER_TEMP[?][?]tmpdir/u);
  assert.match(acquisition, /assertApprovedTestValidationSource/u);
  assert.doesNotMatch(trainer, /upload-artifact|actions\/upload-artifact/u);
  assert.doesNotMatch(acquisition, /writeFile\([^\n]*(?:rawText|sourceText|corpusText)/u);
});

test("generic corpus guard reflects the expandable per-work allowlist", async () => {
  const guard = await read("../scripts/external-corpus-policy-block.mjs");
  assert.match(guard, /individually verified as CC0 1\.0 or public domain/u);
  assert.match(guard, /versioned RUNTIME-30 allowlist/u);
  assert.match(guard, /allowlist is expandable by source count/u);
  assert.match(guard, /Common Voice is usable only through the exact individually authorized CC0 entries/u);
  assert.doesNotMatch(guard, /exact 30-source CC0/u);
});

test("legacy Windows launchers stay stopped", async () => {
  for (const path of ["../ENTRENAR_30_IDIOMAS.bat","../ADQUIRIR_30_IDIOMAS.bat","../REINTENTAR_UD_30_IDIOMAS.bat","../VERIFICAR_TATOEBA_30.bat"]) {
    const launcher = await read(path);
    assert.match(launcher, /exit \/b 9/u);
    assert.doesNotMatch(launcher, /npm |node /iu);
  }
});
