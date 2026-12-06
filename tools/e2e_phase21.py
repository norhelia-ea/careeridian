"""Phase 2.1 browser checks (Playwright). Runs ONLY against a temporary database on throw-away ports; uses synthetic identities
and two freshly registered test people. Usage: python3 tools/e2e_phase21.py <web-url> <api-url> <screenshot-dir>"""
import json, re, sys, urllib.request
from datetime import date, timedelta
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

WEB, API, OUT = sys.argv[1], sys.argv[2], Path(sys.argv[3]); OUT.mkdir(parents=True, exist_ok=True)
import os
SHOTS_ONLY = os.environ.get("SHOTS_ONLY") == "1"  # screenshots with synthetic identities only (run on a fresh temporary database)
results = []

def call(method, path, body=None, uid=None):
    req = urllib.request.Request(API + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Content-Type": "application/json", **({"X-User-Id": uid} if uid else {})})
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read() or b"{}")

def check(name, cond, detail=""):
    results.append((name, bool(cond), detail)); print(("PASS " if cond else "FAIL ") + name + (f"  [{detail}]" if detail and not cond else ""))

STU = dict(firstName="Testa", university="Test University", fieldOfStudy="MS Business Analytics", background="Finance regulation experience", backgroundField="Finance",
           interests=["Data Analytics", "Finance"], goals=["Understand the U.S. job market", "Explore career transitions"], wantsToLearn="How to move into U.S. analytics roles",
           languages=["Spanish", "English"], preferredLanguage="Spanish", preferSameLanguage=False, availabilityDays=[2, 4], timeWindows=["evening"], meetingFormat="video")
PRO = dict(firstName="Paula", lastName="Probe", title="Analytics Manager", industry="Financial Technology", field="Data Analytics", years=9, background="Moved from finance into analytics",
           bio="Happy to help.", expertise=["Experimentation"], canHelp=["Business intelligence", "Career transitions"], interestedIn="Students from finance",
           interests=["Finance", "Data Analytics"], transitionFrom=["Finance"], languages=["English", "Spanish"], preferredLanguage="Spanish",
           preferSameLanguage=False, availabilityDays=[1, 3], times=["10:00", "15:00"], monthlyCapacity=4, price=15)

def new_page(browser, uid, w=1280, h=900, demo=False):
    ctx = browser.new_context(viewport={"width": w, "height": h})
    ctx.add_init_script(f"localStorage.setItem('circl-session-v3','{uid}');localStorage.setItem('circl-mode-v3','enhanced');" + ("localStorage.setItem('careeridian-demo-mode','1');" if demo else ""))
    pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: m.type == "error" and errs.append(m.text))
    return ctx, pg, errs


if not SHOTS_ONLY:
    s = call("POST", "/api/register/student", STU); p = call("POST", "/api/register/professional", PRO)
    call("POST", "/api/requests", {"toUserId": p["id"], "mode": "enhanced"}, s["id"])


