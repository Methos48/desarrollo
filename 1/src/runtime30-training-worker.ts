import { Worker } from "node:worker_threads";
import type { Runtime30TrainingDocument, Runtime30NeuralTrainingOptions, Runtime30NeuralCheckpoint } from "./runtime30-neural-engine.js";
import { trainRuntime30NeuralModel } from "./runtime30-neural-engine.js";
import { trainRuntime30SpecialistCorpusProfiles, type Runtime30SpecialistTrainingDocument, type Runtime30SpecialistCorpusTrainingResult } from "./runtime30-specialist-corpus-training.js";

type WorkerRequest =
  | { readonly kind: "neural"; readonly documents: readonly Runtime30TrainingDocument[]; readonly options: Omit<Runtime30NeuralTrainingOptions, "signal"> }
  | { readonly kind: "specialist"; readonly documents: readonly Runtime30SpecialistTrainingDocument[] };
type WorkerResponse<T> =
  | { readonly ok: true; readonly result: T }
  | { readonly ok: false; readonly error: { readonly message: string; readonly code?: string; readonly name?: string } };

function abortedError(): Error & { code: string } {
  return Object.assign(new Error("Runtime training was cancelled and its worker was terminated."), { code: "ENGINE_ABORTED" });
}

function runTrainingWorker<T>(request: WorkerRequest, signal?: AbortSignal): Promise<T> {
  if (signal?.aborted) return Promise.reject(abortedError());
  const worker = new Worker(new URL("./runtime30-training-worker-entry.js", import.meta.url), { workerData: request });
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const cleanup = (): void => {
      signal?.removeEventListener("abort", onAbort);
      worker.removeAllListeners();
    };
    const finish = (callback: () => void): void => {
      if (settled) return;
      settled = true;
      cleanup();
      callback();
    };
    const onAbort = (): void => {
      if (settled) return;
      // Do not let the caller clean up private staging files or start a
      // replacement training cycle until the CPU-bound worker has exited.
      settled = true;
      cleanup();
      void worker.terminate().then(
        () => reject(abortedError()),
        () => reject(abortedError()),
      );
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    worker.once("message", (message: WorkerResponse<T>) => {
      if (!message || typeof message !== "object" || typeof message.ok !== "boolean") {
        finish(() => reject(new Error("Runtime training worker returned an invalid response.")));
        void worker.terminate().catch(() => undefined);
        return;
      }
      if (message.ok) {
        finish(() => resolve(message.result));
        return;
      }
      const error = Object.assign(new Error(message.error.message), {
        ...(message.error.code ? { code: message.error.code } : {}),
        ...(message.error.name ? { name: message.error.name } : {}),
      });
      finish(() => reject(error));
    });
    worker.once("error", error => finish(() => reject(error)));
    worker.once("exit", code => {
      if (!settled) finish(() => reject(new Error("Runtime training worker exited without a result (exit code " + code + ").")));
    });
    if (signal?.aborted) onAbort();
  });
}

/** Run CPU-bound neural training away from the caller's event loop. */
export function trainRuntime30NeuralModelInWorker(
  documents: readonly Runtime30TrainingDocument[],
  options: Runtime30NeuralTrainingOptions,
): Promise<Runtime30NeuralCheckpoint> {
  const { signal, ...workerOptions } = options;
  return runTrainingWorker<Runtime30NeuralCheckpoint>({ kind: "neural", documents, options: workerOptions }, signal);
}

/** Run the nine-layer distributional specialist pretraining away from the event loop. */
export function trainRuntime30SpecialistCorpusProfilesInWorker(
  documents: readonly Runtime30SpecialistTrainingDocument[],
  signal?: AbortSignal,
): Promise<Runtime30SpecialistCorpusTrainingResult> {
  return runTrainingWorker<Runtime30SpecialistCorpusTrainingResult>({ kind: "specialist", documents }, signal);
}

/** Worker entrypoint implementation; the parent terminates this worker on cancellation. */
export function executeRuntime30TrainingWorker(request: WorkerRequest): Runtime30NeuralCheckpoint | Runtime30SpecialistCorpusTrainingResult {
  if (request.kind === "neural") return trainRuntime30NeuralModel(request.documents, request.options);
  return trainRuntime30SpecialistCorpusProfiles(request.documents);
}
