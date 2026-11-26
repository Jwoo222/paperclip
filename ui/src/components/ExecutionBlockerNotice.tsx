import { describeError } from "../api/errors";
import type { IssueRelationIssueSummary, TaskInterruptionPresentation } from "@paperclipai/shared";
import { AlertCircle } from "lucide-react";
import { Link } from "@/lib/router";
import { createIssueDetailPath } from "../lib/issueDetailBreadcrumb";
import { t } from "@/i18n";
import { Button } from "./ui/button";
import { cn } from "../lib/utils";
import { useSecondTick } from "../hooks/useSecondTick";
import { TaskProjectAccessNotice } from "./TaskProjectAccessNotice";
import { ProviderFailureNotice } from "./ProviderFailureNotice";
import { LockedIssueChip, isLockedIssueStub } from "./LockedIssueChip";
import { PreviousServerStopConfirmation } from "./WorkspaceExportRecovery";
import { issuesApi } from "../api/issues";

const recoveryStepKeys: Record<NonNullable<TaskInterruptionPresentation["recoveryStep"]>, string> = {
  checking_previous_run: "upgrade1126C02.executionBlockerNotice.recoveryStep.checkingPreviousRun",
  saving_previous_files: "upgrade1126C02.executionBlockerNotice.recoveryStep.savingPreviousFiles",
  finishing_recovery: "upgrade1126C02.executionBlockerNotice.recoveryStep.finishingRecovery",
};
const recoveryStepText = (step: NonNullable<TaskInterruptionPresentation["recoveryStep"]>) => t(recoveryStepKeys[step]);

/** A budget hard stop holds saved work. Only a task that already ran has an
 * attempt to report; a task refused before its first run just waits. */
function budgetWaitText(presentation: TaskInterruptionPresentation) {
  const wait = t("upgrade1126C02.executionBlockerNotice.budgetWait");
  return presentation.observedRunId || presentation.sourceRunIds.length
    ? t("upgrade1126C02.executionBlockerNotice.budgetWaitAfterAttempt", { wait })
    : t("upgrade1126C02.executionBlockerNotice.budgetWaitNotStarted", { wait });
}
const isBudgetWait = (presentation: TaskInterruptionPresentation | null | undefined) =>
  presentation?.state === "waiting_for_user" && presentation.userAction === "budget";

const blockerActionKeys: Record<string, string> = {
  blocked: "upgrade1126C02.executionBlockerNotice.blockerAction.blocked",
  cancelled: "upgrade1126C02.executionBlockerNotice.blockerAction.cancelled",
  done: "upgrade1126C02.executionBlockerNotice.blockerAction.done",
};
const blockerAction = (status: string): string | undefined => {
  const key = blockerActionKeys[status];
  return key ? t(key) : undefined;
};

