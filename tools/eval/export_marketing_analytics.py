"""Marketing analytics export (counts and aggregates only; no names, no free text, no resume content).
Usage: python3 -m tools.eval.export_marketing_analytics <db> <out.json> <source_label>
The database is opened READ-ONLY. Pass a COPY of a database you want to protect.
Population labels (never mixed):
  synthetic_seed      = users flagged is_synthetic (the 60 fictional profiles) and their seeded requests
  demo_simulated      = rows produced by the demo-only simulator (simulated flags)
  registered_local    = profiles registered through the UI on that database. <source_label> says who: e.g. 'assistant_test_session' or 'owner_local_profiles'.
                        They are NOT customers and NOT evidence of demand.
Automated test runs use throw-away temporary databases and are summarised in the evaluation outputs, not here."""
import json, sqlite3, statistics, sys

db, out, src = sys.argv[1], sys.argv[2], (sys.argv[3] if len(sys.argv) > 3 else "registered_local")
con = sqlite3.connect(f"file:{db}?mode=ro", uri=True); con.row_factory = sqlite3.Row
has = lambda t: bool(con.execute("SELECT 1 FROM sqlite_master WHERE name=?", (t,)).fetchone())
cols = lambda t: {r[1] for r in con.execute(f"PRAGMA table_info({t})")}
users = {r["id"]: ("synthetic_seed" if r["is_synthetic"] else src) for r in con.execute("SELECT id, is_synthetic FROM users")}
roles = {r["id"]: r["role"] for r in con.execute("SELECT id, role FROM users")}
pop = lambda uid, sim=0: "demo_simulated" if sim else users.get(uid, "unknown_user")
res = {"source_database_label": src}

def tally(rows, keyf):
    agg = {}
    for r in rows:
        k = keyf(r); agg[k] = agg.get(k, 0) + 1
    return agg
def rows_of(d, names):
    return [dict(zip(names, k if isinstance(k, tuple) else (k,)), count=n) for k, n in sorted(d.items(), key=lambda kv: str(kv[0]))]

ev = [dict(r) for r in con.execute("SELECT * FROM evaluation_events")]
for e in ev:
    try: e["p"] = json.loads(e["payload"] or "{}")
    except Exception: e["p"] = {}
res["events_by_type"] = rows_of(tally(ev, lambda e: (e["type"], pop(e["user_id"], e["simulated"]), e.get("role") or roles.get(e["user_id"], ""))), ["event_type", "population", "role"])

# onboarding: registrations by method, with duration
reg = [e for e in ev if e["type"] == "registration_completed"]
bym = {}
for e in reg:
    k = (e["p"].get("method", "not_recorded"), pop(e["user_id"], e["simulated"]), e.get("role") or "")
    bym.setdefault(k, []).append(e["p"].get("durationMs"))
res["onboarding_by_method"] = [{"method": k[0], "population": k[1], "role": k[2], "registrations": len(v),
                                "median_duration_s": (round(statistics.median([x for x in v if isinstance(x, int)]) / 1000, 1) if any(isinstance(x, int) for x in v) else None),
                                "n_with_duration": sum(isinstance(x, int) for x in v)} for k, v in sorted(bym.items(), key=lambda kv: str(kv[0]))]
# AI suggestion selection / rejection (event payload sums)
sel = {}
for e in ev:
    if e["type"] in ("resume_suggestions_accepted", "resume_suggestions_rejected", "resume_suggestions_reviewed"):
        k = (e["type"], pop(e["user_id"], e["simulated"]))
        a = sel.setdefault(k, {"events": 0, "accepted": 0, "rejected": 0, "edited": 0})
        a["events"] += 1
        for f in ("accepted", "rejected", "edited"): a[f] += int(e["p"].get(f, 0) or 0)
