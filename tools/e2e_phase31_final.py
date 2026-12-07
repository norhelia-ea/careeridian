"""Phase 3.1 final-completion browser checks (Playwright): Spanish walkthrough of post-login screens for a synthetic student and professional,
untranslated-English scan, request rank attribution after a skip, responsive overflow at 390/768/1280/1440.
No AI calls, no personal data. Usage:
  python3 tools/e2e_phase31_final.py http://localhost:5191 http://127.0.0.1:8791 screenshots/phase3-1 docs/phase3-1/e2e_final_results.json"""
import json, re, sys, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

WEB, API, OUT, RES = sys.argv[1], sys.argv[2], Path(sys.argv[3]), Path(sys.argv[4]); OUT.mkdir(parents=True, exist_ok=True)
results, leaks = [], {}

def call(path, uid=None):
    req = urllib.request.Request(API + path, headers={**({"X-User-Id": uid} if uid else {})})
    with urllib.request.urlopen(req) as r: return json.loads(r.read() or b"{}")

def check(name, cond, detail=""):
    results.append({"name": name, "ok": bool(cond), "detail": str(detail)[:400]}); print(("PASS " if cond else "FAIL ") + name + (f"  [{detail}]" if detail and not cond else ""))

# Common English words that must not appear in Spanish UI text (names, brand, technical terms excluded on purpose).
EN = re.compile(r"\b(good|morning|afternoon|evening|discover|the|and|your|you|with|for|from|this|that|are|not|have|will|can|please|about|meet|connect|request|requests|schedule|saved|profile|availability|conversation|conversations|professional|students?|price|free|paid|reply|nothing|yet|here|when|once|new|no|more|people|person|chat|chats|notes|follow|learn|help|topics?|goals?|language|filters?|clear|cancel|close|done|save|send|sent|accept|decline|pass|next|back)\b", re.I)
ALLOW = re.compile(r"\b(Careeridian|Live AI|AI|IA|Baseline|LinkedIn|Zoom|CV|PLAFT|ESG|SQL|BI|MBA|MSBA|GWU)\b", re.I)

def page(b, w, uid, lang):
    ctx = b.new_context(viewport={"width": w, "height": 900})
    ctx.add_init_script(f"localStorage.setItem('careeridian-lang','{lang}');localStorage.setItem('lang','{lang}');localStorage.setItem('circl-session-v3','{uid}');")
    pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e))); return ctx, pg, errs

def overflow(pg): return pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")

ids = call("/api/identities")
stu = next(i for i in ids if i["role"] == "student" and i["synthetic"]); pro = next(i for i in ids if i["role"] == "professional" and i["synthetic"])
S = {"student": (stu["id"], ["discover", "matches", "chats", "saved", "profile"]), "professional": (pro["id"], ["discover", "requests", "matches", "chats", "availability", "profile"])}

with sync_playwright() as p:
    b = p.chromium.launch()
    # ---- 1. Spanish walkthrough + untranslated scan
    for role, (uid, pages) in S.items():
        ctx, pg, errs = page(b, 1280, uid, "es")
        for k in pages:
            pg.goto(WEB + f"/#/{k}"); pg.wait_for_timeout(900)
            if k == "discover":
                try: pg.get_by_role("button", name=re.compile("Para ti|For you")).first.click(timeout=1500)
                except Exception: pass
            txt = pg.evaluate("document.body.innerText")
            html_lang = pg.evaluate("document.documentElement.lang")
            leaks[f"{role}/{k}"] = sorted({l.strip()[:110] for l in txt.splitlines() if len(EN.findall(ALLOW.sub(" ", l))) >= 1 and len(l.strip()) > 2})
            pg.screenshot(path=str(OUT / f"es-{role}-{k}.png"), full_page=True)
            check(f"ES {role}/{k}: page renders without overflow", overflow(pg) <= 1)
        check(f"ES {role}: no JS errors", not errs, errs[:2]); ctx.close()
    # ---- 2. Rank attribution after a skip (rules mode, student)
    ctx, pg, errs = page(b, 1280, stu["id"], "en")
    pg.goto(WEB + "/#/discover"); pg.wait_for_selector("text=Let’s connect", timeout=20000)
    before = {r["id"] for r in call("/api/bootstrap?user_id=" + stu["id"])["requests"]}
    pg.get_by_role("button", name=re.compile(r"^Pass on ")).first.click(); pg.wait_for_timeout(900)
    pg.get_by_role("button", name=re.compile("Let.s connect")).first.click(); pg.wait_for_timeout(1500)
    new = [r for r in call("/api/bootstrap?user_id=" + stu["id"])["requests"] if r["id"] not in before]
    check("RANK request after one skip is created", len(new) == 1, len(new))
    if new: check("RANK request from 2nd candidate records position 2 (not 1)", new[0].get("rankPosition") == 2, new[0].get("rankPosition")); check("RANK method recorded", new[0].get("rankMethod") in ("baseline", "enhanced", "enhanced_rules", "cached_ai", "live_ai"), new[0].get("rankMethod"))
    ctx.close()
    # ---- 3. responsive overflow
    for role, (uid, pages) in S.items():
        for lang in ("en", "es"):
            for w in (390, 768, 1280, 1440):
                ctx, pg, errs = page(b, w, uid, lang); bad = []
                for k in pages:
                    pg.goto(WEB + f"/#/{k}"); pg.wait_for_timeout(500)
                    if overflow(pg) > 1: bad.append(k)
                check(f"RESP {role} {lang} {w}px no horizontal overflow", not bad, bad); ctx.close()
    b.close()

RES.write_text(json.dumps({"results": results, "spanishUntranslatedCandidates": leaks}, indent=1, ensure_ascii=False))
print(f"\n{sum(r['ok'] for r in results)}/{len(results)} passed")
for k, v in leaks.items():
    print("== ES lines with English words:", k)
    for l in v: print("   ", l)
sys.exit(0 if all(r["ok"] for r in results) else 1)