with sync_playwright() as pw:
    b = pw.chromium.launch()
    if not SHOTS_ONLY:
        # ---- professional sees the incoming request, unread count, accepts
        ctx, pg, errs = new_page(b, p["id"])
        pg.goto(WEB + "/#/requests"); pg.wait_for_selector("text=Testa")
        check("title is Careeridian", "Careeridian" in pg.title(), pg.title())
        check("logo image present (official asset)", pg.locator('img[src="/brand/careeridian-icon.png"]').count() >= 1)
        check("nav says My Connections", pg.get_by_role("button", name=re.compile("My Connections")).count() >= 1)
        check("unread badge on bell", pg.get_by_role("button", name=re.compile(r"Notifications, 1 unread")).count() == 1)
        pg.screenshot(path=str(OUT / "requests_pro_1280.png"))
        pg.get_by_role("button", name="Accept").click()
        pg.wait_for_selector("text=You’re connected!")
        check("celebration says You're connected", True)
        check("CTA before booking = Schedule a coffee chat", pg.get_by_role("button", name="Schedule a coffee chat").count() == 1)
        pg.get_by_role("button", name="Schedule a coffee chat").click()
        pg.wait_for_selector("text=Schedule your coffee chat")
        check("scheduler shows the OTHER person (student), not the professional", pg.get_by_text("with Testa").count() == 1 and pg.get_by_text("with Paula Probe").count() == 0)
        check("scheduler shows ET zone label", pg.get_by_text("Eastern Time (ET)").count() >= 1)
        check("scheduler price chip = $15", pg.locator(".chip", has_text="$15").count() == 1)
        pg.screenshot(path=str(OUT / "scheduler_pro_1280.png"))
        pg.locator("button[aria-pressed='false']", has_text=re.compile(r"10:00 AM")).first.click()
        pg.get_by_role("button", name="Confirm booking").click()
        pg.wait_for_selector("text=You’re booked!")
        check("booking confirmation names the student", pg.get_by_text(re.compile("coffee chat with Testa")).count() == 1)
        pg.get_by_role("button", name="Done").click()
        check("no console/page errors (professional)", not errs, str(errs[:2])); ctx.close()

        # ---- student: sees notifications, celebration once, CTA follows booking, price consistent
        ctx, pg, errs = new_page(b, s["id"])
        pg.goto(WEB + "/#/discover"); pg.wait_for_selector("text=You’re connected!")
        check("student sees accept celebration", True)
        check("CTA follows persisted booking = View coffee chat", pg.get_by_role("button", name="View coffee chat").count() == 1 and pg.get_by_role("button", name="Schedule a coffee chat").count() == 0)
        pg.screenshot(path=str(OUT / "celebration_student_1280.png"))
        pg.get_by_role("button", name="View coffee chat").click()
        pg.wait_for_url(re.compile("chats")); pg.wait_for_selector("text=Paula Probe")
        check("chat card shows the agreed price and ET", pg.get_by_text(re.compile(r"\(Eastern Time \(ET\)\) · \$15")).count() == 1)
        pg.reload(); pg.wait_for_selector("text=Paula Probe")
        check("celebration does not repeat after reload", pg.get_by_text("You’re connected!").count() == 0)
        # raise the price later: existing booking must keep $15 in the reschedule modal
        call("PUT", "/api/profile", {"price": 40}, p["id"])
        pg.get_by_role("button", name="Reschedule").click(); pg.wait_for_selector("text=Reschedule your coffee chat")
        check("reschedule modal keeps the agreed price", pg.locator(".chip", has_text="$15").count() == 1 and pg.locator(".chip", has_text="$40").count() == 0)
        check("reschedule modal shows the professional (counterpart)", pg.get_by_text("with Paula Probe").count() == 1)
        pg.keyboard.press("Escape")
        # unread + mark as read persists across reload
        pg.get_by_role("button", name=re.compile("Notifications")).click()
        check("bell lists the acceptance", pg.get_by_text(re.compile("accepted your request")).count() >= 1)
        pg.screenshot(path=str(OUT / "notifications_student_1280.png"))
        pg.get_by_role("button", name="Mark all as read").click(); pg.reload(); pg.wait_for_selector("text=Paula Probe")
        check("read state persists", pg.get_by_role("button", name=re.compile(r"Notifications, \d+ unread")).count() == 0)
        check("no console/page errors (student)", not errs, str(errs[:2])); ctx.close()

        # ---- demo-only simulation with synthetic identities
        ctx, pg, errs = new_page(b, s["id"], demo=True)
        call("POST", "/api/requests", {"toUserId": "p-sarah", "mode": "enhanced"}, s["id"])
        pg.goto(WEB + "/#/matches"); pg.wait_for_selector("text=Waiting to hear back")
        check("simulate buttons visible only for synthetic recipients in demo mode", pg.get_by_role("button", name="Simulate accept").count() == 1)
        pg.get_by_role("button", name="Simulate accept").click(); pg.wait_for_selector("text=You’re connected!")
        ev = call("GET", f"/api/bootstrap?user_id={s['id']}")["events"]
        check("simulated acceptance is flagged in evaluation data", any(e["type"] == "connection_accepted" and e.get("simulated") for e in ev))
        check("no booking fabricated by simulation", len([x for x in call("GET", f"/api/bootstrap?user_id={s['id']}")["bookings"]]) == 1)
        ctx.close()
        ctx, pg, errs = new_page(b, s["id"], demo=False)
        pg.goto(WEB + "/#/discover"); pg.wait_for_timeout(800)
        check("demo ids not shown outside demo mode", pg.get_by_text(re.compile(r"\bid: ")).count() == 0)
        ctx.close()


    if SHOTS_ONLY:
        # one synthetic connection + booking so Connections / Chats / Scheduler / Notifications have content (synthetic people only)
        call("POST", "/api/requests", {"toUserId": "p-sarah", "mode": "enhanced"}, "s-mei")
        rq = [r for r in call("GET", "/api/bootstrap?user_id=p-sarah")["requests"] if r["studentId"] == "s-mei"][-1]
        m = call("POST", f"/api/requests/{rq['id']}/respond", {"accept": True}, "p-sarah")["match"]
        for who in ("s-mei", "p-sarah"):
            call("POST", f"/api/matches/{m['id']}/celebrated", None, who)
        d = date.today() + timedelta(days=1)
        slots = [x for x in call("GET", "/api/bootstrap?user_id=p-sarah")["pros"] if x["id"] == "p-sarah"][0]
        while d.isoweekday() % 7 not in slots["availabilityDays"]: d += timedelta(days=1)
        call("POST", "/api/bookings", {"matchId": m["id"], "date": d.isoformat(), "time": slots["times"][0]}, "s-mei")
        for uid, name in (("s-mei", "student"), ("p-sarah", "pro")):
            for w in (1280, 390):
                ctx, pg, errs = new_page(b, uid, w=w); pg.goto(WEB + "/#/chats"); pg.wait_for_timeout(700)
                pg.screenshot(path=str(OUT / f"chats_{name}_{w}.png")); ctx.close()
            ctx, pg, errs = new_page(b, uid); pg.goto(WEB + "/#/matches"); pg.wait_for_timeout(700)
            pg.screenshot(path=str(OUT / f"connections_{name}_1280.png"))
            pg.get_by_role("button", name="Reschedule").first.click(); pg.wait_for_timeout(500)
            pg.screenshot(path=str(OUT / f"scheduler_{name}_1280.png")); ctx.close()
        ctx, pg, errs = new_page(b, "s-mei"); pg.goto(WEB + "/#/discover"); pg.wait_for_timeout(500)
        pg.get_by_role("button", name=re.compile("Notifications")).click(); pg.wait_for_timeout(300)
        pg.screenshot(path=str(OUT / "notifications_student_1280.png")); ctx.close()
        ctx = b.new_context(viewport={"width": 1280, "height": 800}); pg = ctx.new_page(); pg.goto(WEB + "/"); pg.wait_for_timeout(800)
        pg.screenshot(path=str(OUT / "landing_1280.png")); ctx.close()
        ctx = b.new_context(viewport={"width": 390, "height": 800}); pg = ctx.new_page(); pg.goto(WEB + "/"); pg.wait_for_timeout(800)
        pg.screenshot(path=str(OUT / "landing_390.png")); ctx.close()
    # ---- layouts at four widths (synthetic identities only)
    pages = [("discover_student", "s-mateo", "discover"), ("connections_student", "s-mateo", "matches"), ("profile_student", "s-mateo", "profile"),
             ("discover_pro", "p-sarah", "discover"), ("requests_pro", "p-sarah", "requests"), ("availability_pro", "p-sarah", "availability"), ("profile_pro", "p-sarah", "profile")]
    for w in (390, 768, 1280, 1440):
        for name, uid, route in pages:
            ctx, pg, errs = new_page(b, uid, w=w, h=900)
            pg.goto(f"{WEB}/#/{route}"); pg.wait_for_timeout(700)
            over = pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
            check(f"no horizontal overflow {name} @{w}", over <= 1, f"overflow {over}px")
            pg.screenshot(path=str(OUT / f"{name}_{w}.png"), full_page=False)
            ctx.close()
    b.close()

failed = [r for r in results if not r[1]]
print(f"\n{len(results) - len(failed)}/{len(results)} browser checks passed")
Path(OUT / "e2e-results.json").write_text(json.dumps([{"check": n, "passed": ok, "detail": d} for n, ok, d in results], indent=2))
sys.exit(1 if failed else 0)
