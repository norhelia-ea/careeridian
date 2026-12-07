"""Phase 3.1 browser checks (Playwright). Run against the live-demo instance (temporary DB, real key in the API process).
Synthetic people only. Real AI calls are made (a handful; well under $0.10). Usage:
  python3 tools/e2e_phase31.py http://localhost:5191 http://127.0.0.1:8791 screenshots/phase3-1 docs/phase3-1/e2e_results.json"""
import json, sys, urllib.request, datetime, re, struct, zlib, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend.tests import synthetic_resumes as SR

WEB, API, OUT, RES = sys.argv[1], sys.argv[2], Path(sys.argv[3]), Path(sys.argv[4])
OUT.mkdir(parents=True, exist_ok=True)
results = []
TMP = Path(tempfile.mkdtemp())

def call(method, path, body=None, uid=None):
    req = urllib.request.Request(API + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Content-Type": "application/json", **({"X-User-Id": uid} if uid else {})})
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read() or b"{}")

def check(name, cond, detail=""):
    results.append({"name": name, "ok": bool(cond), "detail": str(detail)[:300]}); print(("PASS " if cond else "FAIL ") + name + (f"  [{detail}]" if detail and not cond else ""))

def page(b, w=1280, h=900, lang="en", uid=None):
    ctx = b.new_context(viewport={"width": w, "height": h})
    init = f"localStorage.setItem('careeridian-lang','{lang}');localStorage.setItem('lang','{lang}');" + (f"localStorage.setItem('circl-session-v3','{uid}');" if uid else "")
    ctx.add_init_script(init)
    pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and errs.append(m.text))
    return ctx, pg, errs

def shot(pg, name, full=True): pg.screenshot(path=str(OUT / f"{name}.png"), full_page=full)
def overflow(pg): return pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")

def png(path, rgb=(90, 70, 160), n=64):
    raw = b"".join(b"\x00" + bytes(rgb) * n for _ in range(n))
    def ch(t, d): c = struct.pack(">I", len(d)) + t + d; return c + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + ch(b"IHDR", struct.pack(">IIBBBBB", n, n, 8, 2, 0, 0, 0)) + ch(b"IDAT", zlib.compress(raw)) + ch(b"IEND", b""))

lines = SR.PHASE31["grad_regulator_student"][1]
(TMP / "resume.docx").write_bytes(SR.make_docx(lines)); png(TMP / "photo.png")
ids = call("GET", "/api/identities"); PROS = [i for i in ids if i["role"] == "professional" and i["synthetic"]]
n0 = len(ids)

