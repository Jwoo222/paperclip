import { useCallback, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Filter } from "lucide-react";
import type { Agent } from "@paperclipai/shared";
import { aiConnectionsApi } from "@/api/ai-connections";
import { agentRosterFilterFields, buildAgentRosterIndex, emptyAgentRosterFilters, matchesAgentRosterFilters, type AgentRosterFilterField, type AgentRosterFilters as FilterState, type AgentRosterOption } from "@/lib/agent-roster-filters";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { NativeSelect } from "@/components/ui/select";
import { t } from "@/i18n";

const emptyAgents: Agent[] = [];
const labels: Record<AgentRosterFilterField, string> = {
  get model() { return t("upgrade1126A03.agentRosterFilters.model"); },
  get status() { return t("upgrade1126A03.agentRosterFilters.status"); },
  get harness() { return t("upgrade1126A03.agentRosterFilters.harness"); },
  get connection() { return t("upgrade1126A03.agentRosterFilters.connection"); },
};
const allLabels: Record<AgentRosterFilterField, string> = {
  get model() { return t("upgrade1126A03.agentRosterFilters.allModels"); },
  get status() { return t("upgrade1126A03.agentRosterFilters.allStatuses"); },
  get harness() { return t("upgrade1126A03.agentRosterFilters.allHarnesses"); },
  get connection() { return t("upgrade1126A03.agentRosterFilters.allConnections"); },
};

/** Page-owned state keeps filters when switching views and isolates them by company. */
export function useAgentRosterFilters(companyId: string | null, agents: Agent[] = emptyAgents) {
  const [selection, setSelection] = useState({ companyId, filters: emptyAgentRosterFilters });
  const filters = selection.companyId === companyId ? selection.filters : emptyAgentRosterFilters;
  const accounts = useQuery({ queryKey: ["ai-connections", companyId], queryFn: () => aiConnectionsApi.list(companyId!), enabled: !!companyId });
  const index = useMemo(() => buildAgentRosterIndex(agents, accounts.data), [agents, accounts.data]);
  const activeCount = agentRosterFilterFields.filter(field => filters[field]).length;
  const matches = useCallback((agent: Agent) => matchesAgentRosterFilters(index.byAgentId.get(agent.id), filters), [index, filters]);
  return {
    filters, options: index.options, activeCount,
    onChange: (next: FilterState) => setSelection({ companyId, filters: next }),
    matches,
    connectionError: accounts.error,
    retryConnections: () => void accounts.refetch(),
  };
}

export function AgentRosterFilters({ filters, options, onChange, activeCount, count, connectionError, retryConnections, compact = false }: {
  filters: FilterState;
  options: Record<AgentRosterFilterField, AgentRosterOption[]>;
  onChange: (filters: FilterState) => void;
  activeCount: number;
  count: number;
  compact?: boolean;
  connectionError?: unknown;
  retryConnections: () => void;
}) {
  return <div data-canonical-toolbar="agent-filters" role="toolbar" aria-label={t("upgrade1126A03.agentRosterFilters.toolbarAria")} className={cn("flex flex-wrap items-center gap-3", !compact && "justify-between")}>
    <Popover>
      <PopoverTrigger asChild>
        <Button variant={compact ? "outline" : "ghost"} size="icon" aria-label={t("upgrade1126A03.agentRosterFilters.filterAgents")} title={activeCount ? t("upgrade1126A03.agentRosterFilters.filtersCount", { count: activeCount }) : t("upgrade1126A03.agentRosterFilters.filterAgents")}
          className={cn("relative shrink-0", compact && "design-toolbar-icon", activeCount > 0 && "text-blue-600 dark:text-blue-400")}>
          <Filter className="size-3.5" aria-hidden />
          {activeCount > 0 && <span aria-hidden className="absolute -right-1 -top-1 flex size-3.5 items-center justify-center rounded-full bg-blue-600 text-(length:--text-nano) font-bold text-white">{activeCount}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent aria-label={t("upgrade1126A03.agentRosterFilters.choicesAria")} align="start" className="max-h-96 w-72 space-y-3 overflow-y-auto p-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">{t("upgrade1126A03.agentRosterFilters.filters")}</span>
          {activeCount > 0 && <Button variant="ghost" size="sm" onClick={() => onChange(emptyAgentRosterFilters)}>{t("upgrade1126A03.agentRosterFilters.clearFilters")}</Button>}
        </div>
        {agentRosterFilterFields.map(field => <label key={field} className="block space-y-1 text-xs font-medium text-muted-foreground">
          <span>{labels[field]}</span>
          <NativeSelect aria-label={labels[field]} value={filters[field]} onChange={event => onChange({ ...filters, [field]: event.target.value })}
            className="h-11 text-base md:text-sm">
            <option value="">{allLabels[field]}</option>
            {filters[field] && !options[field].some(option => option.value === filters[field]) && <option value={filters[field]}>{t("upgrade1126A03.agentRosterFilters.previouslySelected", { field: labels[field].toLowerCase() })}</option>}
            {options[field].map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </NativeSelect>
        </label>)}
      </PopoverContent>
    </Popover>
    {!compact && <span className="text-xs text-muted-foreground">{count === 1 ? t("upgrade1126A03.agentRosterFilters.agentCountOne", { count }) : t("upgrade1126A03.agentRosterFilters.agentCountOther", { count })}</span>}
    {!!connectionError && <p role="alert" className="basis-full text-xs text-destructive">{t("upgrade1126A03.agentRosterFilters.connectionNamesFailed")} <Button variant="link" size="sm" onClick={retryConnections}>{t("upgrade1126A03.agentRosterFilters.retry")}</Button></p>}
  </div>;
}
