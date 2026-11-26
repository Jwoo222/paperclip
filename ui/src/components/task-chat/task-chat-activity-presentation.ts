import { t as tNewUi } from "@/i18n";
import {
  AlertTriangle,
  BookOpen,
  Bot,
  CircleCheck,
  CircleDashed,
  CircleX,
  Box,
  Clock3,
  Database,
  FileCheck2,
  FilePenLine,
  FileText,
  Globe,
  Info,
  ListChecks,
  PackageCheck,
  Search,
  TerminalSquare,
  Users,
} from "lucide-react";
import type {
  TaskChatMaterializedResourceItem,
  TaskChatProtocolItem,
  TaskChatProviderActivityItem,
  TaskChatWorkspaceChangeItem,
  TaskChatWorkspaceFileItem,
} from "./task-chat-model";
import {
  humanizeToolName,
  isGenericToolName,
  retriedLabel,
  sentenceRowLabel,
  SUBJECT_FAMILIES,
  subjectRowLabel,
  toolActivityPresentation,
  type ToolIcon,
} from "./tool-taxonomy";
import { governancePresentation, type GovernanceTone } from "./governance-presentation";

export interface TaskChatActivityPresentation {
  icon: ToolIcon;
  runningLabel: string;
  completedLabel: string;
  failedLabel?: string;
  interruptedLabel?: string;
  detail?: string;
  /** Governance rows tint a stopped action and carry its reason as a note. */
  tone?: GovernanceTone;
  note?: string;
}

export function providerNoticeSeverity(item: TaskChatProviderActivityItem): "info" | "warning" | "error" {
  const severity = item.details.find((entry) => entry.label === "Severity")?.value;
  if (item.status === "failed" || severity === "error") return "error";
  return severity === "info" ? "info" : "warning";
}

function providerDetail(item: TaskChatProviderActivityItem, ...labels: string[]): string | undefined {
  return item.details.find((entry) => labels.includes(entry.label))?.value;
}

function meaningfulToolDetail(value: string | undefined): string | undefined {
  if (!value || isGenericToolName(value) || /^tool(?:\s+|_)call\b/i.test(value)) return undefined;
  return value;
}

/** Host and path without scheme or query, for one-line web activity. */
export function compactUrl(href: string): string {
  try {
    const url = new URL(href);
    const path = url.pathname === "/" ? "" : url.pathname.replace(/\/$/, "");
    return `${url.hostname.replace(/^www\./, "")}${path}`;
  } catch {
    return href;
  }
}

/** Whole-second duration such as "30s" or "2m 5s" from a millisecond detail. */
export function durationLabel(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const ms = Number(value);
  if (!Number.isFinite(ms) || ms < 0) return undefined;
  const totalSeconds = Math.round(ms / 1000);
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return seconds === 0 ? `${minutes}m` : `${minutes}m ${seconds}s`;
}

function modelRouteDetail(item: TaskChatProviderActivityItem): string | undefined {
  const from = providerDetail(item, "From Model") ?? providerDetail(item, "Requested Model");
  const to = providerDetail(item, "Effective Model");
  if (!to || to === "unknown") return undefined;
  const reason = providerDetail(item, "Reason");
  const route = from && from !== "unknown" && from !== to ? `${from} → ${to}` : to;
  return reason && reason !== "provider reroute" ? `${route} · ${reason}` : route;
}