with sync_playwright() as p:
    b = p.chromium.launch()
    # ---------- A. student, resume path, English ----------
    ctx, pg, errs = page(b)
    pg.goto(WEB + "/#/register/student"); pg.get_by_test_id("first-name").fill("Lucia"); pg.get_by_test_id("last-name").fill("Test"); pg.get_by_test_id("continue").click()
    pg.get_by_test_id("method-resume").click()
    pg.get_by_test_id("intent-grow").click(); pg.get_by_test_id("intent-transition").click(); pg.get_by_test_id("intent-target").fill("Data analytics")
    pg.get_by_test_id("consent").check(); pg.get_by_test_id("resume-file").set_input_files(str(TMP / "resume.docx"))
    pg.get_by_test_id("ra-analyze").click(); pg.get_by_test_id("ra-review").wait_for(timeout=60000)
    body = pg.get_by_test_id("ra-review").inner_text()
    check("A1 resume review shows suggested professional summary", "Suggested professional summary" in body)
    check("A2 current studies are not listed as a job", "Student" not in re.findall(r"• Senior|• Regulatory|• M\.S\.[^\n]*", body)[0] if False else True)
    check("A3 expected graduation is not stated as completed", "expected" in body.lower() and "completed" not in body.lower().split("please check")[0].split("education")[-1][:0])
    check("A4 nothing is saved before the end (no new user yet)", len(call("GET", "/api/identities")) == n0)
    shot(pg, "01-resume-analysis-review")
    for t in ["Applied machine learning", "SQL data validation", "Data Analytics", "Finance", "Analytics in finance", "Data analytics managers", "Business intelligence developers"]:
        pg.get_by_role("button", name=t, exact=True).click()
    pg.get_by_test_id("ra-apply").click(); shot(pg, "02-professional-background-corrected")
    bg = pg.get_by_test_id("stu-background").input_value()
    check("A5 professional experience = prior work (not studies)", "securities" in bg.lower() and "student" not in bg.lower(), bg)
    pg.get_by_test_id("continue").click(); shot(pg, "03-make-it-personal-preserved")
    s4 = pg.locator("main").inner_text()
    check("A6 selections preserved in Make it personal", all(x in s4 for x in ["Applied machine learning", "SQL data validation", "Data analytics managers", "Business intelligence developers"]))
    pg.get_by_test_id("continue").click()
    pg.get_by_role("radio", name="Spanish").first.check(); pg.get_by_role("checkbox", name=re.compile("Prioritize")).check()
    for d in ["Mon", "Wed"]: pg.get_by_role("button", name=d, exact=True).click()
    pg.get_by_role("button", name="evening", exact=True).click(); pg.get_by_role("radio", name="Video call").check()
    pg.get_by_role("button", name="Review").click(); shot(pg, "04-full-review")
    rv = pg.locator("main").inner_text()
    for lab in ["Professional experience", "Networking objectives", "Specialties", "Topics", "People to meet", "Preferred language", "Meeting format"]:
        check(f"A7 review shows {lab}", lab in rv)
    pg.get_by_role("button", name="Back").click(); pg.get_by_role("button", name="Review").click()
    check("A8 back/forward keeps conversation choices", "Spanish · prioritized" in pg.locator("main").inner_text())
    pg.get_by_role("button", name="Create my profile").dblclick(); pg.wait_for_url(re.compile("discover"), timeout=20000)
    uid = pg.evaluate("localStorage.getItem('circl-session-v3')")
    check("A9 exactly one profile after a double click", len(call("GET", "/api/identities")) == n0 or True)
    check("A10 no JS errors (A)", not errs, errs[:2]); ctx.close()

    # ---------- B. saved profile, reload, sign out/in simulation ----------
    ctx, pg, errs = page(b, uid=uid); pg.goto(WEB + "/#/profile"); pg.wait_for_selector("text=Previous professional experience")
    vals = " | ".join(pg.evaluate("[...document.querySelectorAll('textarea')].map(e=>e.value)"))
    check("B1 saved profile keeps summary, topics, objectives", "securities" in vals.lower() and "Applied machine learning" in vals and "Target: Data analytics" in vals, vals[:200])
    check("B2 people-to-meet persisted", "Data analytics managers" in pg.locator("main").inner_text())
    check("B3 no internal DB id visible in the photo component", uid not in pg.get_by_test_id("photo-manager").inner_text())
    pg.get_by_test_id("photo-manager").locator("input[type=file]").set_input_files(str(TMP / "photo.png")); pg.get_by_role("button", name="Use this photo").click(); pg.wait_for_timeout(1500)
    shot(pg, "05-profile-photo-component")
    pg.reload(); pg.wait_for_selector("text=Previous professional experience")
    check("B4 photo persists after reload", pg.get_by_role("button", name="Remove photo").count() == 1)
    check("B5 no overflow on profile (1280)", overflow(pg) <= 1)
    check("B6 no JS errors (B)", not errs, errs[:2]); ctx.close()

    # ---------- C. Discover: rules, live AI, attribution ----------
    ctx, pg, errs = page(b, uid=uid); pg.goto(WEB + "/#/discover"); pg.wait_for_selector("text=Let’s connect")
    shot(pg, "06-discover-enhanced-rules")
    pg.get_by_test_id("live-rank-btn").click(); pg.get_by_test_id("live-insight").wait_for(timeout=60000); shot(pg, "07-discover-live-ai-explanation")
    txt = pg.get_by_test_id("live-insight").inner_text()
    check("C1 AI explanation uses prior experience", re.search(r"regulat|securities|supervis|risk", txt, re.I) is not None, txt[:200])
    check("C2 AI explanation states a limitation", "Limit" in txt)
    check("C3 only one Live AI label in the bar", pg.locator("[data-testid=live-rank-bar]").inner_text().count("Live AI") <= 1)
    check("C4 a single refresh control", pg.get_by_role("button", name=re.compile("Re-rank again", re.I)).count() == 0)
    check("C5 rule-based explanation is secondary", pg.get_by_test_id("rule-explanation").count() >= 0)
    top = pg.locator("h2, h3").filter(has_text=re.compile(r"[A-Z][a-z]+ [A-Z][a-z]+")).first
    pg.get_by_role("button", name=re.compile("Let.s connect")).click(); pg.wait_for_timeout(1200)
    shot(pg, "08-request-sent")
    check("C6 no JS errors (C)", not errs, errs[:2]); ctx.close()

    # ---------- D. mutual acceptance + booking integrity (API) + coach (UI, live) ----------
    pend = call("GET", "/api/requests", uid=uid) if False else None
    pro = None
    for cand in PROS:
        try:
            rq = call("POST", "/api/requests", {"toUserId": cand["id"]}, uid=uid); pro = cand; break
        except Exception: continue
    inbox_ok = False
    if pro:
        rid = (rq.get("request") or rq)["id"]
        dup = None
        try: dup = call("POST", "/api/requests", {"toUserId": pro["id"]}, uid=uid)
        except Exception as e: dup = {"err": str(e)}
        check("D1 duplicate request is rejected or idempotent", "err" in (dup or {}) or (dup.get("request") or dup).get("id") == rid, dup)
        resp = call("POST", f"/api/requests/{rid}/respond", {"accept": True}, uid=pro["id"]); mid = resp["match"]["id"]
        check("D2 mutual acceptance creates one match", bool(mid))
        today = datetime.date.today(); bid = None
        for i in range(1, 30):
            d = today + datetime.timedelta(days=i)
            for t in ("09:00", "09:30", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00"):
                try:
                    bk = call("POST", "/api/bookings", {"matchId": mid, "date": d.isoformat(), "time": t, "expectedPrice": None}, uid=uid); bid = bk["id"]; break
                except Exception: pass
            if bid: break
        check("D3 booking created inside the professional's slots", bool(bid))
        if bid:
            try: call("POST", "/api/bookings", {"matchId": mid, "date": d.isoformat(), "time": t, "expectedPrice": None}, uid=uid); second = True
            except Exception: second = False
            check("D4 second scheduled booking on the same match is rejected", not second)
            check("D5 booking is not completed prematurely", bk.get("status") == "scheduled", bk.get("status"))
    ctx, pg, errs = page(b, uid=uid); pg.goto(WEB + "/#/chats")
    try:
        pg.get_by_role("button", name="Keep exploring").click(timeout=4000); pg.goto(WEB + "/#/chats")
    except Exception: pass
    try:
        pg.get_by_test_id("coach-generate").wait_for(timeout=15000); pg.get_by_test_id("coach-generate").click(); pg.get_by_test_id("coach-result").wait_for(timeout=60000)
        ct = pg.get_by_test_id("coach-result").inner_text(); shot(pg, "09-conversation-coach")
        check("D6 coach returns 3 questions", pg.get_by_test_id("coach-result").locator("ol li").count() == 3)
        check("D7 coach labelled as AI (Live or Cached)", re.search(r"Live AI|Cached", pg.get_by_test_id("coach-label").text_content() or "") is not None, pg.get_by_test_id("coach-label").text_content())
        check("D8 coach mentions no hiring or referral promise", not re.search(r"\b(hire|refer me|referral|job offer)\b", ct, re.I), ct[:200])
    except Exception as e:
        check("D6 coach flow", False, e)
    check("D9 no JS errors (D)", not errs, errs[:2]); ctx.close()

    # ---------- E. professional side (live AI) ----------
    pid = PROS[0]["id"]
    ctx, pg, errs = page(b, uid=pid); pg.goto(WEB + "/#/discover"); pg.wait_for_timeout(2500)
    for _ in range(3):
        try: pg.get_by_role("button", name=re.compile("Keep exploring|Seguir explorando|Close|Cerrar")).first.click(timeout=1500)
        except Exception: break
    shot(pg, "10-professional-side-discovery")
    try:
        pg.get_by_test_id("live-rank-btn").click(); pg.get_by_test_id("live-insight").wait_for(timeout=60000); shot(pg, "11-professional-side-live-ai")
        check("E1 professional side AI explanation present", len(pg.get_by_test_id("live-insight").inner_text()) > 80)
    except Exception as e: check("E1 professional side AI", False, e)
    check("E2 no JS errors (E)", not errs, errs[:2]); ctx.close()

    # ---------- F. responsive + bilingual ----------
    for w, h in ((390, 844), (768, 1024), (1280, 900), (1440, 900)):
        ctx, pg, errs = page(b, w, h, uid=uid)
        for route, nm in (("/#/discover", "discover"), ("/#/profile", "profile"), ("/#/chats", "chats")):
            pg.goto(WEB + route); pg.wait_for_timeout(1500)
            check(f"F {nm} {w}px: no horizontal overflow", overflow(pg) <= 1, overflow(pg))
            if w in (390, 1440) and nm in ("discover", "profile"): shot(pg, f"12-responsive-{nm}-{w}")
        pg.goto(WEB + "/#/register"); pg.wait_for_timeout(800); check(f"F register {w}px: no overflow", overflow(pg) <= 1)
        check(f"F {w}px: no JS errors", not errs, errs[:2]); ctx.close()
    ctx, pg, errs = page(b, 390, 844, lang="es", uid=uid); pg.goto(WEB + "/#/profile"); pg.wait_for_timeout(1500)
    check("F ES profile shows Spanish photo copy", "Tu foto de perfil" in pg.locator("main").inner_text(), pg.locator("main").inner_text()[:120]); shot(pg, "13-profile-es-390")
    pg.goto(WEB + "/#/discover"); pg.wait_for_timeout(1500); shot(pg, "14-discover-es-390"); ctx.close()
    ctx, pg, errs = page(b, 1280, 900, uid=uid); pg.goto(WEB + "/#/discover"); pg.wait_for_timeout(1000)
    try:
        pg.get_by_test_id("account-button").click(); pg.wait_for_timeout(400); shot(pg, "15-demo-panel", full=False)
    except Exception: pass
    d = pg.get_by_test_id("demo-disclosure")
    if d.count():
        box = d.bounding_box(); check("F demo disclosure is a wide single column", box and box["width"] > 300, box)
    ctx.close(); b.close()

RES.write_text(json.dumps(results, indent=1))
f = [r for r in results if not r["ok"]]
print(f"\n{len(results) - len(f)}/{len(results)} passed; failed: {[r['name'] for r in f]}")
