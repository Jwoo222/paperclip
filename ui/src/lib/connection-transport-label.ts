import type { ToolConnection } from "@paperclipai/shared";
import { t } from "@/i18n";

// FORK-LOCAL (FL-004): upstream returns English here; reuse the fork's appDetail.advanced keys.
export function connectionTransportLabel(transport: ToolConnection["transport"]): string {
  if (transport === "mcp_remote") return t("appDetail.advanced.remoteHttp");
  if (transport === "local_stdio") return t("appDetail.advanced.localCommand");
  return t("appDetail.advanced.unknown");
}

export function auditTransportLabel(transport: string): string {
  return transport === "mcp_remote" || transport === "local_stdio" ? connectionTransportLabel(transport) : transport;
}
