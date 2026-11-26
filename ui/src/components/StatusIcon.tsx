import { t } from "@/i18n";
import { useState } from "react";
import type { IssueBlockerAttention } from "@paperclipai/shared";
import { cn } from "../lib/utils";
import { StatusGlyph, type StatusGlyphSize } from "./StatusGlyph";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { resolveTaskStatusPresentation, taskStatusLabel, type TaskStatusPresentation, type TaskStatusPresentationInput } from "../lib/task-status-presentation";

const allStatuses = ["backlog", "todo", "in_progress", "in_review", "done", "cancelled", "blocked"];

// FL-004: the shared presentation lib (task-status-presentation) stays upstream
// English; the visible/accessible copy is localized here at display time.
const TASK_STATUS_LABEL_KEYS: Record<string, string> = {
  backlog: "backlog",
  todo: "todo",
  in_progress: "inProgress",
  in_review: "inReview",
  done: "done",
  cancelled: "cancelled",
  blocked: "blocked",
  idle: "idle",
  monitoring: "monitoring",
};

/** Localized short status label; unknown statuses fall back to upstream's title case. */
export function localizedTaskStatusLabel(status: string): string {
  const key = TASK_STATUS_LABEL_KEYS[status];
  return key ? t(`upgrade1126C05.taskStatus.${key}`) : taskStatusLabel(status);
}

interface StatusIconProps extends TaskStatusPresentationInput {
  onChange?: (status: string) => void;
  className?: string;
  /** Optional layout wrapper around the glyph. Does not change glyph dimensions. */
  glyphContainerClassName?: string;
  showLabel?: boolean;
  /** Glyph size (PAP-243a). Default `md` (16px); lists/detail/mentions use `lg` (20px). */
  size?: StatusGlyphSize;
}

function blockedAttentionLabel(blockerAttention: IssueBlockerAttention | null | undefined) {
  const blocked = (key: string, options?: Record<string, unknown>) =>
    t(`searchStatus.blocked.${key}`, options);
  if (!blockerAttention || blockerAttention.state === "none") return blocked("label");

  if (blockerAttention.reason === "active_child") {
    const count = blockerAttention.coveredBlockerCount;
    if (count === 1 && blockerAttention.sampleBlockerIdentifier) {
      return blocked("activeChild.withIdentifier", { identifier: blockerAttention.sampleBlockerIdentifier });
    }
    return blocked(count === 1 ? "activeChild.one" : "activeChild.many", { count });
  }

  if (blockerAttention.reason === "active_dependency") {
    const count = blockerAttention.coveredBlockerCount;
    if (count === 1 && blockerAttention.sampleBlockerIdentifier) {
      return blocked("activeDependency.withIdentifier", { identifier: blockerAttention.sampleBlockerIdentifier });
    }
    return blocked(count === 1 ? "activeDependency.one" : "activeDependency.many", { count });
  }

  if (blockerAttention.reason === "stalled_review") {
    const count = blockerAttention.stalledBlockerCount;
    const leaf = blockerAttention.sampleStalledBlockerIdentifier ?? blockerAttention.sampleBlockerIdentifier;
    if (count === 1 && leaf) return blocked("stalledReview.withIdentifier", { identifier: leaf });
    return blocked(count === 1 ? "stalledReview.one" : "stalledReview.many", { count });
  }

  if (blockerAttention.reason === "attention_required") {
    const count = blockerAttention.attentionBlockerCount || blockerAttention.unresolvedBlockerCount;
    const coveredCount = blockerAttention.coveredBlockerCount;
    return coveredCount > 0
      ? blocked(
          count === 1
            ? "attentionRequired.withCoveredOne"
            : "attentionRequired.withCoveredMany",
          { count, coveredCount },
        )
      : blocked(count === 1 ? "attentionRequired.one" : "attentionRequired.many", { count });
  }

  return blocked("label");
}

/**
 * {@link resolveTaskStatusPresentation} with localized label copy. The glyph
 * and the state projection stay upstream's; only the visible text changes.
 */
