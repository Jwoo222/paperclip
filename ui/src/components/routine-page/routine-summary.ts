import type { RoutineDetail, RoutineTrigger } from "@paperclipai/shared";
import { describeSchedule } from "@/components/ScheduleEditor";
import { t } from "@/i18n";

export type RoutineAutomationState = "active" | "paused" | "draft" | "archived";

/** A routine without a default agent cannot run automatically, whatever its saved status. */
export function routineAutomationState(routine: Pick<RoutineDetail, "status" | "assigneeAgentId">): RoutineAutomationState {
  if (routine.status === "archived") return "archived";
  if (!routine.assigneeAgentId) return "draft";
  return routine.status === "active" ? "active" : "paused";
}

export const ROUTINE_STATE_LABELS: Record<RoutineAutomationState, string> = {
  get active() { return t("upgrade1126A09.summary.state.active"); },
  get paused() { return t("upgrade1126A09.summary.state.paused"); },
  get draft() { return t("upgrade1126A09.summary.state.draft"); },
  get archived() { return t("upgrade1126A09.summary.state.archived"); },
};

/** What a paused or draft routine skips; null when it would not run on its own anyway. */
export function routinePausedNotice({
  state,
  hasWebhooks,
  hasSchedule,
}: {
  state: RoutineAutomationState;
  hasWebhooks: boolean;
  hasSchedule: boolean;
}): string | null {
  if (state !== "paused" && state !== "draft") return null;
  if (hasWebhooks && hasSchedule) return t("upgrade1126A09.summary.pausedNotice.webhooksAndSchedule");
  if (hasWebhooks) return t("upgrade1126A09.summary.pausedNotice.webhooks");
  if (hasSchedule) return t("upgrade1126A09.summary.pausedNotice.schedule");
  return null;
}

/** The line beside the status switch: when the routine runs next, or why it does not. */
export function routineStatusDetail({
  state,
  nextRun,
  hasEnabledWebhook,
  hasStandingCheck,
  now,
}: {
  state: RoutineAutomationState;
  nextRun: Date | null;
  hasEnabledWebhook: boolean;
  hasStandingCheck: boolean;
  now?: Date;
}): string | null {
  if (state === "draft") return null;
  if (state === "archived") return t("upgrade1126A09.summary.statusDetail.noLongerRuns");
  if (state === "paused") return t("upgrade1126A09.summary.statusDetail.runNowStillWorks");
  if (nextRun) return t("upgrade1126A09.summary.statusDetail.nextRun", { when: formatNextRun(nextRun, now) });
  if (hasEnabledWebhook) return t("upgrade1126A09.summary.statusDetail.runsOnWebhook");
  if (hasStandingCheck) return t("upgrade1126A09.summary.statusDetail.checkedOnWake");
  return t("upgrade1126A09.summary.statusDetail.onlyManual");
}

export function nextScheduledRun(triggers: readonly RoutineTrigger[]): Date | null {
  return triggers
    .filter((trigger) => trigger.kind === "schedule" && trigger.enabled && trigger.nextRunAt)
    .map((trigger) => new Date(trigger.nextRunAt as Date))
    .filter((date) => Number.isFinite(date.getTime()))
    .sort((left, right) => left.getTime() - right.getTime())[0] ?? null;
}

/** "today at 9:36 AM", "tomorrow at 2:00 PM", otherwise a short dated form. */
export function formatNextRun(date: Date, now: Date = new Date()): string {
  const time = date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const startOfDay = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const days = Math.round((startOfDay(date) - startOfDay(now)) / 86_400_000);
  if (days === 0) return t("upgrade1126A09.summary.nextRun.today", { time });
  if (days === 1) return t("upgrade1126A09.summary.nextRun.tomorrow", { time });
  const day = date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  return t("upgrade1126A09.summary.nextRun.onDay", { day, time });
}

export function describeScheduleTrigger(trigger: Pick<RoutineTrigger, "cronExpression">): string {
  return trigger.cronExpression ? describeSchedule(trigger.cronExpression) : t("upgrade1126A09.summary.schedule");
}

export function webhookTitle(trigger: Pick<RoutineTrigger, "signingMode" | "label">): string {
  const kind = trigger.signingMode === "github_hmac" ? t("upgrade1126A09.summary.githubWebhook") : t("upgrade1126A09.summary.webhook");
  return trigger.label ? `${kind} · ${trigger.label}` : kind;
}

export type WebhookHealth = "setup" | "testing" | "paused" | "rejected" | "receiving" | "waiting";

/** A webhook that went live before and was put back into test mode (it has a real delivery on record). */
export function webhookRetesting(trigger: Pick<RoutineTrigger, "setupPending" | "lastWebhookDelivery">): boolean {
  const delivery = trigger.lastWebhookDelivery;
  if (!trigger.setupPending || !delivery) return false;
  return delivery.test ? delivery.previous != null : true;
}

export function webhookHealth(trigger: RoutineTrigger): WebhookHealth {
  if (trigger.setupPending) return webhookRetesting(trigger) ? "testing" : "setup";
  if (!trigger.enabled) return "paused";
  if (trigger.lastWebhookDelivery?.status === "rejected") return "rejected";
  if (trigger.lastWebhookDelivery?.status === "received" && !trigger.lastWebhookDelivery.test) return "receiving";
  return "waiting";
}

