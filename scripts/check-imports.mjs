// Dev-only static import checker: verifies every `import { a, b } from "./x.js"`
// resolves to a real file that actually exports those names.
import { readdirSync, statSync, readFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";

function walk(dir, out = []) {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith(".js")) out.push(p);
  }
  return out;
}

const files = walk("app").concat(walk("lib")).concat(["main.js"]);

function exportedNames(src) {
  const names = new Set();
  const re =
    /export\s+(?:async\s+)?(?:function|class|const|let|var)\s+([A-Za-z0-9_$]+)|export\s*\{([^}]*)\}/g;
  let m;
  while ((m = re.exec(src))) {
    if (m[1]) names.add(m[1]);
    if (m[2]) {
      for (const part of m[2].split(",")) {
        const t = part.trim();
        if (!t) continue;
        const asMatch = t.match(/\bas\s+([A-Za-z0-9_$]+)$/);
        names.add(asMatch ? asMatch[1] : t.split(/\s+/)[0]);
      }
    }
  }
  return names;
}

const importRe = /import\s+(?:([A-Za-z0-9_$]+)\s*,\s*)?(?:\{([^}]*)\})?\s*from\s*["']([^"']+)["']/g;

let problems = 0;
for (const f of files) {
  const src = readFileSync(f, "utf-8");
  let m;
  while ((m = importRe.exec(src))) {
    const spec = m[3];
    if (!spec.startsWith(".")) continue;
    const target = resolve(dirname(f), spec);
    let targetSrc;
    try {
      targetSrc = readFileSync(target, "utf-8");
    } catch {
      console.log(`MISSING FILE  ${f}  ->  ${spec}`);
      problems++;
      continue;
    }
    const names = exportedNames(targetSrc);
    const wanted = [];
    if (m[1]) wanted.push(m[1]);
    if (m[2]) {
      for (const part of m[2].split(",")) {
        const t = part.trim();
        if (!t) continue;
        wanted.push(t.split(/\s+as\s+/)[0].trim());
      }
    }
    for (const w of wanted) {
      if (!names.has(w)) {
        console.log(`MISSING EXPORT  ${f}  imports "${w}"  from  ${spec}`);
        problems++;
      }
    }
  }
}

console.log(`\nchecked=${files.length} problems=${problems}`);
process.exit(problems === 0 ? 0 : 1);
