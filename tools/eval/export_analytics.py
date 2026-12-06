"""Privacy-conscious analytics export for the pitch deck. Reads a Careeridian DB (read-only) and writes aggregate counts only: no names, no free text, no resume content.
Genuine (registered by a person) and synthetic/demo/test activity are reported separately; nothing is estimated or invented.
Usage: python3 -m tools.eval.export_analytics <path-to.db> <out.json>"""
import json, sqlite3, sys
db, out = sys.argv[1], sys.argv[2]
con = sqlite3.connect(f"file:{db}?mode=ro", uri=True); con.row_factory = sqlite3.Row
synth = {r["id"] for r in con.execute("SELECT id FROM users WHERE is_synthetic = 1")}
def split(rows, key):
    agg = {}
    for r in rows:
        is_syn = (r["user_id"] in synth) or bool("simulated" in r.keys() and r["simulated"])
        k = (r[key], "synthetic" if is_syn else "genuine")
        agg[k] = agg.get(k, 0) + 1
    return [{"type": k[0], "population": k[1], "count": n} for k, n in sorted(agg.items())]
ev = con.execute("SELECT type, user_id, simulated FROM evaluation_events").fetchall()
res = {"events_by_type": split(ev, "type")}
if con.execute("SELECT 1 FROM sqlite_master WHERE name='ai_usage'").fetchone():
    res["ai_usage"] = [dict(r) for r in con.execute("SELECT feature, status, cache_status, synthetic, COUNT(*) AS calls, ROUND(SUM(cost_usd),6) AS cost_usd, SUM(input_tokens) AS in_tokens, SUM(output_tokens) AS out_tokens, ROUND(AVG(latency_ms)) AS avg_latency_ms FROM ai_usage GROUP BY feature, status, cache_status, synthetic")]
if "rank_method" in {r[1] for r in con.execute("PRAGMA table_info(connection_requests)")}:
    res["requests_by_rank_method"] = [dict(r) for r in con.execute("SELECT COALESCE(rank_method,'not_recorded') AS rank_method, status, COUNT(*) AS requests FROM connection_requests WHERE demo_seed = 0 AND simulated_response = 0 GROUP BY 1, 2 ORDER BY 1, 2")]
res["note"] = "Counts only. Onboarding events carry no free text; AI ledger rows carry metadata only."
json.dump(res, open(out, "w"), indent=1); print(json.dumps(res, indent=1)[:600])
