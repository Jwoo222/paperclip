import type { ReactNode } from "react";
import { Maximize2, Minus, Plus } from "lucide-react";
import { Button } from "./ui/button";
import { t } from "@/i18n";

export interface OrgChartActions {
  zoomIn: () => void;
  zoomOut: () => void;
  fit: () => void;
}

/** Shared camera controls can stay mounted while the chart view fades away. */
export function OrgChartControls({ zoomIn, zoomOut, fit, children }: OrgChartActions & { children?: ReactNode }) {
  return (
    <div className="org-chart-controls flex items-center gap-2" role="group" aria-label={t("upgrade1126A02.orgChartControls.controls")}>
      <div className="design-view-toggle" role="group" aria-label={t("upgrade1126A02.orgChartControls.camera")}>
        <Button variant="ghost" size="icon-sm" className="design-toolbar-icon" aria-label={t("workspaceUi.orgChart.zoomOut")} title={t("workspaceUi.orgChart.zoomOut")} onClick={zoomOut}><Minus className="size-4" /></Button>
        <Button variant="ghost" size="icon-sm" className="design-toolbar-icon" aria-label={t("workspaceUi.orgChart.zoomIn")} title={t("workspaceUi.orgChart.zoomIn")} onClick={zoomIn}><Plus className="size-4" /></Button>
        <Button variant="ghost" size="icon-sm" className="design-toolbar-icon" aria-label={t("workspaceUi.orgChart.fitChartToScreen")} title={t("workspaceUi.orgChart.fitChartToScreen")} onClick={fit}><Maximize2 className="size-4" /></Button>
      </div>
      {children}
    </div>
  );
}
