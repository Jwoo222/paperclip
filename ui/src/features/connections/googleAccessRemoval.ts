import type { AiSignInRemoval, ManagedGoogleAccessRemoval } from "@paperclipai/shared";
import type { ToastAction, ToastInput, ToastTone } from "../../context/ToastContext";
import { t } from "@/i18n";

export const GOOGLE_THIRD_PARTY_ACCESS_URL = "https://myaccount.google.com/connections";

// Exported as a plain string (callers render it directly), so it is resolved once for the locale chosen at startup.
export const GOOGLE_CONTENT_DELETION_NOTICE: string = t("upgrade1126A11.googleAccess.contentDeletionNotice");

export interface GoogleAccessRemovalNotice {
  body: string;
  tone: ToastTone;
  action?: ToastAction;
}

const openGoogleAccountConnections: ToastAction = {
  get label() { return t("upgrade1126A11.googleAccess.openConnections"); },
  onClick: () => { window.open(GOOGLE_THIRD_PARTY_ACCESS_URL, "_blank", "noopener,noreferrer"); },
};

export function googleAccessRemovalNotice(
  providerAccess: ManagedGoogleAccessRemoval | null | undefined,
  removed: "connection" | "credentials" = "connection",
): GoogleAccessRemovalNotice | null {
  if (providerAccess?.provider !== "google") return null;
  if (providerAccess.result === "ended") {
    return { tone: "success", body: t("upgrade1126A11.googleAccess.ended") };
  }
  if (providerAccess.result === "ended_unconfirmed") {
    return {
      tone: "info",
      body: t("upgrade1126A11.googleAccess.endedUnconfirmed"),
      action: openGoogleAccountConnections,
    };
  }
  if (providerAccess.result === "other_connections_remain") {
    return {
      tone: "success",
      body: t("upgrade1126A11.googleAccess.otherConnectionsRemain"),
    };
  }
  if (providerAccess.result === "retrying") {
    return {
      tone: "info",
      body: t("upgrade1126A11.googleAccess.retrying"),
    };
  }
  return {
    tone: "warn",
    body: removed === "credentials"
      ? t("upgrade1126A11.googleAccess.notEndedCredentials")
      : t("upgrade1126A11.googleAccess.notEndedConnection"),
    action: openGoogleAccountConnections,
  };
}

export function aiSignInRemovalNotice(removal: AiSignInRemoval | null | undefined): GoogleAccessRemovalNotice | null {
  if (removal?.provider !== "google") return null;
  if (removal.savedSignIn === "not_deleted") {
    return { tone: "warn", body: t("upgrade1126A11.googleAccess.signInNotDeleted") };
  }
  const kept = removal.savedSignIn === "kept_shared"
    ? t("upgrade1126A11.googleAccess.signInKeptShared")
    : t("upgrade1126A11.googleAccess.signInDeleted");
  return {
    tone: "info",
    body: `${kept} ${t("upgrade1126A11.googleAccess.signInStaysValid")}`,
    action: openGoogleAccountConnections,
  };
}

export function connectionRemovalToast(input: {
  title: string;
  body: string;
  providerAccess: ManagedGoogleAccessRemoval | null | undefined;
  signInRemoval?: AiSignInRemoval | null;
}): ToastInput {
  const notice = googleAccessRemovalNotice(input.providerAccess) ?? aiSignInRemovalNotice(input.signInRemoval);
  return {
    title: input.title,
    body: notice ? `${input.body} ${notice.body}` : input.body,
    tone: notice?.tone ?? "success",
    ...(notice?.action ? { action: notice.action } : {}),
  };
}

export function googleAccessRetrySummary(type: "google_access_ended" | "google_access_not_ended", details: Record<string, unknown> | null): string {
  if (type === "google_access_ended") return t("upgrade1126A11.googleAccess.retryEnded");
  if (details?.result === "other_connections_remain") return t("upgrade1126A11.googleAccess.retryOtherConnectionsRemain");
  return t("upgrade1126A11.googleAccess.retryGaveUp");
}
