import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import {
  auditRuntimeOnExternalCorpus,
  parseRuntimeExternalCorpusAuditOptions,
  RUNTIME_EXTERNAL_CORPUS_AUDIT_EXPECTED_LANGUAGES
} from "../scripts/audit-runtime-on-external-corpus.mjs";

test("el módulo de auditoría RUNTIME-30 carga y expone su interfaz sin ejecutar operaciones externas", () => {
  assert.equal(typeof auditRuntimeOnExternalCorpus, "function");
  assert.equal(typeof parseRuntimeExternalCorpusAuditOptions, "function");
  assert.equal(RUNTIME_EXTERNAL_CORPUS_AUDIT_EXPECTED_LANGUAGES.length, 30);
  assert.deepEqual(
    parseRuntimeExternalCorpusAuditOptions([
      "--manifest=private/training.manifest.json",
      "--max-per-language=25"
    ]),
    {
      manifestPath: path.resolve("private/training.manifest.json"),
      maxPerLanguage: 25
    }
  );
});
