import { t as tNewUi } from "@/i18n";
import { auditSectionHref, type AuditSection } from "./audit/audit-navigation";

export type AgentAuditView = Extract<AuditSection, "activity" | "runs" | "costs" | "budgets">;

export type AgentDetailView =
  | "overview"
  | "instructions"
  | "skills"
  | "runtime"
  | "secrets"
  | "tools"
  | "channels"
  | "permissions"
  | "api-keys"
  | "revisions"
  | "advanced"
  | AgentAuditView
  | "run-detail";

export type AgentLocalDetailView = Exclude<AgentDetailView, "run-detail">;

// Labels are getters so they follow the active locale (FL-004).
export const AGENT_DETAIL_NAVIGATION: ReadonlyArray<{
  label: string;
  items: ReadonlyArray<{ value: AgentLocalDetailView; label: string }>;
}> = [
  {
    get label() { return tNewUi("newUi.k11b39c93777e"); },
    items: [
      { value: "overview", get label() { return tNewUi("newUi.kd4b1ea5708dd"); } },
      { value: "instructions", get label() { return tNewUi("newUi.k999f23fcd7be"); } },
      { value: "runtime", get label() { return tNewUi("upgrade1126C15.agentDetailNavigation.harnessRuntime"); } },
      { value: "secrets", get label() { return tNewUi("upgrade1126C15.agentDetailNavigation.secretsAndVariables"); } },
      { value: "permissions", get label() { return tNewUi("upgrade1126C15.agentDetailNavigation.permissionsTrust"); } },
      { value: "advanced", get label() { return tNewUi("newUi.k9f088dbebd6c"); } },
    ],
  },
  {
    get label() { return tNewUi("agentManagement.detail.audit"); },
    items: [
      { value: "activity", get label() { return tNewUi("appsResidual.tabs.activity"); } },
      { value: "runs", get label() { return tNewUi("agentManagement.detail.runs"); } },
      { value: "costs", get label() { return tNewUi("agentManagement.detail.costs"); } },
      { value: "budgets", get label() { return tNewUi("newUi.ka1a06e046b0b"); } },
    ],
  },
] as const;

const HIDDEN_VIEW_LABELS: Partial<Record<AgentLocalDetailView, string>> = {
  get skills() { return tNewUi("newUi.k66d0f523a379"); },
  get tools() { return tNewUi("newUi.kea93d6a262ec"); },
  get channels() { return tNewUi("newUi.k4c8906cf76f5"); },
  get "api-keys"() { return tNewUi("newUi.kc08f17eb9e11"); },
  get revisions() { return tNewUi("upgrade1126C15.agentDetailNavigation.agentHistory"); },
};

export const AGENT_AUDIT_VIEWS: ReadonlySet<AgentLocalDetailView> = new Set(["activity", "runs", "costs", "budgets"]);

export function isAgentAuditView(view: AgentDetailView): view is AgentAuditView {
  return AGENT_AUDIT_VIEWS.has(view as AgentLocalDetailView);
}

export function agentDetailViewLabel(view: AgentLocalDetailView): string {
  const item = AGENT_DETAIL_NAVIGATION.flatMap((section) => section.items).find((entry) => entry.value === view);
  return item?.label ?? HIDDEN_VIEW_LABELS[view] ?? tNewUi("newUi.kd4b1ea5708dd");
}

export function parseAgentDetailView(value: string | null): AgentLocalDetailView {
  if (value === "identity" || value === "instructions" || value === "prompts") return "instructions";
  if (value === "skills") return "skills";
  if (value === "runtime" || value === "configure" || value === "configuration") return "runtime";
  if (value === "secrets") return "secrets";
  if (value === "tools") return "tools";
  if (value === "channels") return "channels";
  if (value === "permissions" || value === "trust") return "permissions";
  if (value === "api-keys" || value === "keys") return "api-keys";
  if (value === "revisions" || value === "history") return "revisions";
  if (value === "advanced") return "advanced";
  const audit = agentLegacyAuditSection(value);
  if (audit) return audit;
  return "overview";
}

export function agentDetailSegment(view: AgentLocalDetailView): string {
  return view === "instructions" ? "identity" : view;
}

export function agentDetailHref(agentRef: string, view: AgentLocalDetailView = "overview") {
  return `/agents/${agentRef}/${agentDetailSegment(view)}`;
}

export function agentLegacyAuditSection(value: string | null): AgentAuditView | null {
  if (value === "runs") return "runs";
  if (value === "audit" || value === "activity") return "activity";
  if (value === "cost" || value === "costs") return "costs";
  if (value === "budget" || value === "budgets") return "budgets";
  return null;
}

export function agentScopedAuditHref(agentId: string, section: AuditSection) {
  return auditSectionHref(section, {
    mode: section === "activity" ? "agents" : undefined,
    agentId,
  });
}
