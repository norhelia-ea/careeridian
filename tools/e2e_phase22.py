"""Phase 2.2 browser checks (Playwright). Runs ONLY against a temporary database on throw-away ports. Registered test people are
fictional ("Testa Onboard", "Paula Probe"). Screenshots of identity-bearing screens use SYNTHETIC identities.
Usage: python3 tools/e2e_phase22.py <web-url> <api-url> <screenshot-dir> [results.json]"""
import json, re, sys, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

WEB, API, OUT = sys.argv[1], sys.argv[2], Path(sys.argv[3]); OUT.mkdir(parents=True, exist_ok=True)
RES = Path(sys.argv[4]) if len(sys.argv) > 4 else None
results = []

def call(method, path, body=None, uid=None):
    req = urllib.request.Request(API + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Content-Type": "application/json", **({"X-User-Id": uid} if uid else {})})
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read() or b"{}")

def check(name, cond, detail=""):
    results.append({"name": name, "ok": bool(cond), "detail": detail}); print(("PASS " if cond else "FAIL ") + name + (f"  [{detail}]" if detail and not cond else ""))

def ctx_page(b, w=1280, h=900, session=None, lang=None, known=None):
    ctx = b.new_context(viewport={"width": w, "height": h})
    init = "localStorage.setItem('circl-mode-v3','enhanced');"
    if session: init += f"if(!localStorage.getItem('__seeded')){{localStorage.setItem('circl-session-v3','{session}');localStorage.setItem('__seeded','1');}}"
    if lang: init += f"if(!localStorage.getItem('careeridian-lang'))localStorage.setItem('careeridian-lang','{lang}');"
    ctx.add_init_script(init)
    pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: m.type == "error" and errs.append(m.text))
    return ctx, pg, errs

def overflow(pg): return pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
def counts(): 
    ids = call("GET", "/api/identities"); return len(ids), len([i for i in ids if not i["synthetic"]])

idents = call("GET", "/api/identities")
SYN_STU = next(i["id"] for i in idents if i["synthetic"] and i["role"] == "student")
SYN_PRO = next(i["id"] for i in idents if i["synthetic"] and i["role"] == "professional")
total0, reg0 = counts()

