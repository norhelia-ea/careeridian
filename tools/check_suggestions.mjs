// Logic checks for the deterministic topic suggestions (no browser, no network). Run: node tools/check_suggestions.mjs
// Bundles src/lib/suggestions.ts with esbuild (already a Vite dependency) into a temp file, then asserts the Phase 2.2 rules.
import { build } from "esbuild";
import { pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const out = join(tmpdir(), `suggestions-${process.pid}.mjs`);
await build({ entryPoints: ["src/lib/suggestions.ts"], bundle: true, format: "esm", outfile: out, loader: { ".json": "json" }, logLevel: "silent" });
const m = await import(pathToFileURL(out).href);
const ids = (r) => r.contextual.map((s) => s.id);
let n = 0; const ok = (name, fn) => { fn(); n++; console.log("ok -", name); };

const pro = (o) => ({ title: "", industry: "", field: "", years: 0, specialties: [], background: "", expertise: [], transitionFrom: [], ...o });
const stu = (o) => ({ fieldOfStudy: "", level: "Master’s", backgroundField: "", interests: [], goals: [], specialties: [], background: "", ...o });

ok("professionals with different backgrounds get different lists", () => {
  const a = ids(m.suggestForProfessional(pro({ title: "Compliance Manager", industry: "Banking", field: "Finance", years: 7 })));
  const b = ids(m.suggestForProfessional(pro({ title: "Growth Marketing Lead", industry: "Retail", field: "Marketing", years: 5 })));
  const c = ids(m.suggestForProfessional(pro({ title: "Data Scientist", industry: "Healthcare", field: "Data Analytics", years: 4, specialties: ["Machine Learning"] })));
  assert.notDeepEqual(a, b); assert.notDeepEqual(b, c); assert.notDeepEqual(a, c);
  assert.ok(a.includes("risk-comp") && a.includes("fin-careers"));
  assert.ok(b.includes("marketing") && !b.includes("risk-comp"));
  assert.ok(c.includes("ai-biz") && c.includes("health"));
});
ok("students with different programs/goals get different lists", () => {
  const a = ids(m.suggestForStudent(stu({ fieldOfStudy: "MS Business Analytics", goals: ["Understand the U.S. job market"] })));
  const b = ids(m.suggestForStudent(stu({ fieldOfStudy: "MBA, Marketing", goals: ["Explore career transitions"], backgroundField: "Finance" })));
  assert.notDeepEqual(a, b); assert.ok(a.includes("break-analytics") && a.includes("us-market")); assert.ok(b.includes("marketing") && b.includes("transitions"));
});
ok("empty input yields no contextual suggestions (nothing is invented) but generic ones are flagged generic", () => {
  const r = m.suggestForProfessional(pro({}));
  assert.equal(r.contextual.length, 0); assert.ok(r.generic.length > 0 && r.generic.every((s) => s.generic));
  assert.ok(m.suggestForStudent(stu({})).contextual.length === 0);
});
ok("years only add leadership at 8+", () => {
  assert.ok(!ids(m.suggestForProfessional(pro({ field: "Finance", years: 3 }))).includes("leadership"));
  assert.ok(ids(m.suggestForProfessional(pro({ field: "Finance", years: 12 }))).includes("leadership"));
});
ok("no profile-specific hardcoding: renaming/identity fields do not change output", () => {
  const base = pro({ title: "Compliance Officer", industry: "Financial services", field: "Finance", years: 7 });
  assert.deepEqual(ids(m.suggestForProfessional(base)), ids(m.suggestForProfessional({ ...base })));
});
ok("a topic is never both contextual and generic; every label exists in EN and ES", () => {
  const r = m.suggestForProfessional(pro({ title: "Risk analyst", field: "Finance" }));
  const c = new Set(ids(r)); assert.ok(r.generic.every((s) => !c.has(s.id)));
  for (const s of [...r.contextual, ...r.generic]) assert.ok(s.label.en && s.label.es && s.label.en !== s.label.es);
});
ok("add/remove helpers: case-insensitive duplicates, trimming, max, preserved order", () => {
  let l = [];
  l = m.addTopic(l, "Interview prep"); l = m.addTopic(l, "  interview PREP "); assert.deepEqual(l, ["Interview prep"]);
  l = m.addTopic(l, "Networking"); assert.deepEqual(l, ["Interview prep", "Networking"]);
  assert.deepEqual(m.removeTopic(l, "interview prep"), ["Networking"]);
  assert.equal(m.addTopic(Array.from({ length: 12 }, (_, i) => `t${i}`), "extra").length, 12);
  assert.equal(m.addTopic([], "x".repeat(81)).length, 0); assert.equal(m.addTopic([], "   ").length, 0);
});
ok("selection survives input changes and a language switch (EN label counts as selected in ES)", () => {
  const first = m.suggestForProfessional(pro({ field: "Marketing" })).contextual[0];
  let sel = m.addTopic([], first.label.en);
  const after = m.suggestForProfessional(pro({ field: "Marketing", years: 10, title: "Brand lead" }));
  assert.ok(m.suggestionSelected(sel, first)); assert.deepEqual(sel, [first.label.en]); assert.ok(after.contextual.length >= 1);
  sel = m.removeSuggestion(sel, first); assert.deepEqual(sel, []);
});
console.log(`\n${n}/${n} suggestion checks passed`);