export function providerActivityPresentation(item: TaskChatProviderActivityItem): TaskChatActivityPresentation {
  const detail = item.summary
    ?? providerDetail(item, "Query", "URL", "Target", "Name", "Reference", "Reason", "Summary");
  switch (item.family) {
    case "research": {
      const action = providerDetail(item, "Action")?.toLowerCase();
      const query = providerDetail(item, "Query");
      const url = providerDetail(item, "Url");
      if (action === "open_page") {
        return { icon: Globe, runningLabel: tNewUi("newUi.kd077e535b002"), completedLabel: tNewUi("newUi.k6c63ef87315e"), failedLabel: tNewUi("newUi.kce7b208ffda4"), interruptedLabel: tNewUi("newUi.kd0a382d9f296"), detail: url ? compactUrl(url) : detail };
      }
      if (action === "find_in_page") {
        const pattern = providerDetail(item, "Pattern");
        const quotedPattern = pattern ? `“${pattern}”` : undefined;
        const pageUrl = url ? compactUrl(url) : undefined;
        return { icon: Search, runningLabel: tNewUi("newUi.kcee87e693295"), completedLabel: tNewUi("newUi.k034155f531fb"), failedLabel: tNewUi("newUi.k6dfaa4d68d60"), interruptedLabel: tNewUi("newUi.k9bd2b622d34e"), detail: (quotedPattern && pageUrl ? tNewUi("upgrade1126C08.activity.pageSearchDetail", { pattern: quotedPattern, url: pageUrl }) : quotedPattern ?? pageUrl) || detail };
      }
      return { icon: Search, runningLabel: tNewUi("newUi.k87d2f3386f90"), completedLabel: tNewUi("newUi.k7d2580ce3dea"), failedLabel: tNewUi("newUi.kd5f6f62970a0"), interruptedLabel: tNewUi("newUi.k1eaec1fa131e"), detail: query ? `“${query}”` : detail };
    }
    case "tool_execution": {
      const name = providerDetail(item, "Name");
      const target = providerDetail(item, "Target");
      const progress = providerDetail(item, "Progress");
      const tool = toolActivityPresentation({
        name,
        transport: providerDetail(item, "Transport"),
        namespace: providerDetail(item, "Namespace"),
        operation: providerDetail(item, "Operation"),
        target,
        progress,
      });
      const subject = meaningfulToolDetail(providerDetail(item, "Subject"));
      // The tool's own name repeated as its activity says nothing new.
      const describes = (value: string | undefined) =>
        value && !(name && humanizeToolName(value) === humanizeToolName(name)) ? value : undefined;
      const boundedActivity = describes(subject)
        ?? describes(meaningfulToolDetail(item.summary))
        ?? describes(meaningfulToolDetail(progress))
        ?? describes(meaningfulToolDetail(target));
      // People read what a tool did, never its technical name; another
      // server's tools still say where they came from.
      const source = tool.sourceLabel && tool.sourceLabel !== "Paperclip" ? tool.sourceLabel : undefined;
      // With a concrete subject the row reads like a settled one: "Read u1.txt",
      // "$ npm test" (TaskChatRunnerActivityGroup's tool rows).
      // Settled rows classify by the name alone (TaskChatRunnerActivityGroup).
      const settled = toolActivityPresentation({ name, target });
      if (settled.sentenceSubject && subject && boundedActivity === subject) {
        return {
          icon: settled.icon,
          runningLabel: sentenceRowLabel(settled.runningLabel),
          completedLabel: sentenceRowLabel(settled.completedLabel),
          failedLabel: sentenceRowLabel(settled.failedLabel),
          interruptedLabel: sentenceRowLabel(settled.interruptedLabel),
          detail: [subject, source].filter(Boolean).join(" · "),
        };
      }
      const concrete = Boolean(boundedActivity && (boundedActivity === subject || boundedActivity === meaningfulToolDetail(target)))
        && SUBJECT_FAMILIES.has(settled.family);
      if (concrete) {
        const terminal = settled.family === "terminal";
        return {
          icon: settled.icon,
          runningLabel: subjectRowLabel(settled.runningLabel, false),
          completedLabel: subjectRowLabel(settled.completedLabel, terminal),
          failedLabel: subjectRowLabel(settled.failedLabel, false),
          interruptedLabel: subjectRowLabel(settled.interruptedLabel, false),
          detail: [terminal ? `$ ${boundedActivity}` : boundedActivity, source].filter(Boolean).join(" · "),
        };
      }
      return {
        icon: tool.icon,
        runningLabel: tool.runningLabel,
        completedLabel: tool.completedLabel,
        failedLabel: tool.failedLabel,
        interruptedLabel: tool.interruptedLabel,
        detail: [boundedActivity, source].filter(Boolean).join(" · ") || undefined,
      };
    }
    case "plan_proposal":
      return { icon: FileText, runningLabel: tNewUi("upgrade1126C08.activity.planProposal.running"), completedLabel: tNewUi("upgrade1126C08.activity.planProposal.completed"), failedLabel: tNewUi("upgrade1126C08.activity.planProposal.failed"), interruptedLabel: tNewUi("upgrade1126C08.activity.planProposal.interrupted"), detail };
    case "plan":
      return { icon: ListChecks, runningLabel: tNewUi("newUi.kad15b385c3ae"), completedLabel: tNewUi("newUi.k519f941ff016"), failedLabel: tNewUi("newUi.k8f3501ac6d28"), interruptedLabel: tNewUi("newUi.kd0c9665f04ce"), detail };
    case "delegation": {
      const action = providerDetail(item, "Action")?.toLowerCase();
      if (action === "message") return { icon: Users, runningLabel: "Messaging a subagent", completedLabel: "Messaged a subagent", failedLabel: tNewUi("newUi.k1695191804b8"), interruptedLabel: tNewUi("newUi.k0308220cee43"), detail };
      if (action === "resume") return { icon: Users, runningLabel: "Resuming a subagent", completedLabel: "Resumed a subagent", failedLabel: tNewUi("newUi.kc28a63b382c3"), interruptedLabel: tNewUi("newUi.kf263e4702087"), detail };
      if (action === "close") return { icon: Users, runningLabel: "Closing a subagent", completedLabel: "Closed a subagent", failedLabel: tNewUi("newUi.k6bdb15f04ea9"), interruptedLabel: tNewUi("newUi.k2ddd545a1d42"), detail };
      if (action === "wait") return { icon: Users, runningLabel: tNewUi("newUi.k6f824f2d8724"), completedLabel: tNewUi("newUi.k6045c00d68ad"), failedLabel: tNewUi("newUi.k0989af59a6a6"), interruptedLabel: tNewUi("newUi.kea938ec1e800"), detail };
      return { icon: Users, runningLabel: "Starting a subagent", completedLabel: "Started a subagent", failedLabel: tNewUi("newUi.k174da562e84d"), interruptedLabel: tNewUi("newUi.kc20ecab2240b"), detail };
    }
    case "model_identity":
      return item.eventType === "model.route.changed"
        ? { icon: Bot, runningLabel: tNewUi("newUi.k6548f0a329f5"), completedLabel: tNewUi("newUi.k20b44e9956b3"), failedLabel: tNewUi("newUi.k0b114fa9a5f9"), interruptedLabel: tNewUi("newUi.kd3e6ad79cee3"), detail: modelRouteDetail(item) ?? detail }
        : { icon: Bot, runningLabel: tNewUi("newUi.k183a019bc5cf"), completedLabel: tNewUi("newUi.k747ff089067d"), failedLabel: tNewUi("newUi.k6438143fd7ef"), interruptedLabel: tNewUi("newUi.kab3a62d05f80"), detail };
    case "context":
      return { icon: Database, runningLabel: tNewUi("newUi.k67afcd229f27"), completedLabel: tNewUi("newUi.k3ab4e4383fa2"), failedLabel: tNewUi("newUi.kfe784dc10020"), interruptedLabel: tNewUi("newUi.k596578e709f4"), detail };
    case "artifact": {
      const viewed = item.eventType === "artifact.viewed";
      return viewed
        ? { icon: Box, runningLabel: tNewUi("newUi.kb9a13ce2cc9b"), completedLabel: tNewUi("newUi.k0e3de18e7d3f"), failedLabel: tNewUi("newUi.k15eb744ea2f6"), interruptedLabel: tNewUi("newUi.k98ba0907947c"), detail }
        : { icon: Box, runningLabel: tNewUi("newUi.k3b80030d5fa3"), completedLabel: tNewUi("newUi.k0e082eaffc32"), failedLabel: tNewUi("newUi.k2992c24e11dd"), interruptedLabel: tNewUi("newUi.k942db7981bba"), detail };
    }
    case "review": {
      const state = providerDetail(item, "State")?.toLowerCase();
      return state === "exited"
        ? { icon: FileCheck2, runningLabel: tNewUi("newUi.k6313d443ab9f"), completedLabel: tNewUi("newUi.k179f6cd446ec"), failedLabel: tNewUi("newUi.ka7615977a95d"), interruptedLabel: tNewUi("newUi.k38c90437dc45"), detail }
        : { icon: FileCheck2, runningLabel: tNewUi("newUi.k78cd9c798ee0"), completedLabel: tNewUi("newUi.kbd39b94a7bc0"), failedLabel: tNewUi("newUi.ka6ac7669a99b"), interruptedLabel: tNewUi("newUi.k38c90437dc45"), detail };
    }
    case "hook":
    case "safety": {
      const governance = governancePresentation(item)!;
      return {
        icon: governance.icon,
        runningLabel: governance.label,
        completedLabel: governance.label,
        failedLabel: governance.label,
        interruptedLabel: governance.label,
        detail: governance.detail,
        tone: governance.tone,
        note: governance.note,
      };
    }
    case "memory":
      return { icon: BookOpen, runningLabel: tNewUi("newUi.k5de3b4c49d5a"), completedLabel: tNewUi("newUi.k1cb14e05ba43"), failedLabel: tNewUi("newUi.k1e1c97b6b795"), interruptedLabel: tNewUi("newUi.k09bccee50350"), detail };
    case "terminal":
      return { icon: TerminalSquare, runningLabel: tNewUi("newUi.k5ec4a24b65a5"), completedLabel: tNewUi("newUi.ka82acfef674f"), failedLabel: tNewUi("newUi.k894ae1cd9a6a"), interruptedLabel: tNewUi("newUi.kbb214e1d7efe"), detail };
    case "wait": {
      const planned = durationLabel(providerDetail(item, "Planned Duration Ms"));
      const elapsed = durationLabel(providerDetail(item, "Elapsed Duration Ms"));
      return {
        icon: Clock3,
        runningLabel: planned ? tNewUi("upgrade1126C08.activity.wait.waitingFor", { duration: planned }) : tNewUi("newUi.k6e293a8c009e"),
        completedLabel: elapsed ?? planned ? tNewUi("upgrade1126C08.activity.wait.waitedFor", { duration: elapsed ?? planned }) : tNewUi("newUi.k864b0af064bd"),
        failedLabel: tNewUi("newUi.k5b8f59dd9225"),
        interruptedLabel: elapsed ? tNewUi("upgrade1126C08.activity.wait.stoppedAfter", { duration: elapsed }) : tNewUi("newUi.k31f13b8f589e"),
      };
    }
    case "verification": {
      const status = providerDetail(item, "Status");
      return {
        icon: status === "passed" ? CircleCheck : status === "failed" ? CircleX : CircleDashed,
        runningLabel: tNewUi("upgrade1126C08.activity.verification.running"),
        completedLabel: status === "not_run" ? tNewUi("upgrade1126C08.activity.verification.notRun") : tNewUi("upgrade1126C08.activity.verification.passed"),
        failedLabel: tNewUi("upgrade1126C08.activitySummary.checkFailed"),
        interruptedLabel: tNewUi("upgrade1126C08.activity.verification.notRun"),
        detail: item.summary,
      };
    }
    case "provider_notice":
      return { icon: providerNoticeSeverity(item) === "info" ? Info : AlertTriangle, runningLabel: tNewUi("newUi.k72afcaa86714"), completedLabel: tNewUi("newUi.k72afcaa86714"), failedLabel: tNewUi("newUi.k9ade31ecd1b5"), interruptedLabel: tNewUi("newUi.k72afcaa86714"), detail };
  }
}

