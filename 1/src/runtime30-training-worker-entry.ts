import { parentPort, workerData } from "node:worker_threads";
import { executeRuntime30TrainingWorker } from "./runtime30-training-worker.js";

if (!parentPort) throw new Error("RUNTIME-30 training worker must run inside a worker thread.");

try {
  const result = executeRuntime30TrainingWorker(workerData);
  parentPort.postMessage({ ok: true, result });
} catch (error) {
  const failure = error instanceof Error ? error : new Error(String(error));
  const code = typeof (failure as Error & { code?: unknown }).code === "string"
    ? (failure as Error & { code: string }).code : undefined;
  parentPort.postMessage({
    ok: false,
    error: {
      message: failure.message,
      ...(code ? { code } : {}),
      name: failure.name,
    },
  });
}
