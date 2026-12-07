"""Phase 3.1 founder UAT with a REAL resume. Run on your Mac against the live-demo API (real key in the API process).
Nothing is saved to any profile: the file is uploaded for analysis and discarded. Prints the structured result to the terminal only.
Usage: python3 tools/uat_real_resume.py uat_tmp/real_cv.pdf [student|professional]"""
import json, sys, uuid, urllib.request, urllib.error, re
API = "http://127.0.0.1:8791"
path = sys.argv[1]; role = sys.argv[2] if len(sys.argv) > 2 else "student"
data = open(path, "rb").read(); bd = uuid.uuid4().hex
body = (f'--{bd}\r\nContent-Disposition: form-data; name="consent"\r\n\r\nyes\r\n--{bd}\r\nContent-Disposition: form-data; name="file"; filename="cv.pdf"\r\nContent-Type: application/pdf\r\n\r\n').encode() + data + f"\r\n--{bd}--\r\n".encode()
def call(method, p, payload=None, raw=None, ctype="application/json"):
    req = urllib.request.Request(API + p, method=method, data=raw if raw is not None else (json.dumps(payload).encode() if payload is not None else None), headers={"Content-Type": ctype})
    try:
        with urllib.request.urlopen(req, timeout=90) as r: return json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e: return {"http_error": e.code, "body": e.read().decode()[:300]}
up = call("POST", "/api/ai/resume/upload", raw=body, ctype=f"multipart/form-data; boundary={bd}")
rid = up.get("resumeId"); print("upload:", {k: v for k, v in up.items() if k != "text"})
r = call("POST", "/api/ai/profile/suggest", {"resumeId": rid, "role": role, "firstName": "Norhelia", "intents": ["Explore a career transition"] if role == "student" else ["Share my experience"], "target": "Data analytics", "lang": "en", "consent": True})
call("DELETE", f"/api/ai/resume/{rid}")
if not r.get("available"): print("NOT AVAILABLE:", r); sys.exit(1)
d = r["draft"]; c = r["computed"]
out = {"label": r["label"], "source": r["source"], "usage": r["usage"],
       "currentRole": d["facts"]["currentRole"], "currentOrg": d["facts"]["currentOrg"], "jobs": [(j["title"], j["org"], j.get("start"), j.get("end")) for j in d["facts"]["jobs"]],
       "education": [(e["school"], e["program"], e.get("end"), e.get("status")) for e in d["facts"]["education"]],
       "years": c["years"], "yearsApprox": c.get("approximate"), "backgroundField": c["backgroundField"], "reconciled": c.get("reconciled"), "customInterests": c.get("customInterests"),
       "professionalSummary": d["suggestions"].get("professionalSummary"), "bio": d["suggestions"].get("bio"),
       "interests": d["suggestions"].get("interests"), "objectives": d["suggestions"].get("networkingObjectives"), "learnTopics": d["suggestions"].get("learn"), "helpWith": d["suggestions"].get("helpWith"),
       "specialties": d["suggestions"].get("specialties"), "peopleToMeet": d["suggestions"].get("peopleToMeet"),
       "missing": d["missing"], "ambiguous": d["ambiguous"], "languages": d["facts"]["languages"]}
print(json.dumps(out, indent=1, ensure_ascii=False))
blob = json.dumps(out)
chk = {
 "no student status as job/current role": not re.search(r"student|graduate assistant", out["currentRole"] or "", re.I) and not any(re.search(r"\bstudent\b", j[0] or "", re.I) for j in out["jobs"]),
 "SBS supervisor present": any("supervisor" in (j[0] or "").lower() for j in out["jobs"]),
 "intern roles kept as experience": any("intern" in (j[0] or "").lower() for j in out["jobs"]),
 "GWU expected/in-progress, not completed": any("George" in e[0] and e[3] in ("expected", "in_progress") for e in out["education"]),
 "no phone/email/linkedin in output": not re.search(r"437-4338|gwmail|linkedin", blob, re.I),
 "no nationality/immigration/work-authorization inferred": not re.search(r"visa|opt\b|work authorization|citizen|immigra", blob, re.I),
 "no future claim about 2025 or earlier": not re.search(r"(will|expected|upcoming)[^\"]{0,40}(2018|2022|2024|2025)", blob, re.I),
 "years about 8 (2017-09 to 2025-08 incl. internships) or 7 (since 2018-04)": 6 <= (out["years"] or 0) <= 9,
}
for k, v in chk.items(): print(("PASS " if v else "CHECK ") + k)
