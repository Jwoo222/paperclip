import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";

/** Execute the exact current production token/session/usageJson serialization
 * fragments without loading the enormous service or connecting to its DB.
 * Metadata helpers are stubbed; token normalization/selection/payload are NOT.
 * These are isolated persistence-payload tests, not writes to the operational DB.
 *
 * Since the 2026-11-26 upstream merge the fragments live in
 * `server/src/services/heartbeat/run-state.ts` (normalization, per-session
 * resolution) and `heartbeat/run-completion.ts` (the persisted usageJson), and
 * usageJson is always an object. The harness returns only its token part:
 * `null` when no usage was measured, as the fork's CMPA-432 tests expect.
 */
export async function productionUsagePayload(adapterResult: any) {
  const read = (file: string) => readFile(new URL(`../../../../server/src/services/heartbeat/${file}`, import.meta.url), "utf8");
  const [runState, runCompletion] = await Promise.all([read("run-state.ts"), read("run-completion.ts")]);
  function section(source: string, start: string, end: string) {
    const from = source.indexOf(start);
    const to = source.indexOf(end, from + start.length);
    if (from < 0 || to < 0) throw new Error("Production usage contract moved; update this explicit harness");
    return source.slice(from, to);
  }
  const normalize = section(runState, "function normalizeUsageTotals(", "function readRawUsageTotals(");
  const perRun = section(runState, "async function resolveNormalizedUsageForSession(", "async function evaluateSessionCompaction(");
  const payload = section(runCompletion, "const usageJson: Record<string, unknown> = {", "const persistedResultJson =");
  const js = stripTypeScriptTypes(`
    function factory() {
    ${normalize}
    ${perRun}
    async function serialize(adapterResult) {
      const rawUsage = normalizeUsageTotals(adapterResult.usage);
      const sessionUsageResolution = await resolveNormalizedUsageForSession({
        agentId: 'test', runId: 'run-1', sessionId: 'previous-session', rawUsage, usageBasis: adapterResult.usageBasis ?? null,
      });
      const normalizedUsage = sessionUsageResolution.normalizedUsage;
      const cacheAdjustedCostUsd = null;
      const nextSessionState = { displayId: adapterResult.sessionParams?.sessionId || null, legacySessionId: null };
      const runtimeForAdapter = { sessionId: 'previous-session', sessionDisplayId: null };
      const taskSessionForRun = {};
      const sessionCompaction = { rotate: false, reason: null };
      const configFreshnessResultMetadata = null;
      ${payload}
      return usageJson;
    }
    return serialize;
    }
  `, { mode: "strip" });
  const cannotUseSessionHistory = () => { throw new Error("Per-run or absent usage must not consult previous totals"); };
  const build = new Function("asNumber", "getLatestRunForSession", "readRawUsageTotals", "normalizeAdapterRunUsage",
    "readNonEmptyString", "resolveLedgerBiller", "resolveLedgerCostStatus", "normalizeLedgerBillingType", js + "\nreturn factory();")(
    (n: unknown, fallback: number) => typeof n === "number" ? n : fallback,
    cannotUseSessionHistory, cannotUseSessionHistory, cannotUseSessionHistory,
    (s: unknown) => typeof s === "string" && s.length ? s : null,
    () => "unknown", () => "unknown", () => "unknown",
  );
  const usageJson = JSON.parse(JSON.stringify(await build(adapterResult)));
  if (typeof usageJson?.inputTokens !== "number") return null;
  const tokenKeys = ["inputTokens", "cachedInputTokens", "outputTokens", "rawInputTokens", "rawInputIncludesCached",
    "rawCachedInputTokens", "rawOutputTokens", "usageSource"];
  return Object.fromEntries(tokenKeys.filter(key => key in usageJson).map(key => [key, usageJson[key]]));
}
