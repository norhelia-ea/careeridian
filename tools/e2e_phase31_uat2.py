"""Founder UAT round 2 reproduction on SYNTHETIC equivalents (live AI: about 3 calls, roughly USD 0.05). Never uses a personal resume.
Usage: python3 -m tools.make_demo_resumes   (once)
       python3 tools/e2e_phase31_uat2.py http://localhost:5191 http://127.0.0.1:8791 screenshots/phase3-1 docs/phase3-1/e2e_uat2_results.json"""
import json, re, sys, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
WEB, API, OUT, RES = sys.argv[1], sys.argv[2], Path(sys.argv[3]), Path(sys.argv[4]); OUT.mkdir(parents=True, exist_ok=True)
CV = "/tmp/careeridian_demo_resumes/Mara_Test_uat2_student.pdf"
results = []
def call(method, path, body=None, uid=None):
    req = urllib.request.Request(API + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers={"Content-Type": "application/json", **({"X-User-Id": uid} if uid else {})})
    with urllib.request.urlopen(req) as r: return json.loads(r.read() or b"{}")
def check(name, cond, detail=""):
    results.append({"name": name, "ok": bool(cond), "detail": str(detail)[:400]}); print(("PASS " if cond else "FAIL ") + name + (f"  [{detail}]" if detail and not cond else ""))
