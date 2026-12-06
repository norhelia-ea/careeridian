"""Phase 3 browser checks (Playwright) against a TEMP database and a MOCKED AI provider (tools/mock_ai_server.py). Results are MOCK results, not live AI.
Synthetic people only. Usage: python3 tools/e2e_phase3.py <web-url> <api-url> <screenshot-dir> <results.json> <res-dir> <mode-file>"""
import json, sys, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

WEB, API, OUT, RES, FILES, MODE = sys.argv[1], sys.argv[2], Path(sys.argv[3]), Path(sys.argv[4]), Path(sys.argv[5]), Path(sys.argv[6])
OUT.mkdir(parents=True, exist_ok=True)
results = []

def call(method, path, body=None, uid=None):
    req = urllib.request.Request(API + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers={"Content-Type": "application/json", **({"X-User-Id": uid} if uid else {})})
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read() or b"{}")

def check(name, cond, detail=""):
    results.append({"name": name, "ok": bool(cond), "detail": detail}); print(("PASS " if cond else "FAIL ") + name + (f"  [{detail}]" if detail and not cond else ""))

def newpage(b, w=1280, h=900, lang="en"):
    ctx = b.new_context(viewport={"width": w, "height": h}); ctx.add_init_script(f"localStorage.setItem('careeridian-lang','{lang}');")
    pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and errs.append(m.text))
    return ctx, pg, errs

def start(pg, first, last, role):
    pg.goto(WEB + "/#/register"); pg.wait_for_selector("[data-testid=step-title]"); pg.get_by_test_id("first-name").fill(first); pg.get_by_test_id("last-name").fill(last); pg.get_by_test_id(f"role-{role}").click(); pg.get_by_test_id("continue").click()

def shot(pg, name): pg.screenshot(path=str(OUT / f"{name}.png"), full_page=True)

