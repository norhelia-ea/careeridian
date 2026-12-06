// Runs the deterministic methods A (baseline) and B (enhanced rules) on the synthetic scenarios. Reproducible, no network, no AI.
// Usage: node tools/eval/ab_rules.mjs <scenarios.json> <out.json>
import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
const out = join(tmpdir(), `matching-${process.pid}.mjs`);
await build({ entryPoints: ["src/lib/matching.ts"], bundle: true, format: "esm", outfile: out, loader: { ".json": "json" }, logLevel: "silent" });
const m = await import(pathToFileURL(out).href);
const sc = JSON.parse(readFileSync(process.argv[2], "utf8"));
const full = (p, role) => ({ id: p.key, role, lastName: "", avatar: { top: "#000" }, synthetic: true, learnTopics: [], ...p.data });
const res = {};
for (const s of sc) {
  const seeker = full(s.seeker, s.seekerRole); const cands = s.candidates.map((c) => full(c, s.seekerRole === "student" ? "professional" : "student"));
  res[s.id] = {};
  for (const mode of ["baseline", "enhanced"]) {
    const r = s.seekerRole === "student" ? m.rank(seeker, cands, mode, []).map((x) => ({ id: x.pro.id, score: x.score })) : m.rankStudents(seeker, cands, mode, []).map((x) => ({ id: x.student.id, score: x.score }));
    res[s.id][mode] = r;
  }
}
writeFileSync(process.argv[3], JSON.stringify(res, null, 1));
if (process.argv[4]) {   // deterministic coach questions (rule-based) for the coach scenarios
  const co = join(tmpdir(), `coach-${process.pid}.mjs`);
  await build({ entryPoints: ["src/lib/coach.ts"], bundle: true, format: "esm", outfile: co, loader: { ".json": "json" }, logLevel: "silent" });
  const c = await import(pathToFileURL(co).href);
  const cs = JSON.parse(readFileSync(process.argv[4], "utf8")); const o = {};
  for (const x of cs) o[x.id] = c.conversationTopics(full(x.student, "student"), full(x.pro, "professional"), 0, x.lang || "en");
  writeFileSync(process.argv[5], JSON.stringify(o, null, 1));
}
console.log("A/B rankings written for", Object.keys(res).length, "scenarios");
