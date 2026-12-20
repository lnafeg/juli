import fs from "node:fs";
import path from "node:path";

const MARKER = "[COMPLETAR POR JULI";
const SCAN_DIRS = ["src/data", "src/app/privacidad", "src/app/terminos"];

function walk(dir, files = []) {
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, files);
    else if (/\.(ts|tsx|md)$/.test(entry.name)) files.push(full);
  }
  return files;
}

const strict =
  process.argv.includes("--strict") ||
  process.env.STRICT_PRODUCTION_BUILD === "true" ||
  process.env.CF_PAGES_BRANCH === "main";

const findings = [];
for (const relDir of SCAN_DIRS) {
  for (const file of walk(path.resolve(process.cwd(), relDir))) {
    const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (line.includes(MARKER)) {
        findings.push({
          file: path.relative(process.cwd(), file).replace(/\\/g, "/"),
          line: idx + 1,
          text: line.trim(),
        });
      }
    });
  }
}

if (findings.length > 0) {
  const header = strict
    ? `[ERROR] Build de producción bloqueado: quedan ${findings.length} placeholders sin completar por Juli.`
    : `[AVISO] Quedan ${findings.length} placeholders en código (ocultos en UI pública; bloquearán build en main / --strict).`;
  console.error(header);
  for (const f of findings) {
    console.error(`  - ${f.file}:${f.line} -> ${f.text}`);
  }
  if (strict) process.exit(1);
} else {
  console.log("[OK] Cero placeholders [COMPLETAR POR JULI pendientes.");
}
