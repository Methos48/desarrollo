import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolveRuntime30ContentDispositionFilename } from "../scripts/runtime30-content-disposition-filename.mjs";

const workflow = await readFile(
  new URL("../../.github/workflows/runtime30-authorized-training.yml", import.meta.url),
  "utf8",
);
const verificationWorkflow = await readFile(
  new URL("../../.github/workflows/runtime30.yml", import.meta.url),
  "utf8",
);
const trainingCycleScript = await readFile(
  new URL("../scripts/run-runtime30-private-training-cycle.mjs", import.meta.url),
  "utf8",
);
const ephemeralTrainingScript = await readFile(
  new URL("../scripts/run-runtime30-ephemeral-training-cycle.mjs", import.meta.url),
  "utf8",
);

const discoveryWorkflow = await readFile(
  new URL("../../.github/workflows/runtime30-corpus-discovery.yml", import.meta.url),
  "utf8",
);
const bengaliAuditWorkflow = await readFile(
  new URL("../../.github/workflows/bengali-rabichaya-candidate-audit.yml", import.meta.url),
  "utf8",
);
const arabicAuditWorkflow = await readFile(
  new URL("../../.github/workflows/runtime30-aco-item-audit.yml", import.meta.url),
  "utf8",
);
const turkishAuditWorkflow = await readFile(
  new URL("../../.github/workflows/runtime30-turkish-court-candidate-audit.yml", import.meta.url),
  "utf8",
);

function inputSection(name, nextName) {
  const start = workflow.indexOf(`      ${name}:\n`);
  assert.notEqual(start, -1, `missing workflow_dispatch input: ${name}`);
  const end = nextName
    ? workflow.indexOf(`      ${nextName}:\n`, start + 1)
    : workflow.indexOf("\n\npermissions:", start);
  assert.notEqual(end, -1, `missing section boundary after input: ${name}`);
  return workflow.slice(start, end);
}

test("manual training dispatch preserves checkpoints by default", () => {
  const neural = inputSection("force_neural_retrain", "force_full_retrain");
  const full = inputSection("force_full_retrain");

  assert.match(neural, /default:\s*false/u);
  assert.match(full, /default:\s*false/u);
  assert.match(neural, /routine approved-source additions preserve the compatible checkpoint/u);
  assert.match(full, /complete three-engine rebuild from fresh parameters/u);
});