res["ai_suggestion_selection"] = [{"event_type": k[0], "population": k[1], **v} for k, v in sorted(sel.items())]
res["resume_extraction_outcomes"] = rows_of(tally([e for e in ev if e["type"] in ("resume_extraction_succeeded", "resume_extraction_failed")],
                                        lambda e: (e["type"], e["p"].get("source", e["p"].get("reason", "")), pop(e["user_id"], e["simulated"]))), ["event_type", "source_or_reason", "population"])

# discovery / matching method and requests
rq = [dict(r) for r in con.execute("SELECT * FROM connection_requests")]
rk = "rank_method" in cols("connection_requests")
res["requests_by_method_and_status"] = rows_of(tally(rq, lambda r: ((r.get("rank_method") or "not_recorded") if rk else "not_recorded", r["mode"], r["status"], r["initiated_by"],
                                                      "demo_simulated" if r.get("simulated_response") else ("synthetic_seed" if r["demo_seed"] else pop(r["student_id"])))),
                                              ["rank_method", "rules_mode", "status", "initiated_by", "population"])
tot = {}
for r in rq:
    p = "demo_simulated" if r.get("simulated_response") else ("synthetic_seed" if r["demo_seed"] else pop(r["student_id"]))
    t = tot.setdefault(p, {"requests": 0, "accepted": 0, "passed": 0, "pending": 0}); t["requests"] += 1; t[r["status"]] += 1
res["request_acceptance"] = [{"population": p, **v, "acceptance_rate_of_answered": (round(v["accepted"] / (v["accepted"] + v["passed"]), 3) if (v["accepted"] + v["passed"]) else None)} for p, v in sorted(tot.items())]

# bookings
bk = [dict(r) for r in con.execute("SELECT * FROM bookings")]
res["bookings"] = rows_of(tally(bk, lambda b: (b["status"], "paid_price_shown" if (b.get("price") or 0) > 0 else ("free" if b.get("price") == 0 else "price_not_recorded"), pop(b["student_id"]))), ["status", "price_option", "population"])
res["completed_sessions"] = sum(1 for b in bk if b["status"] == "completed")
res["payment_note"] = "Prices are shown for transparency. No payment is processed in this prototype; 'paid' means a paid option was selected, not revenue."

# AI usage, latency, cost, fallbacks
if has("ai_usage"):
    u = [dict(r) for r in con.execute("SELECT * FROM ai_usage")]
    agg = {}
    for r in u:
        k = (r["feature"], r["status"], "synthetic_or_test_caller" if r["synthetic"] else "interactive")
        a = agg.setdefault(k, {"calls": 0, "in": 0, "out": 0, "lat": [], "cost": 0.0}); a["calls"] += 1; a["in"] += r["input_tokens"]; a["out"] += r["output_tokens"]; a["cost"] += r["cost_usd"]
        if r["status"] == "ok": a["lat"].append(r["latency_ms"])
    res["ai_usage"] = [{"feature": k[0], "status": k[1], "caller": k[2], "calls": a["calls"], "input_tokens": a["in"], "output_tokens": a["out"],
                        "median_latency_ms": (int(statistics.median(a["lat"])) if a["lat"] else None), "cost_usd": round(a["cost"], 6)} for k, a in sorted(agg.items())]
    res["ai_cost_total_usd"] = round(sum(r["cost_usd"] for r in u), 6)
    res["fallback_events"] = [r for r in res["ai_usage"] if r["status"] not in ("ok", "cache_hit")]
else:
    res["ai_usage"] = []; res["fallback_events"] = []; res["ai_cost_total_usd"] = 0
res["row_counts"] = {"users": len(users), "events": len(ev), "requests": len(rq), "bookings": len(bk)}
res["not_measurable_here"] = ["real customer demand", "conversion from visit to registration (no visitor tracking)", "completed real sessions", "willingness to pay (no payments)", "retention", "referral or job outcomes"]
json.dump(res, open(out, "w"), indent=1)
print(json.dumps(res["row_counts"]), "total AI cost USD", res["ai_cost_total_usd"])
