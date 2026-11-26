import { QueryErrorState, useQueryView } from "@/components/QueryView";
import { useState, type ReactNode } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import type { Agent, DecisionHistoryScope } from "@paperclipai/shared";
import { attentionApi } from "@/api/attention";
import { projectsApi } from "@/api/projects";
import { useNavigate } from "@/lib/router";
import { queryKeys } from "@/lib/queryKeys";
import { DECISION_HISTORY_OUTCOME_OPTIONS, DECISION_HISTORY_SCOPE_OPTIONS, DEFAULT_DECISION_HISTORY_SCOPE } from "@/lib/coordinator-attention";
import { CoordinatorDecisionReceipt as Receipt } from "@/components/coordinator/CoordinatorDecisionReceipt";
import { ToolbarSearch } from "@/components/ToolbarSearch";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/EmptyState";
import { InboxFilter } from "@/components/InboxFilter";
import { t } from "@/i18n";

type Group = "none" | "task" | "agent" | "project";

/** "Handled for me" is a filter on who the card was for, not an outcome (PAP-749 plan §6). */
const HANDLED_FOR_ME = "handled_for_me";

/**
 * The Decision history panel of both Decisions pages (PAP-749 plan §3): every
 * closed card — answered, approved, withdrawn, expired or closed with its
 * task, approvals included. It opens on "Handled by me or for me"; Everyone
 * lists every person's (PAP-768). Search, filter by outcome, agent and
 * project within either, and open the task or approval.
 */
export function DecisionHistoryPanel({
  companyId,
  agents,
  userLabelMap,
  afterControls,
}: {
  companyId: string;
  agents: Agent[];
  userLabelMap?: ReadonlyMap<string, string>;
  afterControls?: ReactNode;
}) {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [outcome, setOutcome] = useState("");
  const [agentId, setAgentId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [groupBy, setGroupBy] = useState<Group>("none");
  const [sort, setSort] = useState<"newest" | "oldest">("newest");
  const [scope, setScope] = useState<DecisionHistoryScope>(DEFAULT_DECISION_HISTORY_SCOPE);
  const projects = useQuery({ queryKey: queryKeys.projects.list(companyId), queryFn: () => projectsApi.list(companyId) });
  const history = useInfiniteQuery({
    queryKey: [...queryKeys.attention(companyId), "history", { search, outcome, agentId, projectId, sort, scope }],
    queryFn: ({ pageParam }) => attentionApi.history(companyId, {
      search, agentId, projectId, sort, scope, cursor: pageParam, limit: 40,
      ...(outcome === HANDLED_FOR_ME ? { handledForMe: true } : { outcome }),
    }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const historyView = useQueryView(history);
  const waiting = historyView.kind === "loading" || historyView.kind === "reconnecting";
  const items = history.data?.pages.flatMap((page) => page.items) ?? [];
  const groups = new Map<string, typeof items>();
  for (const item of items) {
    const label = groupBy === "task" ? item.issueIdentifier ?? item.issueTitle ?? t("upgrade1126A02.decisionHistory.noTask") : groupBy === "agent" ? item.agentName ?? t("upgrade1126A02.decisionHistory.otherAgents") : groupBy === "project" ? item.projectName ?? t("decisionControls.filters.noProject") : "";
    groups.set(label, [...(groups.get(label) ?? []), item]);
  }
  return <div className="space-y-5" data-decision-history>
    <div role="toolbar" aria-label={t("upgrade1126A02.decisionHistory.controls")} className="space-y-5">
      <ToolbarSearch query={search} onQueryChange={setSearch} label={t("upgrade1126A02.decisionHistory.searchLabel")} placeholder={t("upgrade1126A02.decisionHistory.searchPlaceholder")} />
      <div data-canonical-toolbar="history">
        <InboxFilter<DecisionHistoryScope> label={t("upgrade1126A02.decisionHistory.scopeLabel")} heading={t("upgrade1126A02.decisionHistory.scopeHeading")} value={scope}
          options={DECISION_HISTORY_SCOPE_OPTIONS} onChange={setScope} />
        <InboxFilter label={t("upgrade1126A02.decisionHistory.outcomeLabel")} heading={t("statusTraining.training.outcome")} value={outcome} onChange={setOutcome}
          options={[{ value: "", label: t("auditRuntime.audit.outcomes.all") }, ...DECISION_HISTORY_OUTCOME_OPTIONS, { value: HANDLED_FOR_ME, label: t("upgrade1126A02.decisionHistory.handledForMe") }]} />
        <InboxFilter<typeof sort> label={t("upgrade1126A02.decisionHistory.sortLabel")} heading={t("searchStatus.sort.by")} value={sort} onChange={setSort}
          options={[{ value: "newest", label: t("decisionControls.sort.newest") }, { value: "oldest", label: t("decisionControls.sort.oldest") }]} />
        <InboxFilter label={t("upgrade1126A02.decisionHistory.agentLabel")} heading={t("shell.agents")} value={agentId} onChange={setAgentId}
          options={[{ value: "", label: t("auditRuntime.audit.allAgents") }, ...agents.map(agent => ({ value: agent.id, label: agent.name }))]} />
        <InboxFilter label={t("upgrade1126A02.decisionHistory.projectLabel")} heading={t("shell.projects")} value={projectId} onChange={setProjectId}
          options={[{ value: "", label: t("upgrade1029ConflictsD.cases.allProjects") }, ...(projects.data ?? []).map(project => ({ value: project.id, label: project.name }))]} />
        <InboxFilter<Group> label={t("upgrade1126A02.decisionHistory.groupLabel")} heading={t("coreNavigation.artifacts.groupBy")} value={groupBy} onChange={setGroupBy}
          options={[{ value: "none", label: t("upgrade1126A02.decisionHistory.noGrouping") }, { value: "task", label: t("upgrade1126A02.decisionHistory.byTask") }, { value: "agent", label: t("overview.costs.byAgent") }, { value: "project", label: t("overview.costs.byProject") }]} />
      </div>
    </div>
    {afterControls}
    {waiting ? <p role="status" className="text-sm text-muted-foreground">{t("upgrade1126A02.decisionHistory.loading")}</p> : null}
    {historyView.kind === "error" ? <QueryErrorState error={historyView.error} onRetry={historyView.retry} /> : null}
    {!waiting && historyView.kind !== "error" && !items.length && <EmptyState placement="upper"
      message={scope === "mine" && !search && !outcome && !agentId && !projectId ? t("upgrade1126A02.decisionHistory.emptyMine") : t("upgrade1126A02.decisionHistory.emptyFiltered")}
      action={scope === "mine" ? t("upgrade1126A02.decisionHistory.showEveryone") : undefined}
      onAction={() => setScope("all")}
      hideActionIcon
    />}
    <div className="space-y-4">{[...groups].map(([label, entries]) => <section key={label} className="space-y-3">
      {label && <h3 className="text-sm font-medium text-muted-foreground">{label}</h3>}
      {entries.map(item => <Receipt key={item.id} item={item} onOpen={navigate} userLabelMap={userLabelMap} showTimestamp />)}
    </section>)}</div>
    {history.hasNextPage ? <Button variant="outline" disabled={history.isFetchingNextPage} onClick={() => void history.fetchNextPage()}>{history.isFetchingNextPage ? t("auditRuntime.common.loading") : t("upgrade1126A02.decisionHistory.loadMore")}</Button> : null}
  </div>;
}