function workspaceChangePresentation(item: TaskChatWorkspaceChangeItem): TaskChatActivityPresentation {
  const count = item.totals.files || item.files.length;
  const detail = count > 0 ? `${count} ${count === 1 ? "file" : "files"}` : undefined;
  return { icon: FilePenLine, runningLabel: tNewUi("newUi.kd868fdd01755"), completedLabel: tNewUi("newUi.k5d9a85d72cd7"), detail };
}

function workspaceFilePresentation(item: TaskChatWorkspaceFileItem): TaskChatActivityPresentation {
  return {
    icon: FileText,
    runningLabel: "Referencing a file",
    completedLabel: "Referenced a file",
    detail: item.line == null ? item.path : `${item.path}:${item.line}`,
  };
}

function resourcePresentation(item: TaskChatMaterializedResourceItem): TaskChatActivityPresentation {
  return {
    icon: item.resourceKind === "document" ? FileText : PackageCheck,
    runningLabel: "Saving a resource",
    completedLabel: item.resourceKind === "document" ? "Added a document" : "Added a deliverable",
    detail: item.title,
  };
}

export function protocolActivityPresentation(item: TaskChatProtocolItem): TaskChatActivityPresentation | null {
  switch (item.surface) {
    case "provider_activity": return providerActivityPresentation(item);
    case "workspace_change": return workspaceChangePresentation(item);
    case "workspace_file": return workspaceFilePresentation(item);
    case "resource": return resourcePresentation(item);
    case "runtime_request":
    case "run_result":
    case "run_terminal":
      return null;
  }
}

export function protocolActivityIsRunning(item: TaskChatProtocolItem): boolean {
  if (item.surface === "provider_activity") return item.status === "running";
  if (item.surface === "workspace_change") return !item.complete;
  return false;
}

export function protocolActivityLabel(item: TaskChatProtocolItem, presentation: TaskChatActivityPresentation): string {
  if (item.surface !== "provider_activity") {
    return protocolActivityIsRunning(item) ? presentation.runningLabel : presentation.completedLabel;
  }
  if (item.status === "failed") {
    const failed = presentation.failedLabel ?? `${presentation.completedLabel} · failed`;
    return item.retried ? retriedLabel(failed) : failed;
  }
  if (item.status === "interrupted") return presentation.interruptedLabel ?? `${presentation.completedLabel} · interrupted`;
  return item.status === "running" ? presentation.runningLabel : presentation.completedLabel;
}
