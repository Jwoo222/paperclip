import { useRef, useState } from "react";
import { FoldVertical, Loader2 } from "lucide-react";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { timeAgo } from "@/lib/timeAgo";
import { formatContextTokens } from "@/lib/context-tokens";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export { formatContextTokens };

/**
 * Latest context-window snapshot for the agent's live session. Built from
 * provider usage events (Codex `thread/tokenUsage/updated`, ACP `usage_update`).
 */
export interface ContextUsage {
  /** Tokens currently occupying the context window. */
  usedTokens: number;
  /** Model context window size in tokens. */
  contextWindow: number;
  /** Token count at which the harness compacts on its own, when known. */
  autoCompactTokens?: number | null;
  /** Session totals, when the provider reports them. */
  totals?: {
    inputTokens?: number | null;
    cachedInputTokens?: number | null;
    outputTokens?: number | null;
    reasoningOutputTokens?: number | null;
  } | null;
  /** Most recent model request, when the provider reports it. */
  lastTurn?: { inputTokens?: number | null; outputTokens?: number | null } | null;
  costUsd?: number | null;
  /** Number of compactions so far in this session. */
  compactions?: number;
  /** When the provider reported this reading (ISO timestamp). */
  observedAt?: string | null;
}

export type ContextUsageLevel = "normal" | "near" | "full";

/** Amber once the context is within reach of auto-compaction, red when nearly full. */
export function contextUsageLevel(usage: ContextUsage): ContextUsageLevel {
  const fraction = usage.usedTokens / usage.contextWindow;
  if (fraction >= 0.95) return "full";
  const threshold = usage.autoCompactTokens && usage.autoCompactTokens > 0
    ? usage.autoCompactTokens / usage.contextWindow
    : 0.9;
  return fraction >= threshold - 0.1 ? "near" : "normal";
}

const LEVEL_TEXT: Record<ContextUsageLevel, string> = {
  normal: "text-foreground",
  near: "text-(--status-agent-paused)",
  full: "text-(--status-agent-error)",
};

const LEVEL_FILL: Record<ContextUsageLevel, string> = {
  normal: "bg-muted-foreground",
  near: "bg-(--status-agent-paused)",
  full: "bg-(--status-agent-error)",
};

function Bar({ percent, level, className }: { percent: number; level: ContextUsageLevel; className?: string }) {
  return (
    <div className={cn("h-1 overflow-hidden rounded-full bg-border", className)}>
      <div
        className={cn("h-full rounded-full transition-all duration-500", LEVEL_FILL[level])}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}

function Row({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn("font-mono tabular-nums", muted ? "text-muted-foreground" : "text-foreground")}>{value}</dd>
    </div>
  );
}

export type ContextCompactState =
  /** The agent's session can be compacted now. */
  | { status: "available"; onCompact: () => void }
  /** A compaction was requested and has not finished yet. */
  | { status: "pending" }
  /** Shown disabled with the reason, e.g. the agent is mid-run. */
  | { status: "unavailable"; reason: string };

function CompactAction({ compact, level }: { compact: ContextCompactState; level: ContextUsageLevel }) {
  return (
    <div className="mt-3 flex flex-col gap-1.5 border-t border-border pt-3">
      <Button
        type="button"
        size="sm"
        variant={level === "normal" ? "outline" : "default"}
        className="w-full"
        disabled={compact.status !== "available"}
        onClick={compact.status === "available" ? compact.onCompact : undefined}
        data-testid="context-usage-compact"
      >
        {compact.status === "pending"
          ? <Loader2 className="size-3.5 animate-spin" aria-hidden />
          : <FoldVertical className="size-3.5" aria-hidden />}
        {compact.status === "pending" ? t("upgrade1126A01.contextUsage.compacting") : t("upgrade1126A01.contextUsage.compactNow")}
      </Button>
      <p className="text-muted-foreground" role={compact.status === "unavailable" ? "note" : undefined}>
        {compact.status === "unavailable"
          ? compact.reason
          : compact.status === "pending"
            ? t("upgrade1126A01.contextUsage.pendingHint")
            : t("upgrade1126A01.contextUsage.availableHint")}
      </p>
    </div>
  );
}

