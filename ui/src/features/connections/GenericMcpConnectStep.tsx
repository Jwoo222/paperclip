import { useState, type KeyboardEvent, type ReactNode } from "react";
import { Loader2, Plus, X } from "lucide-react";
import { t } from "@/i18n";
import type { AppDefinition, ConnectToolAppResult } from "@paperclipai/shared";
import { InlineBanner } from "@/components/InlineBanner";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { RadioCard } from "@/components/ui/radio-card";
import { ANALYTICS_NO_CAPTURE_CLASS } from "@/lib/analytics/privacy";
import { redactUrlSecrets } from "@/lib/redact-url-secrets";
import { cn } from "@/lib/utils";
import { AppLogo } from "@/pages/apps/AppLogo";
import { MachineSignInSetup } from "./MachineSignInSetup";
import {
  canSubmitGenericConnect,
  customHeaderError,
  newCustomHeaderRow,
  type CustomHeaderRow,
  type GenericConnectGuidance,
  type GenericMcpAuthMode,
} from "@/pages/apps/generic-mcp-connect";

/**
 * How the server authenticates, in its own terms. Paperclip decides internally
 * which protocol satisfies the choice; none of that belongs on this screen.
 * Ordered by how often an operator needs each one.
 */
const AUTH_OPTIONS: Array<{ mode: GenericMcpAuthMode; title: string; description: string }> = [
  {
    mode: "auto",
    get title() { return t("upgrade1126A11.genericMcp.authOptions.auto.title"); },
    get description() { return t("upgrade1126A11.genericMcp.authOptions.auto.description"); },
  },
  {
    mode: "bearer",
    get title() { return t("newUi.k9c4795310ee0"); },
    get description() { return t("upgrade1126A11.genericMcp.authOptions.bearer.description"); },
  },
  {
    mode: "oauth",
    get title() { return t("newUi.k5db278ec4eec"); },
    get description() { return t("upgrade1126A11.genericMcp.authOptions.oauth.description"); },
  },
  {
    mode: "custom_headers",
    get title() { return t("newUi.k34cb675c3694"); },
    get description() { return t("upgrade1126A11.genericMcp.authOptions.customHeaders.description"); },
  },
  {
    mode: "none",
    get title() { return t("upgrade2610Apps.setupFlow.summary.noSignInNeeded"); },
    get description() { return t("upgrade1126A11.genericMcp.authOptions.none.description"); },
  },
];

/** The resolved sign-in choice, stated in one line beside its Change control. */
export function genericMcpAuthSummary(input: {
  authMode: GenericMcpAuthMode;
  headers: CustomHeaderRow[];
  oauthClientId: string;
}): string {
  switch (input.authMode) {
    case "none":
      return t("upgrade1126A11.genericMcp.summary.none");
    case "bearer":
      return t("upgrade1126A11.genericMcp.summary.bearer");
    case "custom_headers": {
      const count = input.headers.filter((row) => row.name.trim() && row.value.trim()).length;
      return count === 0
        ? t("upgrade1126A11.genericMcp.summary.customHeaders")
        : t(count === 1 ? "upgrade1126A11.genericMcp.summary.customHeadersOne" : "upgrade1126A11.genericMcp.summary.customHeadersMany", { count });
    }
    case "oauth":
      return input.oauthClientId.trim()
        ? t("upgrade1126A11.genericMcp.summary.oauthOwnClient")
        : t("upgrade1126A11.genericMcp.summary.oauth");
    default:
      return t("upgrade1126A11.genericMcp.summary.auto");
  }
}

/**
 * The connect screen for an unknown remote MCP server.
 *
 * The address alone is the whole default path. How the server signs in is a
 * stated default with a Change control, in the same shape as the access line
 * below it, so the screen reads as two resolved answers and one action. Each
 * sign-in option keeps its own fields directly beneath it.
 *
 * The operator picks how the server signs in, never which protocol Paperclip
 * uses to satisfy it, so no protocol jargon appears here. The header keeps the
 * endpoint host and its "Unverified server" label visible the whole way
 * through, so the operator can always see whose server agents will call.
 */