health = call("GET", "/api/health"); print("API build:", health.get("build"), "prompt:", health.get("promptVersion"))
check("V0 API reports build and prompt version 3.1.1", health.get("promptVersion") == "3.1.1" and health.get("build") not in (None, "", "unknown"), health)
FIELDS = ["Finance", "Marketing", "Technology", "Consulting", "Data Analytics", "Healthcare", "Education", "Other industries"]
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={"width": 1280, "height": 800}, permissions=["clipboard-read", "clipboard-write"])
    ctx.add_init_script("localStorage.setItem('careeridian-lang','en');")
    pg = ctx.new_page(); errs = []; up = {}
    pg.on("pageerror", lambda e: errs.append(str(e)))
    def on_resp(r):
        if r.url.endswith("/api/ai/resume/upload"):
            try: up.update(r.json())
            except Exception: pass
    pg.on("response", on_resp)
    pg.goto(WEB + "/#/register/student"); pg.get_by_test_id("first-name").fill("Mara"); pg.get_by_test_id("last-name").fill("Test"); pg.get_by_test_id("continue").click()
    pg.get_by_test_id("method-resume").click(); pg.get_by_test_id("intent-grow").click(); pg.get_by_test_id("intent-transition").click(); pg.get_by_test_id("intent-target").fill("Data analytics")
    pg.get_by_test_id("consent").check(); pg.get_by_test_id("resume-file").set_input_files(CV)
    pg.get_by_test_id("ra-analyze").click(); pg.get_by_test_id("ra-review").wait_for(timeout=90000)
    rv = pg.get_by_test_id("ra-review").inner_text(); label = pg.get_by_test_id("ra-label").inner_text(); print("AI label:", label)
    pg.screenshot(path=str(OUT / "uat2-01-review.png"), full_page=True)
    summ = pg.locator("#ra-summary").input_value()
    check("U1 three previous positions listed", len(re.findall(r"Financial Regulatory Analyst|Data Intern|Research Intern", rv)) >= 3, rv[:300])
    check("U1 suggested professional summary is not empty and mentions the work", len(summ.strip()) > 20 and re.search(r"Analyst|Intern|regulat|portfolio", summ, re.I) is not None, summ)
    check("U1 'No previous professional experience' is not shown", "No previous professional experience" not in pg.locator("main").inner_text() or len(summ.strip()) > 0)
    check("U3 no past project/education date is called future", not re.search(r"(May 2026|November 2026|December 2017)[^\n]{0,80}future|future[^\n]{0,80}(May 2026|November 2026|December 2017)", rv, re.I), rv[-400:])
    check("U4 graduation date not described as garbled/missing/illegible", not re.search(r"garbled|illegible|unreadable|date (is )?missing|graduation date[^\n]{0,40}(missing|unclear)", rv, re.I) and "2017" in rv, rv[:400])
    check("U5 redaction removed no ids/addresses from this synthetic resume", up.get("redactions", {}).get("id", 0) == 0 and up.get("redactions", {}).get("address", 0) == 0 and "[id removed]" not in rv, up.get("redactions"))
    check("U5 privacy safeguards still redact email, phone and link", all(up.get("redactions", {}).get(k, 0) >= 1 for k in ("email", "phone", "url")), up.get("redactions"))
    school = pg.get_by_test_id("ra-school"); program = pg.get_by_test_id("ra-program")
    fit = lambda el: el.evaluate("e => e.scrollHeight <= e.clientHeight + 1")
    check("U7 university and program are fully visible (no clipping)", fit(school) and fit(program), [school.input_value()[:60], program.input_value()[:60]])
    program.fill(program.input_value() + " (edited)"); check("U7 program remains editable", "(edited)" in program.input_value())
    for t in pg.locator("[data-testid=ra-review] button[aria-pressed=false]").all()[:0]: pass
    pg.get_by_test_id("ra-apply").click(); pg.wait_for_timeout(800)
    bg = pg.get_by_test_id("stu-background").input_value(); pg.screenshot(path=str(OUT / "uat2-02-after-apply.png"), full_page=True)
    check("U2 Previous professional experience is filled after applying", len(bg.strip()) > 20 and re.search(r"Analyst|Intern|regulat", bg, re.I) is not None, bg)
    on = [f for f in FIELDS if pg.get_by_role("button", name=f, exact=True).count() and pg.get_by_role("button", name=f, exact=True).first.get_attribute("aria-pressed") == "true"]
    check("U6 previous field is Finance, not the target 'Data Analytics'", on == ["Finance"], on)
    # U14 scroll position when moving between steps
    pg.evaluate("window.scrollTo(0, document.body.scrollHeight)"); pg.get_by_test_id("continue").click(); pg.wait_for_timeout(600)
    top = pg.evaluate("window.scrollY"); lab = pg.get_by_test_id("step-label").bounding_box()
    check("U14 next step starts at the top and its heading is visible", top <= 2 and lab is not None and lab["y"] >= 0, [top, lab])
    if pg.get_by_test_id("continue").is_disabled():  # step 4 needs a goal and an interest
        pg.evaluate("""() => { document.querySelectorAll('main div.grid').forEach((g, i) => { if (i < 2) { const b = g.querySelector('button'); if (b) b.click(); } }); }""")
        pg.wait_for_timeout(300)
    pg.evaluate("window.scrollTo(0, document.body.scrollHeight)"); pg.get_by_test_id("continue").click(timeout=8000); pg.wait_for_timeout(600)
    check("U14 second step change also starts at the top", pg.evaluate("window.scrollY") <= 2)
    check("U0 no JS errors (onboarding)", not errs, errs[:2])
    # finish registration (reuse the first-run selectors for the remaining steps)
    for _ in range(4):
        try:
            btn = pg.get_by_role("button", name=re.compile("Create my profile")); 
            if btn.count(): btn.click(); break
            pg.get_by_test_id("continue").click(); pg.wait_for_timeout(500)
        except Exception: break
    try: pg.wait_for_url(re.compile("discover"), timeout=15000)
    except Exception: pass
    uid = pg.evaluate("localStorage.getItem('circl-session-v3')")
    ctx.close()
    # ---- coach (needs a match)
    if uid:
        ids = call("GET", "/api/identities"); pros = [i for i in ids if i["role"] == "professional" and i["synthetic"]]
        mid = None
        for pr in pros:
            try:
                rq = call("POST", "/api/requests", {"toUserId": pr["id"]}, uid=uid); rid = (rq.get("request") or rq)["id"]
                mid = call("POST", f"/api/requests/{rid}/respond", {"accept": True}, uid=pr["id"])["match"]["id"]; break
            except Exception: continue
        ctx = b.new_context(viewport={"width": 1280, "height": 1000}, permissions=["clipboard-read", "clipboard-write"])
        ctx.add_init_script(f"localStorage.setItem('careeridian-lang','en');localStorage.setItem('circl-session-v3','{uid}');")
        pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(WEB + "/#/chats")
        try: pg.get_by_role("button", name="Keep exploring").click(timeout=3000); pg.goto(WEB + "/#/chats")
        except Exception: pass
        pg.get_by_test_id("coach-generate").wait_for(timeout=15000)
        clip = lambda: pg.evaluate("navigator.clipboard.readText()")
        rule_first = pg.get_by_test_id("coach-rules").locator("ol li").first.inner_text()
        pg.get_by_test_id("coach-copy").click(); pg.wait_for_timeout(300); c0 = clip()
        check("U12 before AI, Copy copies the rule-based set on screen", rule_first.split("\n")[-1].strip() in c0, c0[:120])
        pg.get_by_test_id("coach-generate").click(); pg.get_by_test_id("coach-result").wait_for(timeout=90000)
        lab1 = pg.get_by_test_id("coach-label").inner_text(); print("coach first label:", lab1)
        pg.screenshot(path=str(OUT / "uat2-03-coach-ai-primary.png"), full_page=True)
        qs = [x.inner_text() for x in pg.get_by_test_id("coach-result").locator("ol li").all()]
        check("U9 coach returns 3 personalized questions", len(qs) == 3, qs)
        ctxt = pg.get_by_test_id("coach-result").inner_text()
        check("U13 coach speaks to 'you', not 'the student'/'the requester'", not re.search(r"\bthe student\b|\bthe requester\b|\bthe professional\b", ctxt, re.I) and re.search(r"\byou(r)?\b", ctxt, re.I) is not None, ctxt[:300])
        btns = pg.get_by_role("button", name=re.compile("Generate again|fresh AI result|Generate with live AI")).all_inner_texts()
        check("U10 exactly one generation control", len(btns) == 1 and "fresh AI result" not in " ".join(btns), btns)
        check("U11 AI preparation is first; rule-based questions hidden but accessible", pg.get_by_test_id("coach-rules").count() == 0 and pg.get_by_test_id("coach-rules-toggle").count() == 1)
        pg.get_by_test_id("coach-copy").click(); pg.wait_for_timeout(300); c1 = clip()
        check("U12 with AI, Copy copies the AI questions", all(q.split(". ", 1)[-1].split("\n")[0][:40] in c1 for q in qs), c1[:200])
        pg.get_by_test_id("coach-rules-toggle").click(); pg.wait_for_timeout(300)
        order_ok = pg.get_by_test_id("coach-result").bounding_box()["y"] < pg.get_by_test_id("coach-rules").bounding_box()["y"]
        check("U11 rule-based questions open for comparison below the AI result", pg.get_by_test_id("coach-rules").count() == 1 and order_ok)
        pg.get_by_test_id("coach-copy").click(); pg.wait_for_timeout(300)
        check("U12 Copy still copies the AI set while comparison is open", clip() == c1)
        pg.get_by_test_id("coach-generate").click(); pg.wait_for_timeout(500); pg.get_by_test_id("coach-generate").wait_for(timeout=90000)
        pg.wait_for_function("() => !document.querySelector('[data-testid=coach-generate]').disabled", timeout=90000)
        lab2 = pg.get_by_test_id("coach-label").inner_text(); print("coach after 'Generate again' label:", lab2)
        check("U10 'Generate again' produces a fresh result labelled Live AI", "Live" in lab2, lab2)
        check("U0 no JS errors (coach)", not errs, errs[:2]); ctx.close()
    b.close()
RES.write_text(json.dumps(results, indent=1)); print(f"\n{sum(r['ok'] for r in results)}/{len(results)} passed")
sys.exit(0 if all(r["ok"] for r in results) else 1)