export function resolveLocalizedTaskStatusPresentation(input: TaskStatusPresentationInput): TaskStatusPresentation {
  const presentation = resolveTaskStatusPresentation(input);
  const { status, displayStatus, externalConversationState, blockerAttention } = input;
  // Same projection as resolveTaskStatusPresentation.
  const projectedStatus = status === "in_progress" ? (displayStatus ?? status) : status;
  const visibleStatus = projectedStatus === "in_review" && externalConversationState === "waiting"
    ? "idle"
    : projectedStatus;
  const label = localizedTaskStatusLabel(visibleStatus);
  return {
    ...presentation,
    label,
    ariaLabel: projectedStatus === "blocked" ? blockedAttentionLabel(blockerAttention) : label,
  };
}

/** Shared accessible/tooltip copy, including waiting and covered-blocker states. */
export function getStatusIconLabel(status: string, externalConversationState?: "active" | "waiting" | null, blockerAttention?: IssueBlockerAttention | null, presentationStatus?: string | null): string {
  return resolveLocalizedTaskStatusPresentation({ status, displayStatus: presentationStatus, externalConversationState, blockerAttention }).ariaLabel;
}

/**
 * Task/issue status indicator — renders the unified, color-blind-safe
 * {@link StatusGlyph} (one distinct shape per status). With `onChange` it also
 * acts as a status picker (popover). This one component drives every standalone
 * status surface: list, kanban, detail header, properties row + picker flyout,
 * sub-task / blocked-by pills, blocked inbox, quicklook, sibling nav, filters,
 * search, columns, dashboard.
 *
 * A "covered" blocked task (waiting on active work) maps to the `in_queue`
 * glyph — the blocked shape recoloured blue — while the full blocked reason
 * still rides on the accessible label.
 */
export function StatusIcon({ status, displayStatus: presentationStatus, externalConversationState, blockerAttention, onChange, className, glyphContainerClassName, showLabel, size = "md" }: StatusIconProps) {
  const [open, setOpen] = useState(false);
  const presentation = { status, displayStatus: presentationStatus, externalConversationState, blockerAttention };
  const { glyphStatus, label, ariaLabel } = resolveLocalizedTaskStatusPresentation(presentation);

  const glyphIcon = (
    <StatusGlyph
      status={glyphStatus}
      size={size}
      className={cn(onChange && !showLabel && "cursor-pointer", className)}
      title={ariaLabel}
    />
  );
  const glyph = glyphContainerClassName ? (
    <span className={glyphContainerClassName} data-status-glyph-container="true">
      {glyphIcon}
    </span>
  ) : glyphIcon;

  if (!onChange) {
    return showLabel ? (
      <span className="inline-flex items-center gap-1.5">
        {glyph}
        <span className="text-sm">{label}</span>
      </span>
    ) : (
      glyph
    );
  }

  const trigger = showLabel ? (
    <button
      type="button"
      aria-label={t("searchStatus.changeStatus", { status: ariaLabel })}
      className="inline-flex min-h-5 items-center gap-1.5 cursor-pointer hover:bg-accent/50 rounded px-1 -mx-1 py-0.5 transition-colors"
    >
      {glyph}
      <span className="text-sm">{label}</span>
    </button>
  ) : (
    <button
      type="button"
      data-slot="icon-button"
      aria-label={t("searchStatus.changeStatus", { status: ariaLabel })}
      className="inline-flex cursor-pointer items-center justify-center rounded-sm focus-visible:outline-none focus-visible:ring-(length:--rad-3) focus-visible:ring-ring"
    >
      {glyph}
    </button>
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent className="w-40 p-1" align="start">
        {allStatuses.map((s) => (
          <Button
            key={s}
            variant="ghost"
            size="sm"
            className={cn("w-full justify-start gap-2 text-xs", s === status && "bg-accent")}
            onClick={() => {
              onChange(s);
              setOpen(false);
            }}
          >
            {/* The current row is the task's state: draw it exactly like the trigger. */}
            <StatusIcon
              {...(s === status ? presentation : { status: s })}
              size="lg"
              className={s === "in_progress" && s !== status ? "motion-safe:animate-none" : undefined}
            />
            {localizedTaskStatusLabel(s)}
          </Button>
        ))}
      </PopoverContent>
    </Popover>
  );
}
