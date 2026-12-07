// Phase 3C: optional, explicit "Re-rank with live AI". The deterministic queue (filters, eligibility, capacity, price) is computed first; the AI only
// re-orders a bounded shortlist of people already in that queue and explains why. It never connects, requests, schedules or changes anything.
import { Loader2, Sparkles } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AIStatus, RankItem, RankMethod, RankResult } from "../api";
import { api } from "../api";
import { useI18n } from "../lib/i18n";

const SHORTLIST = 10;
type Ok = Extract<RankResult, { available: true }>;
const sig = (x: unknown) => { const s = JSON.stringify(x); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return String(h); };

export function useLiveRank<T>(items: T[], getId: (t: T) => string, uid: string, me: unknown, filterSig: string, baseLabel: string, baseMethod: "baseline" | "enhanced", onEvent?: (type: string, payload: Record<string, unknown>) => void) {
  const { t, lang } = useI18n();
  const [status, setStatus] = useState<AIStatus | null>(null);
  const [phase, setPhase] = useState<"idle" | "loading">("idle");
  const [res, setRes] = useState<{ key: string; r: RankResult } | null>(null);
  const busy = useRef(false);
  useEffect(() => { api.aiStatus().then(setStatus).catch(() => setStatus(null)); }, []);
  const key = `${uid}|${sig(me)}|${filterSig}|${lang}`;       // anything that changes the meaning of the result invalidates it on the client
  const live = res && res.key === key && res.r.available ? (res.r as Ok) : null;
  const failed = res && res.key === key && !res.r.available ? res.r : null;
  const feature = status?.features.matching;

  const run = useCallback(async (refresh = false) => {
    if (busy.current) return;          // no duplicate/parallel submissions
    busy.current = true; setPhase("loading");
    try {
      const ids = items.slice(0, SHORTLIST).map(getId);
      onEvent?.("matching_live_requested", { method: "live_ai" });
      const r = await api.matchingRank(uid, { candidateIds: ids, lang, filters: filterSig, refresh });
      setRes({ key, r });
    } catch (e) {
      setRes({ key, r: { available: false, kind: "network", message: (e as Error).message, label: "rule_based_fallback" } });
    } finally { busy.current = false; setPhase("idle"); }
  }, [items, getId, uid, lang, filterSig, key, onEvent]);

  const view = useMemo(() => {
    if (!live) return items;
    const rank = new Map(live.order.map((o) => [o.id, o.rank]));
    const inList = items.filter((i) => rank.has(getId(i))).sort((a, b) => rank.get(getId(a))! - rank.get(getId(b))!);
    return [...inList, ...items.filter((i) => !rank.has(getId(i)))];     // remaining people keep their rule-based order
  }, [items, live, getId]);

  const itemFor = (id: string): RankItem | undefined => live?.order.find((o) => o.id === id);
  const bar = (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-tile border border-line bg-white p-3" data-testid="live-rank-bar">
      <span className="rounded-full bg-cloud px-3 py-1 text-xs font-bold text-muted" data-testid="rank-source">{live ? (live.label === "cached_ai" ? t("label.cached") : t("label.live")) : failed ? t("label.fallback") : baseLabel}</span>
      {feature?.available ? (
        <>
          <button type="button" className="btn-ghost !px-4 !py-2" disabled={phase === "loading" || items.length === 0} onClick={() => void run(!!live)} data-testid="live-rank-btn">
            {phase === "loading" ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Sparkles size={14} aria-hidden />}{live ? t("lr.refresh") : t("lr.btn")}
          </button>
          <span className="text-xs text-muted">{phase === "loading" ? t("lr.working") : live ? t("lr.refreshNote") : t("lr.note", { n: SHORTLIST })}</span>
        </>
      ) : (
        <span className="text-xs text-muted" data-testid="live-rank-off">{feature?.reason === "budget" ? t("lr.offBudget") : t("lr.offNoKey")}</span>
      )}
      {failed && <p role="alert" className="w-full rounded-tile bg-peach/60 p-2 text-xs font-semibold" data-testid="rank-fallback">{failed.message} {t("lr.fallbackNote")}</p>}
    </div>
  );
  // What actually ordered the list on screen right now (recorded with a connection request for attribution).
  const method: RankMethod = live ? (live.label === "cached_ai" ? "cached_ai" : "live_ai") : failed ? "rule_based_fallback" : baseMethod;
  // Rank attribution: the position each person had in the ordering that was on screen when that ordering was produced. Skipping people does not renumber
  // the others; a new ordering (other method, new AI result, other filters or profile) starts a new numbering. After a page reload the people already
  // skipped are no longer in the list, so numbering restarts from what is left (earlier history is never reconstructed).
  const tag = `${method}|${key}|${live ? live.order.map((o) => o.id).join(",") : ""}`;
  const pos = useRef<{ tag: string; map: Map<string, number> }>({ tag: "", map: new Map() });
  if (pos.current.tag !== tag) pos.current = { tag, map: new Map(view.map((x, i) => [getId(x), i + 1] as [string, number])) };
  const positionOf = (id: string): number => pos.current.map.get(id) ?? pos.current.map.size + 1;
  return { view, bar, itemFor, live, method, positionOf };
}

export function LiveInsight({ item, total, cached }: { item: RankItem; total: number; cached: boolean }) {
  const { t } = useI18n();
  return (
    <section className="rounded-card border border-lavender/40 bg-white p-5" aria-label="Live AI insight" data-testid="live-insight">
      <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-lavender-dark"><Sparkles size={16} aria-hidden />{cached ? t("lr.titleCached") : t("lr.title")}</p>
      <p className="mt-2 text-[15px] leading-relaxed" data-testid="live-explanation">{item.explanation}</p>
      {item.evidence.length > 0 && <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">{item.evidence.map((e) => <li key={e}>{e}</li>)}</ul>}
      {item.mutualValue && <p className="mt-3 text-sm"><b>{t("lr.mutual")}</b> {item.mutualValue}</p>}
      {item.limitations && <p className="mt-2 text-xs text-muted"><b>{t("lr.limits")}</b> {item.limitations}</p>}
      <details className="mt-3 text-[11px] text-muted" data-testid="live-details">
        <summary className="cursor-pointer font-semibold">{t("lr.details")}</summary>
        <p className="mt-1" data-testid="live-rank-line">{t("lr.rank", { n: item.rank, total, score: item.score })}</p>
        <p className="mt-1">{t("lr.scoreNote")}</p>
      </details>
    </section>
  );
}