/** One ordinary interruption surface. Technical records remain in diagnostics. */
export function ExecutionBlockerNotice({ presentation, canRetry, onRetry, optimistic, takingLonger, error, className, issueId, companyId, agentName, projectName, blockers }: {
  presentation: TaskInterruptionPresentation | null | undefined;
  companyId?: string;
  blockers?: IssueRelationIssueSummary[];
  canRetry: boolean;
  onRetry: () => void;
  optimistic?: boolean;
  takingLonger?: boolean;
  error?: Error | null;
  className?: string;
  issueId?: string;
  agentName?: string;
  projectName?: string;
}) {
  useSecondTick(presentation?.state === "retry_scheduled");
  if (presentation?.projectAccess && !optimistic && !takingLonger) return <TaskProjectAccessNotice
    access={presentation.projectAccess} issueId={issueId} agentName={agentName} projectName={projectName}
    canRetry={canRetry && presentation.canRetry} onRetry={onRetry} error={error} className={className} />;
  if (error && !optimistic && !takingLonger) return <div role="alert" className={cn("flex items-center justify-between gap-2 text-sm text-destructive", className)}><span>{describeError(error).body}</span>{canRetry && <Button variant="outline" size="sm" onClick={onRetry} data-testid="task-execution-retry">{t("adapterImportVault.retry")}</Button>}</div>;
  if (takingLonger) return <div role="status" className={cn("flex items-center justify-between gap-2 text-sm text-muted-foreground", className)}><span>{t("upgrade1029ConflictsA.blocker.takingLonger")}</span>{canRetry && <Button variant="outline" size="sm" onClick={onRetry} data-testid="task-execution-retry">{t("adapterImportVault.retry")}</Button>}</div>;
  const step = !optimistic && presentation?.responsibility === "system" && presentation.recoveryStep
    && ["working", "retry_scheduled"].includes(presentation.state) ? recoveryStepText(presentation.recoveryStep) : null;
  const seconds = Math.max(0, Math.ceil((Date.parse(presentation?.nextRetryAt ?? "") - Date.now()) / 1000));
  const retryIn = seconds > 60
    ? t("upgrade1029ConflictsA.blocker.retryInMinutes", { minutes: Math.ceil(seconds / 60) })
    : t("upgrade1029ConflictsA.blocker.retryInSeconds", { seconds });
  if (!optimistic && presentation?.state === "waiting_for_user" && presentation.userAction === "question")
    return <div role="status" data-testid="task-execution-waiting" className={cn("flex items-center justify-between gap-2 text-sm text-muted-foreground", className)}>
      <span>{t("upgrade1126C02.executionBlockerNotice.respondToQuestion")}</span>
      {canRetry && presentation.canRetry && <Button variant="outline" size="sm" onClick={onRetry} data-testid="task-execution-retry">{t("adapterImportVault.retry")}</Button>}
    </div>;
  if (!optimistic && !presentation?.retryWait && presentation?.providerFailure && ["failed", "retry_scheduled", "waiting_for_user"].includes(presentation.state)) {
    // Saved-work recovery is what the task waits for, so name it over the
    // generic automatic-retry line while keeping the provider explanation.
    return <ProviderFailureNotice failure={presentation.providerFailure} className={className}
      actions={<>
        {presentation.userAction === "provider_billing" && <Button variant="outline" size="sm" asChild><Link to="/apps">{t("upgrade1126C02.executionBlockerNotice.reviewAiAccount")}</Link></Button>}
        {canRetry && presentation.canRetry && <Button variant="outline" size="sm" onClick={onRetry} data-testid="task-execution-retry">{t("adapterImportVault.retry")}</Button>}
      </>}>
      {presentation.state === "retry_scheduled" && <p>{step ? `${step}. ${retryIn}` : t("upgrade1126C02.executionBlockerNotice.willRetryAutomatically")}</p>}
      {presentation.userAction === "provider_billing" && <p>{t("upgrade1126C02.executionBlockerNotice.providerBilling")}</p>}
      {isBudgetWait(presentation) && <p data-testid="task-execution-waiting">{t("upgrade1126C02.executionBlockerNotice.budgetWait")}</p>}
    </ProviderFailureNotice>;
  }
  if (step && presentation?.state === "working") return <div role="status" aria-label={t("upgrade1029ConflictsA.blocker.taskStatus")}
    className={cn("text-sm text-muted-foreground", className)}>{`${step}…`}</div>;
  if (!optimistic && presentation?.state === "working" && presentation.retryAction === "move_forward" && presentation.canRetry)
    return <div role="status" aria-label={t("upgrade1029ConflictsA.blocker.taskStatus")} className={cn("flex items-center justify-between gap-3 text-sm text-muted-foreground", className)}>
      <span className="min-w-0 flex-1">{t("upgrade1126C02.executionBlockerNotice.waitingForAgent")}</span>
      {canRetry && <Button variant="outline" size="sm" className="shrink-0" onClick={onRetry} data-testid="task-execution-move-forward">{t("upgrade1126C02.executionBlockerNotice.moveForwardNow")}</Button>}
    </div>;
  // A task that has not started yet names the admission hold it waits for.
  if (!optimistic && presentation?.state === "working" && presentation.retryWait) {
    const dependencies = presentation.retryWait.reason === "dependency_blocked" ? blockers ?? [] : [];
    const unfinished = dependencies.filter(blocker => isLockedIssueStub(blocker) || blocker.status !== "done");
    const waitingOn = unfinished.length ? unfinished : dependencies;
    return <div role="status" aria-label={t("upgrade1029ConflictsA.blocker.taskStatus")} className={cn("text-sm text-muted-foreground", className)}>
      <p>{presentation.retryWait.message}</p>
      {waitingOn.length ? <ul className="mt-1 space-y-0.5" data-testid="retry-waiting-on">
        {waitingOn.map(blocker => isLockedIssueStub(blocker)
          ? <li key={blocker.id} className="flex min-w-0 items-center gap-2"><LockedIssueChip identifier={blocker.identifier} /></li>
          : <li key={blocker.id} className="flex min-w-0 items-center gap-2">
          <Link to={createIssueDetailPath(blocker.identifier ?? blocker.id)}
            className="font-mono text-xs text-foreground underline-offset-2 hover:underline">
            {blocker.identifier ?? t("taskDetail.task")}
          </Link>
          <span className="min-w-0 truncate">{blocker.title}</span>
          <span className="shrink-0 text-xs">{blockerAction(blocker.status) ?? blocker.status.replace(/_/g, " ")}</span>
        </li>)}
      </ul> : null}
    </div>;
  }
  if (!optimistic && presentation?.userAction === "confirm_run_stopped" && presentation.observedRunId && issueId && companyId) {
    const runId = presentation.observedRunId;
    return <PreviousServerStopConfirmation key={`${issueId}:${runId}`} runId={runId} formId={runId} issueId={issueId} companyId={companyId}
      className={className} confirmStop={stopEvidence => issuesApi.confirmRunStopped(issueId, { runId, stopEvidence })}
      copy={{ waiting: presentation.retryWait?.message ?? t("upgrade1126C02.executionBlockerNotice.stopConfirm.waiting"),
        question: t("upgrade1126C02.executionBlockerNotice.stopConfirm.question"),
        placeholder: t("upgrade1126C02.executionBlockerNotice.stopConfirm.placeholder"),
        resuming: t("upgrade1126C02.executionBlockerNotice.stopConfirm.resuming"), confirm: t("upgrade1126C02.executionBlockerNotice.stopConfirm.confirm") }} />;
  }
  // Other person-owned decisions have their own card on the task (approval,
  // project access, ...). A budget hold has none, so name it here and keep the
  // failure visible. The saved attempt starts by itself once the budget allows.
  if (!optimistic && presentation && isBudgetWait(presentation)) return (
    <div className={cn("pt-4", className)}>
      <div role="status" aria-label={t("upgrade1029ConflictsA.blocker.taskStatus")} data-testid="task-execution-waiting"
        className="flex items-center gap-3 rounded-lg bg-destructive/10 p-4 text-sm text-foreground">
        <AlertCircle className="size-5 shrink-0 text-destructive" aria-hidden="true" />
        <span className="min-w-0 flex-1">{budgetWaitText(presentation)}</span>
      </div>
    </div>
  );
  if (optimistic || !presentation || presentation.responsibility !== "system" ||
      !["failed", "retry_scheduled"].includes(presentation.state)) return null;
  return (
    <div className={cn(presentation.state === "failed" && "pt-4", className)}>
      <div role="status" aria-label={t("upgrade1029ConflictsA.blocker.taskStatus")} className={cn(
        "flex items-center justify-between gap-3 text-sm",
        presentation.state === "failed" ? "rounded-lg bg-destructive/10 p-4 text-foreground" : "text-muted-foreground",
      )}>
        {presentation.state === "failed" && <AlertCircle className="size-5 shrink-0 text-destructive" aria-hidden="true" />}
        <span className="min-w-0 flex-1">{presentation.state === "retry_scheduled"
          ? step ? `${step}. ${retryIn}`
            : presentation.setupFailure ? `${presentation.setupFailure.message}. ${retryIn}` : retryIn
          : presentation.retryWait ? presentation.retryWait.message
          : presentation.workspaceFailure
            ? <>{t("upgrade1126C02.executionBlockerNotice.workspaceFailure")} {presentation.workspaceFailure.message}</>
          : presentation.setupFailure
            ? t("upgrade1126C02.executionBlockerNotice.setupFailure", { message: presentation.setupFailure.message })
            : t("upgrade1029ConflictsA.blocker.attemptFailed")}</span>
        {canRetry && presentation.canRetry && <Button variant="outline" size="sm" className="shrink-0" onClick={onRetry} data-testid="task-execution-retry">{t("adapterImportVault.retry")}</Button>}
      </div>
    </div>
  );
}