/** The hover card body; exported for Storybook galleries. */
export function ContextUsageCard({ usage, compact }: { usage: ContextUsage; compact?: ContextCompactState | null }) {
  const percent = Math.min(100, Math.round((usage.usedTokens / usage.contextWindow) * 100));
  const level = contextUsageLevel(usage);
  const totals = usage.totals;
  return (
    <div className="flex flex-col">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-medium text-foreground">{t("upgrade1126A01.contextUsage.contextWindow")}</span>
        <span className={cn("font-medium tabular-nums", LEVEL_TEXT[level])}>{percent}%</span>
      </div>
      <p className="mt-0.5 text-muted-foreground tabular-nums">
        {t("upgrade1126A01.contextUsage.tokensOf", { used: formatContextTokens(usage.usedTokens), total: formatContextTokens(usage.contextWindow) })}
        {usage.observedAt ? <> · {t("upgrade1126A01.contextUsage.updated", { time: timeAgo(usage.observedAt) })}</> : null}
      </p>
      <Bar percent={percent} level={level} className="mt-2 w-full" />
      {level !== "normal" ? (
        <p className={cn("mt-2", LEVEL_TEXT[level])}>
          {usage.autoCompactTokens
            ? t("upgrade1126A01.contextUsage.autoCompactNear", { tokens: formatContextTokens(usage.autoCompactTokens) })
            : t("upgrade1126A01.contextUsage.closeToFull")}
        </p>
      ) : null}
      {totals || usage.lastTurn || usage.costUsd != null || usage.compactions ? (
        <dl className="mt-3 flex flex-col gap-1 border-t border-border pt-2">
          {totals?.inputTokens != null ? (
            <Row
              label={t("agentManagement.detail.input")}
              value={totals.cachedInputTokens
                ? t("upgrade1126A01.contextUsage.inputCached", { input: formatContextTokens(totals.inputTokens), cached: formatContextTokens(totals.cachedInputTokens) })
                : formatContextTokens(totals.inputTokens)}
            />
          ) : null}
          {totals?.outputTokens != null ? <Row label={t("agentManagement.detail.output")} value={formatContextTokens(totals.outputTokens)} /> : null}
          {totals?.reasoningOutputTokens ? (
            <Row label={t("newUi.kd8211e24e83d")} value={formatContextTokens(totals.reasoningOutputTokens)} muted />
          ) : null}
          {usage.lastTurn ? (
            <Row
              label={t("upgrade1126A01.contextUsage.lastRequest")}
              value={t("upgrade1126A01.contextUsage.inOut", { input: formatContextTokens(usage.lastTurn.inputTokens ?? 0), output: formatContextTokens(usage.lastTurn.outputTokens ?? 0) })}
              muted
            />
          ) : null}
          {usage.costUsd != null ? <Row label={t("agentManagement.detail.cost")} value={`$${usage.costUsd.toFixed(2)}`} /> : null}
          {usage.compactions ? <Row label={t("upgrade1126A01.contextUsage.compactions")} value={String(usage.compactions)} muted /> : null}
        </dl>
      ) : null}
      {compact ? <CompactAction compact={compact} level={level} /> : null}
    </div>
  );
}

/**
 * Context row value for the task Properties panel: a thin fill bar and
 * "64% of 272k". Hover or tap opens the token breakdown and, when the
 * agent's harness supports it, Compact now.
 */
export function ContextUsageMeter({
  usage,
  compact,
  defaultOpen = false,
}: {
  usage: ContextUsage;
  compact?: ContextCompactState | null;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const percent = Math.min(100, Math.round((usage.usedTokens / usage.contextWindow) * 100));
  const level = contextUsageLevel(usage);
  const windowLabel = formatContextTokens(usage.contextWindow);
  const show = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setOpen(true);
  };
  // A short grace period lets the pointer travel from the row into the card.
  const hide = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setOpen(false), 150);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={t("upgrade1126A01.contextUsage.ariaLabel", { percent, window: windowLabel })}
          data-testid="context-usage-meter"
          data-level={level}
          onMouseEnter={show}
          onMouseLeave={hide}
          className="-mx-1 flex min-w-0 items-center gap-2 rounded-md px-1 py-0.5 text-sm transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Bar percent={percent} level={level} className="w-12 shrink-0" />
          <span className={cn("truncate tabular-nums", level === "normal" ? "text-foreground" : LEVEL_TEXT[level])}>
            {percent}%
            <span className="text-muted-foreground">{" "}{t("upgrade1126A01.contextUsage.ofWindow", { window: windowLabel })}</span>
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="left"
        align="start"
        className="w-64 p-3 text-xs"
        onOpenAutoFocus={(event) => event.preventDefault()}
        onMouseEnter={show}
        onMouseLeave={hide}
      >
        <ContextUsageCard usage={usage} compact={compact} />
      </PopoverContent>
    </Popover>
  );
}