export function GenericMcpConnectStep({
  link,
  name,
  needsKey,
  keyValue,
  onKeyChange,
  authMode,
  onAuthModeChange,
  headers,
  onHeadersChange,
  oauthClientId,
  onOAuthClientIdChange,
  oauthClientSecret,
  onOAuthClientSecretChange,
  advancedOpen,
  onAdvancedOpenChange,
  guidance,
  matchedEntry,
  onUseMatchedEntry,
  submitting,
  defaults,
  onBack,
  onConnect,
  machineSignIn,
}: {
  link: string;
  name: string;
  /** Set by the server's probe after a credential challenge, never guessed. */
  needsKey: boolean;
  keyValue: string;
  onKeyChange: (next: string) => void;
  authMode: GenericMcpAuthMode;
  onAuthModeChange: (next: GenericMcpAuthMode) => void;
  headers: CustomHeaderRow[];
  onHeadersChange: (next: CustomHeaderRow[]) => void;
  oauthClientId: string;
  onOAuthClientIdChange: (next: string) => void;
  oauthClientSecret: string;
  onOAuthClientSecretChange: (next: string) => void;
  advancedOpen: boolean;
  onAdvancedOpenChange: (next: boolean) => void;
  guidance: GenericConnectGuidance | null;
  /** A curated app whose endpoint matches, offered as a convenience only. */
  matchedEntry?: AppDefinition | null;
  onUseMatchedEntry?: () => void;
  submitting: boolean;
  /** The stated access default and its Change disclosure. */
  defaults?: ReactNode;
  onBack: () => void;
  onConnect: () => void;
  /** Offered only for organization connections: personal connections sign in as the person. */
  machineSignIn?: { companyId: string; applicationId?: string | null; onConnected: (result: ConnectToolAppResult) => void } | null;
}) {
  const [clientFieldsOpen, setClientFieldsOpen] = useState(false);
  // Machine sign-in runs its own setup and test, so it is a choice beside the modes, not one of them.
  const [machineSelected, setMachineSelected] = useState(false);
  const machine = Boolean(machineSelected && machineSignIn);
  const headerError = authMode === "custom_headers" ? customHeaderError(headers) : null;
  const canSubmit = canSubmitGenericConnect({
    link,
    name,
    authMode,
    needsKey,
    keyValue,
    headers,
    oauthClientId,
    oauthClientSecret,
  });
  const displayedLink = matchedEntry?.slug === "zapier" ? redactUrlSecrets(link) : link;
  const probedKey = authMode === "auto" && needsKey;
  // Stay open while the chosen option still needs something typed into it, so
  // a disabled primary action always has its reason on screen.
  const choiceNeedsInput = (authMode === "bearer" || authMode === "custom_headers") && !canSubmit;
  const expanded = advancedOpen || choiceNeedsInput || machine;
  const showClientFields = clientFieldsOpen
    || oauthClientId.trim().length > 0
    || oauthClientSecret.trim().length > 0
    || guidance?.focus === "credentials";

  const updateHeader = (id: string, patch: Partial<CustomHeaderRow>) => {
    onHeadersChange(headers.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const moveSelection = (event: KeyboardEvent<HTMLDivElement>) => {
    // Arrow keys inside an option's own fields belong to that field.
    if ((event.target as HTMLElement).getAttribute("role") !== "radio") return;
    // Only this group's own options: a nested choice (machine sign-in's) handles its own keys.
    if ((event.target as HTMLElement).closest('[role="radiogroup"]') !== event.currentTarget) return;
    const step = event.key === "ArrowDown" || event.key === "ArrowRight"
      ? 1
      : event.key === "ArrowUp" || event.key === "ArrowLeft"
        ? -1
        : 0;
    if (step === 0) return;
    event.preventDefault();
    const count = AUTH_OPTIONS.length + (machineSignIn ? 1 : 0);
    const index = machine ? AUTH_OPTIONS.length : AUTH_OPTIONS.findIndex((option) => option.mode === authMode);
    const next = (index + step + count) % count;
    if (next === AUTH_OPTIONS.length) setMachineSelected(true);
    else {
      setMachineSelected(false);
      onAuthModeChange(AUTH_OPTIONS[next]!.mode);
    }
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
  };

  const keyField = (label: string | null) => (
    <div>
      {label ? (
        <label className="text-sm font-medium text-foreground" htmlFor="generic-mcp-key">{label}</label>
      ) : null}
      <Input
        id="generic-mcp-key"
        type="password"
        autoComplete="off"
        aria-label={label ? undefined : t("newUi.k9c4795310ee0")}
        value={keyValue}
        onChange={(event) => onKeyChange(event.target.value)}
        placeholder={t("upgrade1126A11.genericMcp.keyPlaceholder")}
        className={label ? "mt-2 h-11 font-mono" : "h-11 font-mono"}
      />
      <p className="mt-2 text-xs text-muted-foreground">
        {t("upgrade1126A11.genericMcp.keyHint")}
      </p>
    </div>
  );

  const optionFields = (mode: GenericMcpAuthMode): ReactNode => {
    if (mode === "bearer") return keyField(null);
    if (mode === "custom_headers") {
      return (
        <div className="space-y-2">
          {headers.map((row) => (
            <div key={row.id} className="flex items-center gap-2">
              <Input
                value={row.name}
                onChange={(event) => updateHeader(row.id, { name: event.target.value })}
                placeholder={t("newUi.kc1dcc8fb31f6")}
                aria-label={t("newUi.kc1dcc8fb31f6")}
                autoComplete="off"
                spellCheck={false}
                className="h-10 font-mono"
              />
              <Input
                type="password"
                autoComplete="off"
                value={row.value}
                onChange={(event) => updateHeader(row.id, { value: event.target.value })}
                placeholder={t("newUi.k8e37953d23da")}
                aria-label={row.name.trim() ? t("upgrade1126A11.genericMcp.valueFor", { name: row.name.trim() }) : t("newUi.kf9a9058c0c22")}
                className="h-10 font-mono"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0 text-muted-foreground"
                aria-label={row.name.trim() ? t("upgrade1126A11.genericMcp.removeNamed", { name: row.name.trim() }) : t("upgrade1126A11.genericMcp.removeHeader")}
                onClick={() => onHeadersChange(headers.filter((candidate) => candidate.id !== row.id))}
                disabled={headers.length === 1}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="-ml-2.5"
              onClick={() => onHeadersChange([...headers, newCustomHeaderRow()])}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t("newUi.k1192c90dd497")}
            </Button>
            <p className="text-xs text-muted-foreground">{t("upgrade1126A11.genericMcp.headerSecretsNote")}</p>
          </div>
          {headerError ? <p role="alert" className="text-xs text-destructive">{headerError}</p> : null}
        </div>
      );
    }
    if (mode === "oauth") {
      if (!showClientFields) {
        return (
          <Button
            type="button"
            variant="link"
            className="h-auto p-0 text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
            onClick={() => setClientFieldsOpen(true)}
          >
            {t("upgrade1126A11.genericMcp.useOwnClientId")}
          </Button>
        );
      }
      return (
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground">
            {t("upgrade1126A11.genericMcp.ownClientHint")}
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-sm font-medium text-foreground" htmlFor="generic-mcp-client-id">
                {t("newUi.k8726db013948")}
              </label>
              <Input
                id="generic-mcp-client-id"
                value={oauthClientId}
                onChange={(event) => onOAuthClientIdChange(event.target.value)}
                autoComplete="off"
                spellCheck={false}
                placeholder={t("environmentsExtra.optional")}
                className="mt-2 h-10 font-mono"
              />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground" htmlFor="generic-mcp-client-secret">
                {t("upgrade1126A11.genericMcp.clientSecret")}
              </label>
              <Input
                id="generic-mcp-client-secret"
                type="password"
                autoComplete="off"
                value={oauthClientSecret}
                onChange={(event) => onOAuthClientSecretChange(event.target.value)}
                placeholder={t("environmentsExtra.optional")}
                className="mt-2 h-10 font-mono"
              />
            </div>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="mx-auto max-w-xl">
      <div className="flex flex-col gap-6">
        <p className={cn("min-w-0 truncate font-mono text-sm text-muted-foreground", ANALYTICS_NO_CAPTURE_CLASS)} title={displayedLink}>{displayedLink}</p>

        {matchedEntry && onUseMatchedEntry ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 px-3 py-2">
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <AppLogo name={matchedEntry.name} logoUrl={matchedEntry.branding.logoUrl} darkLogoUrl={matchedEntry.branding.darkLogoUrl} size={24} />
              <span className="truncate">{t("upgrade1126A11.genericMcp.guidedSetup", { name: matchedEntry.name })}</span>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={onUseMatchedEntry}>
              {t("upgrade1126A11.genericMcp.useEntry", { name: matchedEntry.name })}
            </Button>
          </div>
        ) : null}

        {guidance ? (
          <InlineBanner tone="warning" title={guidance.title}>
            {guidance.body}
          </InlineBanner>
        ) : null}

        {probedKey ? keyField(t("appsConnect.connection.appKey")) : null}
      </div>

      <Collapsible
        open={expanded}
        onOpenChange={onAdvancedOpenChange}
        className="mt-6 rounded-lg border border-border bg-muted/30 px-4 py-3"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p className="text-sm text-muted-foreground">
            {expanded ? t("upgrade1126A11.genericMcp.howSignIn") : genericMcpAuthSummary({ authMode, headers, oauthClientId })}
          </p>
          <CollapsibleTrigger asChild>
            <Button
              type="button"
              variant="link"
              className="h-auto p-0 text-xs font-semibold underline underline-offset-2"
              disabled={submitting || choiceNeedsInput || machine}
              data-testid="generic-mcp-sign-in-toggle"
            >
              {expanded ? t("appsConnect.common.done") : t("appDetail.actions.change")}
            </Button>
          </CollapsibleTrigger>
        </div>
        <CollapsibleContent>
          <div
            role="radiogroup"
            aria-label={t("upgrade1126A11.genericMcp.signInGroupLabel")}
            className="mt-3 grid gap-2 pb-1"
            onKeyDown={moveSelection}
          >
            {AUTH_OPTIONS.map((option) => {
              const selected = !machine && option.mode === authMode;
              const fields = selected ? optionFields(option.mode) : null;
              return (
                <div key={option.mode}>
                  <RadioCard
                    selected={selected}
                    title={option.title}
                    description={option.description}
                    tabIndex={selected ? 0 : -1}
                    disabled={submitting}
                    className="bg-background"
                    onClick={() => {
                      setMachineSelected(false);
                      onAuthModeChange(option.mode);
                    }}
                  />
                  {fields ? <div className="px-4 pb-2 pt-3">{fields}</div> : null}
                </div>
              );
            })}
            {machineSignIn ? (
              <div>
                <RadioCard
                  selected={machine}
                  title={t("upgrade1126A11.genericMcp.machineTitle")}
                  description={t("upgrade1126A11.genericMcp.machineDescription")}
                  tabIndex={machine ? 0 : -1}
                  disabled={submitting}
                  className="bg-background"
                  onClick={() => setMachineSelected(true)}
                />
                {machine ? (
                  <div className="px-4 pb-2 pt-3">
                    <MachineSignInSetup
                      companyId={machineSignIn.companyId}
                      applicationId={machineSignIn.applicationId}
                      link={link}
                      name={name}
                      onBack={onBack}
                      onConnected={machineSignIn.onConnected}
                      beforeFooter={defaults}
                    />
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </CollapsibleContent>
      </Collapsible>

      {/* Machine sign-in owns its footer (Test connection, not Check link) and shows the access line above it. */}
      {machine ? null : (
        <>
          {defaults}

          <div className="mt-8 flex items-center justify-between">
            <Button variant="ghost" onClick={onBack} disabled={submitting}>
              {t("appsConnect.common.back")}
            </Button>
            <Button onClick={onConnect} disabled={submitting || !canSubmit || Boolean(headerError)}>
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {submitting ? t("appsConnect.common.checking") : t("appsConnect.common.checkLink")}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
