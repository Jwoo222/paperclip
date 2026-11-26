import { useQueryView } from "@/components/QueryView";
import { useMemo, useState } from "react";
import { useCoordinatorChatTaskHandoffs } from "./CoordinatorChatTaskHandoffs";
import { CoordinatorCreatedTaskLink } from "./CoordinatorTaskCommitment";
import { ToolbarSearch } from "@/components/ToolbarSearch";
import { NativeSelect } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

/** The task list is source-conversation scoped, independent of reassignment. */
export function CoordinatorConversationTasksPanel({ conversationIssueId }: { conversationIssueId: string }) {
  const tasks = useCoordinatorChatTaskHandoffs(conversationIssueId);
  const tasksView = useQueryView(tasks);
  const waiting = ["loading", "reconnecting"].includes(tasksView.kind);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("newest");
  const visible = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return tasks.handoffs.filter(task => (!status || task.status === status) && (!needle || `${task.identifier ?? ""} ${task.title}`.toLocaleLowerCase().includes(needle)))
      .sort((a, b) => sort === "title" ? a.title.localeCompare(b.title) : (sort === "oldest" ? 1 : -1) * (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()));
  }, [tasks.handoffs, query, status, sort]);
  return <section className="space-y-4" aria-label={t("upgrade1126A04.conversationTasks.sectionLabel")}>
    <div className="space-y-1"><h2 className="text-lg font-medium">{t("coreNavigation.inbox.tasks")}</h2><p className="text-sm text-muted-foreground">{t("upgrade1126A04.conversationTasks.description")}</p></div>
    <ToolbarSearch query={query} onQueryChange={setQuery} label={t("upgrade1126A04.conversationTasks.searchLabel")} placeholder={t("upgrade1126A04.conversationTasks.searchPlaceholder")} />
    <div className="flex flex-wrap gap-2">
      <NativeSelect value={status} onChange={event => setStatus(event.target.value)} aria-label={t("upgrade1126A04.conversationTasks.statusFilterLabel")} className="w-auto"><option value="">{t("secretsMain.filters.allStatuses")}</option><option value="todo">{t("upgrade1126A04.conversationTasks.statusTodo")}</option><option value="in_progress">{t("statusResidualRound3.status.in_progress")}</option><option value="in_review">{t("upgrade1126A04.conversationTasks.statusInReview")}</option><option value="blocked">{t("coreNavigation.inbox.blocked")}</option><option value="done">{t("activity.filters.done")}</option><option value="cancelled">{t("coreNavigation.inbox.statusCancelled")}</option></NativeSelect>
      <NativeSelect value={sort} onChange={event => setSort(event.target.value)} aria-label={t("upgrade1126A04.conversationTasks.sortLabel")} className="w-auto"><option value="newest">{t("decisionControls.sort.newest")}</option><option value="oldest">{t("decisionControls.sort.oldest")}</option><option value="title">{t("upgrade1126A04.conversationTasks.sortTitle")}</option></NativeSelect>
    </div>
    {waiting && <p role="status" className="text-sm text-muted-foreground">{t("newUi.k9ae9f7d835d9")}</p>}
    {(tasksView.kind === "error") && <div role="alert" className="space-y-2"><p className="text-sm">{t("upgrade1126A04.conversationTasks.loadFailed")}</p><Button variant="outline" onClick={() => void tasks.refetch()}>{t("coreNavigation.inbox.retry")}</Button></div>}
    <div className="space-y-3">{visible.map(task => <div key={task.id} className="overflow-hidden rounded-xl border border-border bg-card"><CoordinatorCreatedTaskLink task={task} /></div>)}</div>
    {!waiting && !(tasksView.kind === "error") && !visible.length && <p className="py-4 text-sm text-muted-foreground">{query || status ? t("upgrade1126A04.conversationTasks.noMatches") : t("upgrade1126A04.conversationTasks.empty")}</p>}
    {tasks.hasNextPage && <Button variant="outline" disabled={tasks.isFetchingNextPage} onClick={() => void tasks.fetchNextPage()}>{tasks.isFetchingNextPage ? t("auditRuntime.common.loading") : t("upgrade1126A04.conversationTasks.loadMore")}</Button>}
  </section>;
}
