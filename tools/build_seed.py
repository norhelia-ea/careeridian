"""One-off, documented normalisation of the externally supplied Phase 2 dataset -> backend/seed_data.json.
Changes are limited to: (1) ASCII id for the one accented id, (2) grammar of generated sentences, (3) the additive `specialties` field.
Profile facts (names, titles, industries, languages, availability, capacities, bios, can_help...) are NOT altered.
Usage: python tools/build_seed.py SUPPLIED.json OUT.json CHANGELOG.md"""
import json, re, sys, unicodedata

src, out, log = sys.argv[1:4]
d = json.load(open(src, encoding="utf-8"))
changes = []

def slug_ascii(i):
    return unicodedata.normalize("NFKD", i).encode("ascii", "ignore").decode()

def lc_first(t):
    return t[0].lower() + t[1:] if len(t) > 1 and not t[1].isupper() else t  # keep acronyms (ESG, SQL, ML, AI)

idmap = {}
for x in d["professionals"] + d["students"]:
    n = slug_ascii(x["id"])
    if n != x["id"]:
        idmap[x["id"]] = n; changes.append(f"id `{x['id']}` -> `{n}` (non-ASCII ids break filenames/URLs across macOS normalisation forms)"); x["id"] = n
for r in d["requests"]:
    r["student_id"] = idmap.get(r["student_id"], r["student_id"]); r["pro_id"] = idmap.get(r["pro_id"], r["pro_id"])

SP = [
 (r"generative ai", "Generative AI"), (r"machine learning|\bml\b", "Machine Learning"),
 (r"customer research|consumer|survey|qualitative", "Consumer Insights"), (r"\bbrand", "Brand Strategy"), (r"segment", "Customer Segmentation"),
 (r"growth|acquisition|conversion|paid media|retention", "Growth Marketing"), (r"marketing analytics|attribution|marketing measurement|incremental", "Marketing Analytics"),
 (r"customer experience|customer needs|customer discovery|customer evidence", "Customer Experience"),
 (r"business intelligence|power bi|dashboard|bi developer|data warehous", "Business Intelligence"), (r"financial|credit risk|economic forecast", "Financial Analytics"),
 (r"\brisk|compliance", "Risk Management"), (r"\besg\b|sustainab|environmental", "ESG and Sustainability"), (r"entrepreneur|startup|founder|fundrais|venture", "Entrepreneurship"),
 (r"product positioning|go-to-market|product manag|prioritize features|product analytics", "Product Strategy"),
 (r"ai governance|digital|cloud|enterprise|ai deployments|data engineering", "Digital Transformation"),
 (r"development|impact evaluation|program design|public programs|monitoring frameworks|policy", "International Development"),
 (r"a/b testing|experiment", "Experimentation"), (r"people analytics|employee data", "People Analytics"), (r"cross-border|regulat", "Regulatory Affairs"),
]
AI_MKT = r"generative ai|ai adoption"
def specialties(x):
    blob = " ".join([x.get("title", ""), " ".join(x.get("can_help", [])), x.get("interested_in", ""), x.get("field_of_study", ""), x.get("wants_to_learn", ""), x.get("background", "")]).lower()
    found = [name for rx, name in SP if re.search(rx, blob)]
    if re.search(AI_MKT, blob) and ("Marketing" in x.get("interests", []) or x.get("field") == "Marketing"):
        found.insert(0, "AI Marketing")
    out_ = []
    for f in found:
        if f not in out_: out_.append(f)
    return out_[:4]

n_fix = 0
for x in d["professionals"]:
    for k in ("background", "bio", "networking_objectives"):
        pass
    # generated sentences used .lower() on the first expertise item: restore acronym casing
    first = x["can_help"][0]
    for k in ("bio", "networking_objectives"):
        bad = first.lower(); good = lc_first(first)
        if bad != good and bad in x[k]:
            x[k] = x[k].replace(bad, good); n_fix += 1
    x["specialties"] = specialties(x)
for x in d["students"]:
    for k in ("background",):
        if re.search(r"\b1 years\b", x[k]):
            x[k] = re.sub(r"\b1 years\b", "1 year", x[k]); n_fix += 1
    w = x["wants_to_learn"]
    if x["networking_objectives"].startswith("Exchange perspectives on ") and x["networking_objectives"].endswith(" and identify practical next steps."):
        x["networking_objectives"] = f"Exchange perspectives on {lc_first(w.rstrip('.'))} and identify practical next steps."; n_fix += 1
    x["specialties"] = specialties(x)
changes.append(f"{n_fix} generated sentences repaired (e.g. '1 years' -> '1 year'; 'perspectives on to turn...' -> 'perspectives on how to turn...'; 'esg'/'sql'/'ml'/'ai' keep acronym casing)")
changes.append("`specialties` added to all 60 profiles (0-4 each) by a documented keyword mapping over title, can_help, field_of_study, wants_to_learn (tools/build_seed.py); it is additive and optional")
d["_note"] = "SYNTHETIC demo data. None of these people exist. Phase 2 population: 20 professionals + 40 students."
json.dump(d, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=2); open(out, "a").write("\n")
open(log, "w").write("# Dataset normalisation (Phase 2)\n\nSupplied: circl-phase2-profiles.json (20 professionals, 40 students, 4 requests).\n\n" + "\n".join("- " + c for c in changes) + "\n")
print("\n".join(changes))