with sync_playwright() as p:
    b = p.chromium.launch()
    # ---- A. professional, resume path, happy path (MOCK provider)
    MODE.write_text("ok")
    ctx, pg, errs = newpage(b); start(pg, "Rita", "Mockpro", "professional")
    check("resume card is enabled when AI is configured", pg.get_by_test_id("method-resume").evaluate("e=>e.tagName") == "BUTTON")
    check("manual card is equally available", pg.get_by_test_id("method-manual").is_enabled())
    pg.get_by_test_id("method-resume").click()
    check("career intent + consent shown before any upload", pg.get_by_test_id("consent-box").is_visible() and pg.get_by_test_id("intent-experience").is_visible())
    check("analyze disabled until intent+consent+file", pg.get_by_test_id("ra-analyze").is_disabled())
    check("continue disabled while suggestions not applied", pg.get_by_test_id("continue").is_disabled())
    shot(pg, "MOCK-01-career-intent-and-consent")
    pg.get_by_test_id("intent-experience").click(); pg.get_by_test_id("intent-support").click()
    pg.get_by_test_id("resume-file").set_input_files(str(FILES / "finance.docx"))
    check("still disabled without consent", pg.get_by_test_id("ra-analyze").is_disabled())
    pg.get_by_test_id("consent").check()
    check("analyze enabled after all three", pg.get_by_test_id("ra-analyze").is_enabled())
    pg.get_by_test_id("ra-analyze").click()
    pg.get_by_test_id("ra-review").wait_for(timeout=15000)
    check("review shows AI label", "AI" in pg.get_by_test_id("ra-label").text_content())
    check("title extracted and editable", pg.get_by_test_id("ra-title").input_value() == "Senior Risk Manager")
    pressed = pg.locator("[data-testid^=ra-group-] button[aria-pressed=true]").count()
    check("no suggestion chip is auto-selected", pressed == 0, str(pressed))
    check("missing info listed", "availability" in pg.get_by_test_id("ra-missing").text_content())
    shot(pg, "MOCK-02-extraction-review")
    pg.get_by_test_id("ra-title").fill("Senior Risk Manager (edited)")
    pg.locator("[data-testid=ra-group-help] button").first.click()
    pg.locator("[data-testid=ra-group-spec] button").first.click()
    pg.get_by_test_id("ra-apply").click()
    pg.get_by_test_id("prefill-note").wait_for()
    check("step 3 prefilled with edited value", pg.get_by_test_id("pro-title").input_value() == "Senior Risk Manager (edited)")
    check("years computed deterministically (2012-present, year-only dates counted as whole years = 15)", pg.locator("input[type=number]").first.input_value() == "15", pg.locator("input[type=number]").first.input_value())
    shot(pg, "MOCK-03-prefilled-profile")
    pg.get_by_test_id("continue").click()  # to step 4
    body = pg.locator("main").inner_text()
    check("only the selected help topic carried over", "Careers in risk and compliance" in body and "Regulatory reporting basics" not in body)
    pg.get_by_test_id("continue").click()  # step 5 availability
    check("availability still requires explicit input", pg.get_by_test_id("continue").is_disabled())
    check("no JS errors (A)", not errs, str(errs[:2]))
    ctx.close()

    # ---- B. failure modes -> understandable fallback, nothing lost
    for mode, label in (("fail_rate", "rate limit"), ("invalid", "invalid response"), ("fail_auth", "bad key")):
        MODE.write_text(mode)
        ctx, pg, errs = newpage(b); start(pg, "Fiona", "Fallback", "professional"); pg.get_by_test_id("method-resume").click()
        pg.get_by_test_id("intent-network").click(); pg.get_by_test_id("resume-file").set_input_files(str(FILES / f"finance.pdf" if mode != "invalid" else FILES / "student.pdf")); pg.get_by_test_id("consent").check(); pg.get_by_test_id("ra-analyze").click()
        pg.get_by_test_id("ra-fallback").wait_for(timeout=15000)
        txt = pg.get_by_test_id("ra-fallback").text_content()
        check(f"[{label}] clear fallback message, labelled rule-based", "Rule-based" in txt or "rule-based" in txt, txt[:90])
        if mode == "fail_rate": shot(pg, "MOCK-04-rule-based-fallback")
        pg.get_by_role("button", name="Continue manually").click()
        check(f"[{label}] manual path continues with the name kept", pg.get_by_test_id("continue").is_enabled() and "Fiona" in pg.get_by_test_id("step-title").text_content())
        ctx.close()
    MODE.write_text("ok")

    # ---- C. unsupported / scanned files
    ctx, pg, errs = newpage(b); start(pg, "Ulises", "Badfile", "student"); pg.get_by_test_id("method-resume").click()
    pg.get_by_test_id("intent-grow").click(); pg.get_by_test_id("consent").check()
    for f, frag in (("fake.pdf", "PDF and DOCX"), ("scanned.pdf", "scanned")):
        pg.get_by_test_id("resume-file").set_input_files(str(FILES / f)); pg.get_by_test_id("ra-analyze").click()
        pg.get_by_test_id("ra-error").wait_for(timeout=10000)
        check(f"{f}: understandable error", frag in pg.get_by_test_id("ra-error").text_content(), pg.get_by_test_id("ra-error").text_content()[:80])
    shot(pg, "MOCK-05-unreadable-file-error")
    pg.get_by_test_id("ra-manual").click()
    check("manual path after unreadable file", pg.get_by_test_id("continue").is_enabled())
    ctx.close()

    # ---- D. student, Spanish UI, apply and register; only approved data saved
    ctx, pg, errs = newpage(b, lang="es"); start(pg, "Sara", "Mockstudent", "student"); pg.get_by_test_id("method-resume").click()
    check("ES: consent copy in Spanish", "Anthropic" in pg.get_by_test_id("consent-box").text_content() and "currículum" in pg.get_by_test_id("consent-box").text_content())
    pg.get_by_test_id("intent-transition").click(); pg.get_by_test_id("intent-target").fill("Product management")
    pg.get_by_test_id("resume-file").set_input_files(str(FILES / "student.pdf")); pg.get_by_test_id("consent").check(); pg.get_by_test_id("ra-analyze").click()
    pg.get_by_test_id("ra-review").wait_for(timeout=15000)
    shot(pg, "MOCK-06-student-review-es")
    pg.locator("[data-testid=ra-group-learn] button").first.click()
    pg.get_by_test_id("ra-apply").click(); pg.get_by_test_id("prefill-note").wait_for()
    pg.get_by_test_id("continue").click()   # step 4: goal derived from chosen intent, interests need pick
    check("goal from chosen intent prefilled (no AI guess)", pg.locator("[aria-pressed=true]").count() >= 1)
    ctx.close()
    b.close()

json.dump(results, open(RES, "w"), indent=1)
ok = sum(r["ok"] for r in results); print(f"\n{ok}/{len(results)} checks passed"); sys.exit(0 if ok == len(results) else 1)