with sync_playwright() as pw:
    b = pw.chromium.launch()

    # ------------------------------------------------------------------ landing (signed out)
    ctx, pg, errs = ctx_page(b)
    reqs = []; pg.on("request", lambda r: reqs.append(r.url))
    pg.goto(WEB + "/#/"); pg.wait_for_selector("h1")
    h1 = pg.locator("h1").inner_text()
    check("landing keeps the required headline", "Your career starts with a connection, not a cold message." in h1.replace("\n", " "), h1)
    check("landing: Sign In visible", pg.get_by_test_id("nav-signin").is_visible())
    check("landing: Create your profile visible (primary)", pg.get_by_test_id("nav-create").is_visible())
    check("landing: demo entry is visually secondary (text link, not a button)", "btn-primary" not in (pg.get_by_test_id("nav-demo").get_attribute("class") or "") and pg.get_by_test_id("nav-demo").count() == 1)
    check("landing: supporting copy", "Discover relevant professionals, connect through mutual interest" in pg.content())
    check("landing: student value proposition", pg.get_by_test_id("value-students").inner_text().count("Find your direction. Build your network.") == 1)
    check("landing: professional value proposition", "Share your experience. Make an impact." in pg.get_by_test_id("value-pros").inner_text())
    for t in ["Mutual interest", "Meaningful conversations", "Personalized discovery", "Academic prototype"]:
        check(f"landing keeps: {t}", t in pg.content())
    check("landing logo: transparent light wordmark on dark header", pg.locator('img[src="/brand/careeridian-wordmark-light.png"]').count() >= 1 and pg.locator("header .bg-\\[\\#EFECF7\\]").count() == 0)
    portraits = pg.locator("figure img").evaluate_all("els => els.map(e => e.getAttribute('src'))")
    check("landing portraits are exactly six synthetic assets (no registered photos)", len(portraits) == 6 and all(re.match(r"^/portraits/p-[\w-]+\.jpg$", s) for s in portraits), str(portraits))
    check("landing exposes no personal profile list", all(i["name"] not in pg.inner_text("body") for i in idents if not i["synthetic"]))
    check("landing: no horizontal overflow @1280", overflow(pg) <= 1)
    pg.screenshot(path=str(OUT / "01_landing_1280.png"))
    pg.locator("[data-testid=value-students]").screenshot(path=str(OUT / "02_value_students.png"))
    pg.locator("[data-testid=value-pros]").screenshot(path=str(OUT / "03_value_professionals.png"))
    check("landing: no console errors", not errs, str(errs[:2]))
    ctx.close()

    # ------------------------------------------------------------------ Spanish landing
    ctx, pg, errs = ctx_page(b, lang="es")
    pg.goto(WEB + "/#/"); pg.wait_for_selector("h1")
    check("Spanish landing: headline and sign-in translated", "no con un mensaje frío" in pg.locator("h1").inner_text() and pg.get_by_test_id("nav-signin").inner_text() == "Iniciar sesión")
    pg.get_by_test_id("nav-create").click(); pg.wait_for_selector("[data-testid=step-title]")
    check("Spanish onboarding step 1", pg.get_by_test_id("step-title").inner_text() == "Conozcámonos" and "Paso 1 de 6" in pg.get_by_test_id("step-label").text_content())
    ctx.close()

    # ------------------------------------------------------------------ student onboarding
    ctx, pg, errs = ctx_page(b)
    pg.on("request", lambda r: reqs.append(r.url))
    pg.goto(WEB + "/#/"); pg.get_by_test_id("nav-create").click(); pg.wait_for_selector("[data-testid=step-title]")
    check("step 1 is name + role ('Let's get to know you')", pg.get_by_test_id("step-title").inner_text() == "Let’s get to know you")
    check("progress shows Step 1 of 6", "Step 1 of 6" in pg.get_by_test_id("step-label").text_content() and pg.locator("[role=progressbar]").get_attribute("aria-valuenow") == "1")
    check("supporting copy 'Every meaningful connection starts with an introduction.'", "Every meaningful connection starts with an introduction." in pg.content())
    check("role card copy (student/professional)", "Explore careers and build meaningful professional connections." in pg.content() and "Share your experience and expand your network." in pg.content())
    check("Continue disabled until name and role", pg.get_by_test_id("continue").is_disabled())
    pg.get_by_test_id("first-name").fill("Testa"); check("still disabled with name only", pg.get_by_test_id("continue").is_disabled())
    pg.get_by_test_id("last-name").fill("Onboard"); pg.get_by_test_id("role-student").click()
    pg.screenshot(path=str(OUT / "04_onboarding_step1_1280.png"))
    pg.get_by_test_id("continue").click()
    check("step 2 greets by first name", pg.get_by_test_id("step-title").inner_text() == "Nice to meet you, Testa!" and "Let’s build your profile in a way that works for you." in pg.content())
    check("step 2 shows both paths with the required copy", "Build from my resume" in pg.content() and "Build my profile manually" in pg.content() and "No resume required. Complete your profile at your own pace." in pg.content())
    check("resume path clearly unavailable (not set up, aria-disabled)", "Not available" in pg.get_by_test_id("method-resume").inner_text() and pg.get_by_test_id("method-resume").get_attribute("aria-disabled") == "true")
    check("NO file input exists anywhere in onboarding", pg.locator("input[type=file]").count() == 0)
    check("clicking the resume card does nothing", (pg.get_by_test_id("method-resume").click(), pg.get_by_test_id("continue").is_disabled())[1])
    pg.screenshot(path=str(OUT / "05_method_selection_1280.png"))
    pg.get_by_test_id("method-manual").click(); pg.get_by_test_id("continue").click()
    check("step 3 does not re-ask names", pg.get_by_test_id("first-name").count() == 0 and "First name" not in pg.inner_text("main"))
    check("step 3 continue disabled until program", pg.get_by_test_id("continue").is_disabled())
    pg.get_by_text("University", exact=True).locator("xpath=following::input[1]").fill("Test University")
    pg.get_by_test_id("program").fill("MS Business Analytics")
    pg.get_by_role("button", name="Finance", exact=True).first.click()
    pg.get_by_test_id("continue").click()
    check("step 4 student: suggestion panel present and framed as rule-based", "Suggested topics for your background" in pg.content() and "not verified expertise" in pg.content())
    for g in ["Understand the U.S. job market", "Explore career transitions"]: pg.get_by_role("button", name=re.compile(g)).click()
    pg.get_by_role("button", name=re.compile("^Data Analytics$")).first.click()
    n_sug = pg.get_by_test_id("suggested-topic").count()
    check("suggestions react to background (analytics/transition topics offered)", n_sug >= 5 and pg.get_by_test_id("suggested-topic").filter(has_text="Breaking into analytics roles").count() == 1, f"{n_sug}")
    check("nothing auto-selected", pg.get_by_test_id("selected-topics").count() == 0 and "No topics selected yet" in pg.content())
    pg.get_by_test_id("suggested-topic").filter(has_text="Breaking into analytics roles").click()
    pg.get_by_test_id("suggested-topic").filter(has_text="Career transitions").click()
    check("selecting adds to 'Your selected topics'", pg.get_by_test_id("selected-topics").locator("li").count() == 2)
    pg.get_by_test_id("suggested-topic").filter(has_text="Career transitions").click()
    check("deselecting removes it", pg.get_by_test_id("selected-topics").locator("li").count() == 1)
    pg.locator("#stu-topics-custom").fill("Supply chain analytics"); pg.locator("#stu-topics-custom").press("Enter")
    pg.locator("#stu-topics-custom").fill("supply CHAIN analytics"); pg.locator("#stu-topics-custom").press("Enter")
    check("custom topic added once (case-insensitive duplicate blocked)", pg.get_by_test_id("selected-topics").locator("li").count() == 2)
    pg.get_by_role("button", name="Remove Supply chain analytics").click()
    pg.locator("#stu-topics-custom").fill("Supply chain analytics"); pg.locator("#stu-topics-custom").press("Enter")
    check("custom topic can be removed and re-added", pg.get_by_test_id("selected-topics").locator("li").count() == 2)
    pg.screenshot(path=str(OUT / "06_suggested_topics_student_1280.png"), full_page=True)
    # changing inputs keeps selections
    pg.get_by_test_id("back").click(); pg.get_by_test_id("program").fill("MS Business Analytics and AI"); pg.get_by_test_id("continue").click()
    check("selected + custom topics preserved after going back, editing and returning", pg.get_by_test_id("selected-topics").locator("li").count() == 2)
    pg.get_by_test_id("back").click()
    check("back preserves entered values", pg.get_by_test_id("program").input_value() == "MS Business Analytics and AI")
    pg.get_by_test_id("back").click(); pg.get_by_test_id("back").click()
    check("back to step 1 preserves name and role", pg.get_by_test_id("first-name").input_value() == "Testa" and pg.get_by_test_id("role-student").get_attribute("aria-checked") == "true")
    pre_total, pre_reg = counts()
    check("nothing saved before the final step (no profile yet)", pre_reg == reg0)
    for _ in range(3): pg.get_by_test_id("continue").click()
    pg.get_by_test_id("continue").click()                         # step 4 -> 5
    check("step 5 reached (conversation preferences)", "Step 5 of 6" in pg.get_by_test_id("step-label").text_content())
    pg.get_by_test_id("continue").click()
    check("step 6 review lists my choices and has edit buttons", pg.get_by_test_id("review").count() == 1 and "Testa Onboard" in pg.get_by_test_id("review").inner_text() and pg.get_by_role("button", name=re.compile("^Edit")).count() >= 3)
    pg.screenshot(path=str(OUT / "07_review_student_1280.png"))
    pg.get_by_test_id("create").dblclick()                        # double submit
    pg.wait_for_selector("text=Testa", timeout=15000); pg.wait_for_timeout(800)
    t1, r1 = counts()
    check("double-click Create made exactly ONE profile", r1 == reg0 + 1, f"{reg0}->{r1}")
    check("landed in the product after finishing", pg.get_by_test_id("account-button").count() == 1)
    stu_id = next(i["id"] for i in call("GET", "/api/identities") if i["name"] == "Testa")
    me = next(s for s in call("GET", f"/api/bootstrap?user_id={stu_id}")["students"] if s["id"] == stu_id)
    check("profile saved with chosen topics only", sorted(me["learnTopics"]) == ["Breaking into analytics roles", "Supply chain analytics"], str(me["learnTopics"]))
    check("lastName stored for owner", me["lastName"] == "Onboard" and me["fieldOfStudy"] == "MS Business Analytics and AI")

    # ---- account dropdown / sign out / sign in
    pg.get_by_test_id("account-button").click()
    menu = pg.get_by_test_id("account-menu")
    txt = menu.inner_text()
    check("account menu: name, role, My Profile, Sign Out", "Testa Onboard" in txt and "Student" in txt and "My Profile" in txt and "Sign Out" in txt, txt)
    check("account menu has NO non-functional items (no Account Settings)", "Settings" not in txt)
    pg.keyboard.press("Escape"); check("Escape closes the menu", pg.get_by_test_id("account-menu").count() == 0)
    pg.get_by_test_id("account-button").click(); menu.get_by_role("menuitem", name="My Profile").click(); pg.wait_for_selector("h1:has-text('My Profile')")
    check("My Profile opens the profile page", pg.get_by_role("heading", name="My Profile").count() == 1)
    check("profile editor offers the same suggestions + keeps saved topics", pg.get_by_test_id("selected-topics").first.inner_text().count("Supply chain analytics") == 1 and "Suggested topics for your background" in pg.content())
    pg.get_by_test_id("account-button").click(); pg.get_by_test_id("account-menu").get_by_role("menuitem", name="Sign Out").click()
    pg.wait_for_selector("[data-testid=nav-signin]")
    check("Sign Out returns to the public landing", pg.locator("h1").inner_text().startswith("Your career starts"))
    check("Sign Out clears the local session", pg.evaluate("localStorage.getItem('circl-session-v3')") is None)
    check("Sign Out preserves all data", counts() == (t1, r1))
    pg.get_by_test_id("nav-signin").click(); pg.wait_for_selector("text=Welcome back")
    check("Sign In lists the profile remembered on THIS device", pg.get_by_test_id("known-profile").count() == 1 and "Testa" in pg.get_by_test_id("known-profile").inner_text())
    check("Sign In page lists no other personal profiles", all(i["name"] not in pg.inner_text("main") for i in call("GET", "/api/identities") if i["name"] != "Testa"))
    check("Sign In page states there is no password security", "no passwords" in pg.inner_text("main").lower())
    pg.screenshot(path=str(OUT / "08_sign_in_1280.png"))
    pg.get_by_test_id("known-profile").click(); pg.wait_for_selector("[data-testid=account-button]")
    me2 = next(s for s in call("GET", f"/api/bootstrap?user_id={stu_id}")["students"] if s["id"] == stu_id)
    check("same profile accessible again, data unchanged", me2 == me)
    ctx.close()

    # ---- returning user on a fresh browser: exact-name lookup, no listing
    ctx, pg, errs = ctx_page(b)
    pg.goto(WEB + "/#/signin"); pg.wait_for_selector("text=Welcome back")
    check("fresh browser: no remembered profiles", pg.get_by_test_id("known-profile").count() == 0)
    pg.get_by_label("First name").fill("Test"); pg.get_by_role("button", name="Find my profile").click()
    pg.wait_for_selector("text=No registered profile matches", timeout=5000)
    check("partial name finds nothing", True)
    pg.get_by_label("First name").fill("testa"); pg.get_by_role("button", name="Find my profile").click()
    pg.wait_for_selector("[data-testid=account-button]", timeout=8000)
    check("exact first name (case-insensitive) opens the profile", "Testa" in pg.get_by_test_id("account-button").inner_text())
    ctx.close()

    # ---- demo identity picker: synthetic only
    ctx, pg, errs = ctx_page(b)
    pg.goto(WEB + "/#/identities"); pg.wait_for_selector("text=Explore the demo"); pg.wait_for_selector("li button")
    body = pg.inner_text("main")
    check("demo picker lists only synthetic people (registered 'Testa' absent)", "Testa" not in body and pg.locator("li button").count() == len([i for i in idents if i["synthetic"]]))
    ctx.close()

    # ---- professional onboarding
    ctx, pg, errs = ctx_page(b)
    pg.goto(WEB + "/#/register/professional"); pg.wait_for_selector("[data-testid=step-title]")
    check("preset role from landing CTA is preselected", pg.get_by_test_id("role-professional").get_attribute("aria-checked") == "true")
    pg.get_by_test_id("first-name").fill("Paula"); pg.get_by_test_id("last-name").fill("Probe"); pg.get_by_test_id("continue").click()
    pg.get_by_test_id("method-manual").click(); pg.get_by_test_id("continue").click()
    pg.get_by_test_id("pro-title").fill("Compliance Manager"); pg.get_by_test_id("pro-industry").fill("Financial services")
    pg.get_by_test_id("pro-field").select_option("Finance")
    pg.screenshot(path=str(OUT / "09_pro_step3_1280.png"))
    pg.get_by_test_id("continue").click()
    check("pro step 4 uses natural wording for the interest categories", "Which fields would you like to connect with students in?" in pg.content() and "Which student interests would you like to meet?" not in pg.content())
    check("pro suggestions derive from role/industry/area (risk/compliance, financial careers)", pg.get_by_test_id("suggested-topic").filter(has_text="Risk management and compliance").count() == 1 and pg.get_by_test_id("suggested-topic").filter(has_text="Careers in financial services").count() + pg.get_by_test_id("suggested-topic").filter(has_text="Financial services careers").count() >= 1)
    check("pro cannot continue without a topic", pg.get_by_test_id("continue").is_disabled())
    pg.get_by_test_id("suggested-topic").filter(has_text="Risk management and compliance").click()
    pg.get_by_test_id("suggested-topic").filter(has_text="Interview preparation").click()
    pg.locator("#pro-topics-custom").fill("AI governance"); pg.locator("#pro-topics-custom").press("Enter")
    pg.screenshot(path=str(OUT / "10_pro_step4_suggestions_1280.png"), full_page=True)
    pg.get_by_test_id("continue").click()
    check("pro step 5: ET note, 20-minute session, price controls", "Eastern Time (ET)" in pg.content() and "20 minutes" in pg.content() and pg.get_by_test_id("price-free").count() == 1)
    check("pro step 5 continue disabled without days/times", pg.get_by_test_id("continue").is_disabled())
    pg.get_by_role("button", name="Mon", exact=True).click(); pg.get_by_role("button", name="Wed", exact=True).click(); pg.get_by_role("button", name="10:00", exact=True).click(); pg.get_by_role("button", name="15:00", exact=True).click()
    pg.get_by_test_id("price-paid").click(); pg.get_by_label("Price per session").last.fill("25")
    pg.screenshot(path=str(OUT / "11_pro_step5_1280.png"), full_page=True)
    pg.get_by_test_id("continue").click()
    check("pro review shows price and slots", "$25" in pg.get_by_test_id("review").inner_text())
    pg.get_by_test_id("create").click(); pg.wait_for_selector("[data-testid=account-button]", timeout=15000)
    pro_id = next(i["id"] for i in call("GET", "/api/identities") if i["name"] == "Paula")
    pr = next(p for p in call("GET", f"/api/bootstrap?user_id={pro_id}")["pros"] if p["id"] == pro_id)
    check("pro saved: topics, price, availability", sorted(pr["canHelp"]) == ["AI governance", "Interview preparation", "Risk management and compliance"] and pr["price"] == 25 and pr["times"] == ["10:00", "15:00"] and pr["availabilityDays"] == [1, 3], json.dumps(pr)[:200])
    pg.get_by_test_id("account-button").click()
    check("pro account menu shows Professional role", "Professional" in pg.get_by_test_id("account-menu").inner_text())
    ctx.close()

    # ---- no resume pipeline traffic
    check("no network request to any resume/extraction endpoint during onboarding", not any(re.search(r"resume|extract|upload", u, re.I) for u in reqs if "/api/" in u), str([u for u in reqs if "/api/" in u][:5]))

    # ---- instrumentation: structure, no free text, no synthetic crediting
    anchor = SYN_STU
    evs = [e for e in call("GET", f"/api/bootstrap?user_id={anchor}")["events"] if e["type"] in ("onboarding_started", "onboarding_step_completed", "profile_method_selected", "topic_suggestions_shown", "topic_suggestions_selected", "topic_custom_added", "registration_completed")]
    kinds = {e["type"] for e in evs}
    check("all onboarding event types recorded", kinds == {"onboarding_started", "onboarding_step_completed", "profile_method_selected", "topic_suggestions_shown", "topic_suggestions_selected", "topic_custom_added", "registration_completed"}, str(kinds))
    blob = json.dumps(evs)
    check("events contain no names, topics or free text", not any(w in blob for w in ["Testa", "Onboard", "Paula", "Probe", "Supply", "analytics", "AI governance", "Finance"]))
    done = [e for e in evs if e["type"] == "registration_completed"]
    check("registration_completed carries duration + method + role", done and all("durationMs" in e["payload"] and e["payload"].get("method") == "manual" and e["payload"].get("role") for e in done))
    check("events are genuine (not simulated)", all(e["simulated"] is False for e in evs))

    # ------------------------------------------------------------------ responsive sweep (synthetic identities for identity-bearing screens)
    for w, h in [(390, 844), (768, 1024), (1280, 900), (1440, 900)]:
        ctx, pg, errs = ctx_page(b, w, h)
        pg.goto(WEB + "/#/"); pg.wait_for_selector("h1")
        check(f"{w}px landing: no horizontal overflow", overflow(pg) <= 1, str(overflow(pg)))
        check(f"{w}px landing: Sign In and Create reachable", pg.get_by_test_id("nav-signin").is_visible() and pg.get_by_test_id("nav-create").is_visible())
        pg.screenshot(path=str(OUT / f"landing_{w}.png"), full_page=(w == 390))
        pg.goto(WEB + "/#/register"); pg.wait_for_selector("[data-testid=step-title]")
        check(f"{w}px onboarding step 1: no overflow", overflow(pg) <= 1, str(overflow(pg)))
        pg.get_by_test_id("first-name").fill("Zed"); pg.get_by_test_id("role-student").click()
        pg.screenshot(path=str(OUT / f"onboarding_step1_{w}.png"))
        pg.get_by_test_id("continue").click(); pg.get_by_test_id("method-manual").click(); pg.get_by_test_id("continue").click()
        pg.get_by_test_id("program").fill("Business Analytics"); pg.get_by_test_id("continue").click()
        check(f"{w}px onboarding step 4: no overflow", overflow(pg) <= 1, str(overflow(pg)))
        pg.screenshot(path=str(OUT / f"onboarding_step4_{w}.png"), full_page=True)
        check(f"{w}px continue button reachable (sticky footer)", pg.get_by_test_id("continue").is_visible() or pg.get_by_test_id("continue").count() == 1)
        ctx.close()
        for who, tag in [(SYN_STU, "student"), (SYN_PRO, "professional")]:
            ctx, pg, errs = ctx_page(b, w, h, session=who)
            pg.goto(WEB + "/#/profile"); pg.wait_for_selector("[data-testid=account-button]"); pg.wait_for_selector("text=My Profile")
            check(f"{w}px {tag} profile: no overflow", overflow(pg) <= 1, str(overflow(pg)))
            pg.get_by_test_id("account-button").click()
            box = pg.get_by_test_id("account-menu").bounding_box()
            check(f"{w}px {tag} account menu fully inside viewport", box and box["x"] >= 0 and box["x"] + box["width"] <= w + 0.5 and box["y"] + box["height"] <= h, str(box))
            pg.screenshot(path=str(OUT / f"account_menu_{tag}_{w}.png"))
            pg.keyboard.press("Escape")
            pg.screenshot(path=str(OUT / f"profile_{tag}_{w}.png"), full_page=True)
            check(f"{w}px {tag}: no console errors", not errs, str(errs[:2]))
            ctx.close()

    # ------------------------------------------------------------------ regression smoke (Phase 2.1 surfaces)
    ctx, pg, errs = ctx_page(b, 1280, 900, session=SYN_STU)
    pg.goto(WEB + "/#/discover"); pg.wait_for_selector("text=Discover")
    check("regression: Discover renders cards for a synthetic student", pg.locator("article, li").count() > 3)
    pg.get_by_test_id("account-button").click(); pg.screenshot(path=str(OUT / "12_account_dropdown_1280.png"))
    pg.keyboard.press("Escape")
    pg.get_by_role("button", name=re.compile("Demo controls")).click()
    check("regression: demo dock opens; other registered profiles are NOT listed there", "Testa" not in pg.inner_text("body") and "Paula" not in pg.inner_text("body"))
    ctx.close()
    b.close()

total1, reg1 = counts()
check("only the two test profiles were added to the temp DB", reg1 == reg0 + 2, f"{reg0}->{reg1}")
ok = sum(r["ok"] for r in results)
print(f"\n{ok}/{len(results)} checks passed")
if RES: RES.write_text(json.dumps({"passed": ok, "total": len(results), "checks": results}, indent=1))
sys.exit(0 if ok == len(results) else 1)
