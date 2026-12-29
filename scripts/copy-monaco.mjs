import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(new URL("../package.json", import.meta.url)));
const from = path.join(root, "node_modules", "monaco-editor", "min", "vs");
const to = path.join(root, "public", "monaco", "vs");

if (!existsSync(from)) {
  console.error("monaco-editor min/vs introuvable. Lance npm install.");
  process.exit(1);
}

mkdirSync(path.dirname(to), { recursive: true });
rmSync(to, { recursive: true, force: true });
cpSync(from, to, { recursive: true });
console.log("Monaco copié vers public/monaco/vs");
