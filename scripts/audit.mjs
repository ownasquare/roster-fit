import { access, readFile, readdir } from "node:fs/promises";
import { extname, join } from "node:path";

const required = [
  "README.md",
  "LICENSE",
  "SECURITY.md",
  "CONTRIBUTING.md",
  "CHANGELOG.md",
  "docs/roster-fit/completion.md",
  "docs/product/architecture.md",
  "docs/handoffs/2026-07-27-roster-fit.mdc",
];

await Promise.all(required.map((file) => access(file)));

const packageJson = JSON.parse(await readFile("package.json", "utf8"));
if (packageJson.license !== "MIT") throw new Error("MIT license metadata is required.");
for (const script of ["build", "format:check", "lint", "typecheck", "test", "test:e2e"]) {
  if (!packageJson.scripts[script]) throw new Error(`Missing script: ${script}`);
}

const forbidden = [
  /localStorage\./,
  /sessionStorage\./,
  /\bfetch\s*\(/,
  /XMLHttpRequest/,
  /navigator\.sendBeacon/,
  /api[_-]?key/i,
];

/**
 * @param {string} directory
 * @returns {Promise<string[]>}
 */
async function sourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await sourceFiles(path)));
    else if ([".js", ".html"].includes(extname(entry.name))) files.push(path);
  }
  return files;
}

for (const path of [...(await sourceFiles("src")), "index.html"]) {
  const text = await readFile(path, "utf8");
  for (const pattern of forbidden) {
    if (pattern.test(text)) throw new Error(`Forbidden local-first pattern in ${path}.`);
  }
}

console.log(
  "Release audit passed: files, scripts, license, and local-first boundaries are present.",
);