test("retraining remains an explicit opt-in and strict acceptance gates stay enabled", () => {
  assert.match(
    workflow,
    /RUNTIME30_FORCE_NEURAL_RETRAIN:\s*\$\{\{\s*inputs\.force_neural_retrain\s*\|\|/u,
  );
  assert.match(
    workflow,
    /RUNTIME30_FORCE_FULL_RETRAIN:\s*\$\{\{\s*inputs\.force_full_retrain\s*\|\|/u,
  );
  assert.match(workflow, /RUNTIME30_REQUIRE_PREPOST_NON_REGRESSION:\s*"true"/u);
  assert.match(workflow, /RUNTIME30_REQUIRE_NEW_LEARNING:\s*"true"/u);
  assert.match(workflow, /tesseract-ocr-fas/u);
  assert.match(workflow, /grep -Fx fas/u);
  assert.match(workflow, /tesseract-ocr-hin/u);
  assert.match(workflow, /grep -Fx hin/u);
  assert.match(workflow, /tesseract-ocr-vie/u);
  assert.match(workflow, /grep -Fx vie/u);
  assert.match(workflow, /tesseract-ocr-tam/u);
  assert.match(workflow, /grep -Fx tam/u);
  assert.match(workflow, /tesseract-ocr-ara/u);
  assert.match(workflow, /grep -Fx ara/u);
  assert.match(workflow, /tesseract-ocr-tha/u);
  assert.match(workflow, /grep -Fx tha/u);
  assert.match(workflow, /pdftotext -v/u);
});

test("automatic training is triggered by authorized manifests and selected engine pipeline changes", () => {
  const pushStart = workflow.indexOf("  push:\n");
  const dispatchStart = workflow.indexOf("  workflow_dispatch:\n", pushStart);
  assert.notEqual(pushStart, -1);
  assert.notEqual(dispatchStart, -1);
  const pushConfig = workflow.slice(pushStart, dispatchStart);

  assert.match(pushConfig, /branches:\s*\[main\]/u);
  // Manual dispatch defaults to 120k; the untouched workflow still passes 36k on pushes.
  // The private-cycle runner promotes that automatic fallback inside folder 1/.
  assert.match(workflow, /default:\s*"120000"/u);
  assert.match(workflow, /--max-code-points=.*\|\|\s*\x27120000\x27/u);
  assert.doesNotMatch(workflow, /--max-code-points=.*\|\|\s*\x2736000\x27/u);
  assert.match(trainingCycleScript, /RUNTIME30_AUTOMATIC_PUSH_MAX_CODE_POINTS\s*=\s*120_000/u);
  assert.match(trainingCycleScript, /resolveRuntime30PrivateCycleTrainingArguments\(args, env\)/u);
  assert.match(trainingCycleScript, /GITHUB_EVENT_NAME\s*!==\s*"push"/u);
  assert.match(pushConfig, /1\/data\/external-corpus\/authorized-literature-sources-v1\.json/u);
  assert.match(pushConfig, /1\/data\/external-corpus\/runtime30-training-source-authorization-v1\.json/u);
  assert.match(pushConfig, /1\/scripts\/run-runtime30-ephemeral-training-cycle\.mjs/u);
  assert.match(pushConfig, /\.github\/workflows\/runtime30-authorized-training\.yml/u);
  assert.match(pushConfig, /1\/scripts\/train-approved-literature-runtime30\.mjs/u);
  assert.match(pushConfig, /1\/scripts\/external-corpus-policy\.mjs/u);
  assert.match(pushConfig, /1\/scripts\/audit-runtime30-authorized-registry\.mjs/u);
  assert.match(pushConfig, /1\/scripts\/runtime30-statistical-adapter-selection\.mjs/u);
  assert.match(pushConfig, /1\/scripts\/runtime30-neural-adapter-selection\.mjs/u);
  assert.match(pushConfig, /1\/scripts\/runtime30-private-checkpoint-store\.mjs/u);
  assert.match(pushConfig, /1\/src\/runtime30-neural-engine\.ts/u);
  assert.match(pushConfig, /1\/src\/runtime30-specialist-corpus-training\.ts/u);
  assert.match(pushConfig, /1\/src\/runtime30-training-worker\.ts/u);
  // Evaluation-only changes are covered by runtime30.yml and must not launch a
  // full corpus acquisition / three-engine training cycle.
  assert.doesNotMatch(pushConfig, /1\/src\/runtime30-ai-evaluation-ledger\.ts/u);
  assert.doesNotMatch(pushConfig, /1\/src\/runtime30-live-evaluation\.ts/u);
  // High-risk tests remain in the training job's preflight, but test-only edits
  // are already verified by runtime30.yml and must not launch corpus acquisition.
  const trainingTestCommand = workflow.match(/^\s+run: node --test (.+)$/mu);
  assert.ok(trainingTestCommand, "training regression command must remain discoverable");
  const preflightTests = trainingTestCommand[1].trim().split(/\s+/u);
  assert.ok(preflightTests.length >= 10, "the focused training preflight must remain substantive");
  for (const testPath of preflightTests) {
    assert.ok(!pushConfig.includes('- "1/' + testPath + '"'),
      'test-only edits must not trigger a full training cycle: ' + testPath);
  }
  assert.doesNotMatch(pushConfig, /1\/tests\//u,
    "no test-file edit should independently trigger corpus acquisition/training");
  assert.doesNotMatch(pushConfig, /1\/tests\/\*\*/u);
  assert.doesNotMatch(pushConfig, /1\/tests\/(?:runtime30-ai-evaluation-ledger|runtime30-live-evaluation)\.test\.mjs/u);
  assert.doesNotMatch(pushConfig, /1\/package(?:-lock)?\.json/u);

  const jobStart = workflow.indexOf("\njobs:\n");
  const stepsStart = workflow.indexOf("\n    steps:\n", jobStart);
  const jobHeader = workflow.slice(jobStart, stepsStart);
  assert.doesNotMatch(jobHeader, /^\s+if:/mu);
  assert.match(workflow, /  workflow_dispatch:\n/u);
});


const koreanProbeWorkflow = verificationWorkflow;
const koreanProbeScript = await readFile(
  new URL("../scripts/probe-runtime30-korean-expired-source.mjs", import.meta.url),
  "utf8",
);
const koreanDispositionHelper = await readFile(
  new URL("../scripts/runtime30-content-disposition-filename.mjs", import.meta.url),
  "utf8",
);

test("Korean expired-work byte preflight is explicitly gated and never authorizes raw text", () => {
  assert.match(
    koreanProbeWorkflow,
    /if: github\.event_name == 'push' && matrix\.name == 'Statistical, neural, specialist and checkpoint engines' && contains\(github\.event\.head_commit\.message, 'RUNTIME30-PROBE-KO-SHAREDMADANG'\)/u,
  );
  assert.match(koreanProbeScript, /const WORK_ID = "9002094"/u);
  assert.match(koreanProbeScript, /const TITLE = "운수 좋은 날"/u);
  assert.match(koreanProbeScript, /const AUTHOR = "현진건"/u);
  assert.match(koreanProbeScript, /expiredWorksSection: metadataHtml\.includes\("만료 저작물"\)/u);
  assert.match(koreanProbeScript, /rawSha256: createHash\("sha256"\)\.update\(bytes\)\.digest\("hex"\)/u);
  assert.match(koreanProbeScript, /decodedUtf8Sha256: createHash\("sha256"\)/u);
  assert.match(koreanProbeScript, /not-authorized-for-training/u);
  assert.match(koreanProbeScript, /No source was authorized or trained/u);
  assert.doesNotMatch(koreanProbeScript, /(?:writeFile|appendFile)\([^\n]*text/u,
    "the probe must not persist the retrieved Korean source text");
});


test("Korean source preflight verifies exact attachment identity and uploads only a metadata receipt", () => {
  assert.match(koreanProbeWorkflow,
    /name: Upload Korean expired-work preflight receipt \(metadata only\)/u);
  assert.match(koreanProbeWorkflow, /uses: actions\/upload-artifact@v4/u);
  assert.match(koreanProbeWorkflow, /path: \$\{\{ runner\.temp \}\}\/runtime30-ko-source-preflight\.json/u);
  assert.match(koreanProbeWorkflow, /retention-days: 7/u);
  assert.match(koreanProbeScript, /resolveRuntime30ContentDispositionFilename/u);
  assert.ok(koreanDispositionHelper.includes("filename\\*"), "RFC 5987 filename* must be recognized");
  assert.ok(koreanDispositionHelper.includes("filename\\s*"), "quoted/plain filename parameters must be recognized");
  assert.ok(koreanDispositionHelper.includes("decodeURIComponent(payload)"), "percent-encoded Unicode filenames must be decoded");
  assert.match(koreanProbeScript, /contentDispositionFilename !== FILE_NAME/u);
  assert.match(koreanProbeScript, /content-disposition-filename-mismatch/u);
  assert.match(koreanProbeScript, /RECEIPT_PATH/u);
  assert.match(koreanProbeScript, /writeFile\(RECEIPT_PATH, JSON\.stringify\(result, null, 2\)/u);
  assert.doesNotMatch(koreanProbeScript, /writeFile\([^\n]*decoded\.text/u);
});

test("code verification coalesces stale main runs without changing training-run preservation",()=>{
  assert.ok(verificationWorkflow.includes("group: runtime30-${{ github.workflow }}-${{ github.ref }}"));
  assert.ok(verificationWorkflow.includes("cancel-in-progress: true"));
  assert.ok(verificationWorkflow.includes('      - "1/**"'));
  assert.ok(workflow.includes("cancel-in-progress: ${{ github.event_name == 'push'"));
  assert.ok(!workflow.includes("cancel-in-progress: true"));
});


test("all RUNTIME-30 acquisition and training workflows check out the exact triggering commit SHA", () => {
  const workflows = [
    ["authorized training", workflow],
    ["Common Voice and ACO discovery", discoveryWorkflow],
    ["Bengali candidate audit", bengaliAuditWorkflow],
    ["Arabic Collections Online item audit", arabicAuditWorkflow],
    ["Turkish court candidate audit", turkishAuditWorkflow],
  ];
  for (const [name, content] of workflows) {
    const checkoutCount = (content.match(/uses:\s*actions\/checkout@/gu) ?? []).length;
    const pinnedRefs = [...content.matchAll(/^\s+ref:\s*(.*?)\s*$/gmu)].map(match => match[1]);
    assert.ok(checkoutCount > 0, name + " must contain a checkout step");
    assert.equal(pinnedRefs.length, checkoutCount,
      name + " must explicitly pin every checkout to the triggering SHA");
    assert.ok(pinnedRefs.every(ref => ref === "\${{ github.sha }}"),
      name + " must use github.sha rather than a mutable branch name");
    assert.doesNotMatch(content, /^\s+ref:\s*main\s*$/mu,
      name + " must not check out mutable main");
  }
});


test("selects durable private training when configured and a fully gated ephemeral rebuild only when no secrets exist",()=>{
  assert.match(workflow,/id: checkpoint_mode/u);
  assert.match(workflow,/mode=private/u);
  assert.match(workflow,/mode=ephemeral/u);
  assert.match(workflow,/Private checkpoint configuration is incomplete/u);
  assert.match(workflow,/if: steps\.checkpoint_mode\.outputs\.mode == 'private'/u);
  assert.match(workflow,/run-runtime30-private-training-cycle\.mjs/u);
  assert.match(workflow,/run-runtime30-ephemeral-training-cycle\.mjs/u);
  assert.match(workflow,/steps\.training\.outputs\.checkpoint_persisted == 'true'/u);
  assert.match(ephemeralTrainingScript,/RUNTIME30_FORCE_FULL_RETRAIN: "true"/u);
  assert.match(ephemeralTrainingScript,/assertRuntime30FullRetrainCompleted\(training, true\)/u);
  assert.match(ephemeralTrainingScript,/assertRuntime30NewLearningApplied\(training, true\)/u);
  assert.match(ephemeralTrainingScript,/assertRuntime30PrePostNonRegression\(training, true\)/u);
  assert.match(workflow,/RUNTIME30_REQUIRE_PREPOST_NON_REGRESSION:\s*"true"/u);
  assert.match(workflow,/RUNTIME30_REQUIRE_NEW_LEARNING:\s*"true"/u);
});