export const WEBHOOK_HEALTH_LABELS: Record<WebhookHealth, string> = {
  get setup() { return t("upgrade1126A09.summary.webhookHealth.setup"); },
  get testing() { return t("upgrade1126A09.summary.webhookHealth.testing"); },
  get paused() { return t("upgrade1126A09.summary.webhookHealth.paused"); },
  get rejected() { return t("upgrade1126A09.summary.webhookHealth.rejected"); },
  get receiving() { return t("upgrade1126A09.summary.webhookHealth.receiving"); },
  get waiting() { return t("upgrade1126A09.summary.webhookHealth.waiting"); },
};

/** Which status the webhook dialog shows; each key has one entry in WEBHOOK_STATUS_COPY. */
export type WebhookStatusKey =
  | WebhookHealth
  | "setup_testing"
  | "test_received"
  | "test_rejected"
  | "ignored_while_paused";

export function webhookStatusKey(
  trigger: RoutineTrigger,
  { routineActive, testing }: { routineActive: boolean; testing: boolean },
): WebhookStatusKey {
  const health = webhookHealth(trigger);
  // Only test deliveries count: a webhook put back into test mode still carries its last real delivery.
  const testDelivery = trigger.setupPending && trigger.lastWebhookDelivery?.test ? trigger.lastWebhookDelivery : null;
  if (testDelivery?.status === "received") return "test_received";
  if (testDelivery?.status === "rejected") return "test_rejected";
  if (!routineActive && health !== "setup" && health !== "testing") return "ignored_while_paused";
  if (health === "setup" && testing) return "setup_testing";
  return health;
}

export const WEBHOOK_STATUS_COPY: Record<WebhookStatusKey, { title: string; detail: string }> = {
  setup: {
    get title() { return t("upgrade1126A09.summary.webhookStatus.setup.title"); },
    get detail() { return t("upgrade1126A09.summary.webhookStatus.setup.detail"); },
  },
  setup_testing: {
    get title() { return t("upgrade1126A09.summary.webhookStatus.setupTesting.title"); },
    get detail() { return t("upgrade1126A09.summary.webhookStatus.setupTesting.detail"); },
  },
  testing: {
    get title() { return t("upgrade1126A09.summary.webhookStatus.testing.title"); },
    get detail() { return t("upgrade1126A09.summary.webhookStatus.testing.detail"); },
  },
  waiting: {
    get title() { return t("upgrade1126A09.summary.webhookStatus.waiting.title"); },
    get detail() { return t("upgrade1126A09.summary.webhookStatus.waiting.detail"); },
  },
  receiving: {
    get title() { return t("upgrade1126A09.summary.webhookStatus.receiving.title"); },
    get detail() { return t("upgrade1126A09.summary.webhookStatus.receiving.detail"); },
  },
  rejected: {
    get title() { return t("upgrade1126A09.summary.webhookStatus.rejected.title"); },
    get detail() { return t("upgrade1126A09.summary.webhookStatus.rejected.detail"); },
  },
  test_rejected: {
    get title() { return t("upgrade1126A09.summary.webhookStatus.rejected.title"); },
    get detail() { return t("upgrade1126A09.summary.webhookStatus.rejected.detail"); },
  },
  test_received: {
    get title() { return t("upgrade1126A09.summary.webhookStatus.testReceived.title"); },
    get detail() { return t("upgrade1126A09.summary.webhookStatus.testReceived.detail"); },
  },
  ignored_while_paused: {
    get title() { return t("upgrade1126A09.summary.webhookStatus.ignoredWhilePaused.title"); },
    get detail() { return t("upgrade1126A09.summary.webhookStatus.ignoredWhilePaused.detail"); },
  },
  paused: {
    get title() { return t("upgrade1126A09.summary.webhookStatus.paused.title"); },
    get detail() { return t("upgrade1126A09.summary.webhookStatus.paused.detail"); },
  },
};

/** Plain-language lines for saved run rules that differ from the defaults. Empty for most routines. */
export function customRunRules(
  routine: Pick<RoutineDetail, "concurrencyPolicy" | "catchUpPolicy" | "activityGatePolicy" | "activityGateScope">,
): string[] {
  const rules: string[] = [];
  if (routine.concurrencyPolicy === "always_enqueue") rules.push(t("upgrade1126A09.summary.runRules.alwaysEnqueue"));
  if (routine.concurrencyPolicy === "skip_if_active") rules.push(t("upgrade1126A09.summary.runRules.skipIfActive"));
  if (routine.catchUpPolicy === "enqueue_missed_with_cap") rules.push(t("upgrade1126A09.summary.runRules.catchUp"));
  if (routine.activityGatePolicy === "require_external_activity") {
    rules.push(
      routine.activityGateScope === "project"
        ? t("upgrade1126A09.summary.runRules.skipWhenProjectUnchanged")
        : t("upgrade1126A09.summary.runRules.skipWhenUnchanged"),
    );
  }
  return rules;
}

/** First paragraph of the instructions; a leading heading keeps the paragraph under it. */
export function instructionsPreview(markdown: string): { preview: string; truncated: boolean } {
  const blocks = markdown.trim().split(/\n\s*\n/);
  if (blocks.length <= 1) return { preview: markdown.trim(), truncated: false };
  const take = /^#{1,6}\s/.test(blocks[0] ?? "") ? 2 : 1;
  return { preview: blocks.slice(0, take).join("\n\n"), truncated: blocks.length > take };
}
