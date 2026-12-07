/**
 * Remove stale TypeScript output before every build.
 * This prevents tests from importing JavaScript emitted by an older source tree.
 */
import { rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputDirectory = path.resolve(projectRoot, "dist");
const relative = path.relative(projectRoot, outputDirectory);

if (relative !== "dist" || path.isAbsolute(relative) || relative.startsWith("..")) {
  throw new Error("Refusing to clean a build output outside the project directory.");
}

await rm(outputDirectory, { recursive: true, force: true });
