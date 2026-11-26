import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Network, Monitor } from "lucide-react";
import {
  aiConnectionCatalogSlug,
  aiProviderRoutingSchema,
  createAiConnectionSchema,
  type AiProvider,
  type AiProviderRouting,
  type AiConnectionBinding,
  type AiManagedConnectionSummary,
} from "@paperclipai/shared";
import { aiConnectionsApi } from "@/api/ai-connections";
import { agentsApi } from "@/api/agents";
import { describeError } from "@/api/errors";
import { QueryErrorState, useQueryView } from "@/components/QueryView";
import { ConnectionChoiceList } from "@/features/connections/ConnectionChoiceList";
import { ConnectionAccessDefaults, connectionDefaultSummarySentence } from "@/features/connections/ConnectionSetupFlow";
import { AppLogo } from "@/pages/apps/AppLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AiConnectionCredentialStep } from "./AiConnectionCredentialStep";
import { t } from "@/i18n";
import { ANALYTICS_MASK_CLASS } from "@/lib/analytics/privacy";
import { cn } from "@/lib/utils";

const providers = [
  {
    id: "openai",
    name: "OpenAI",
    descriptionKey: "upgrade1029NewComponents.aiProviderSetup.openaiDescription",
  },
  {
    id: "anthropic",
    name: "Anthropic",
    descriptionKey: "upgrade1029NewComponents.aiProviderSetup.anthropicDescription",
  },
  { id: "google", name: "Antigravity", descriptionKey: "upgrade1126C06.aiProviderSetup.antigravityDescription" },
  { id: "xai", name: "xAI", descriptionKey: "upgrade1029NewComponents.aiProviderSetup.xaiDescription" },
  {
    id: "openrouter",
    name: "OpenRouter",
    descriptionKey: "upgrade1029NewComponents.aiProviderSetup.openrouterDescription",
    advanced: true,
  },
  {
    id: "bedrock",
    name: "Amazon Bedrock",
    descriptionKey: "upgrade1029NewComponents.aiProviderSetup.bedrockDescription",
    advanced: true,
  },
  {
    id: "gateway",
    name: "Custom gateway",
    descriptionKey: "upgrade1029NewComponents.aiProviderSetup.gatewayDescription",
    advanced: true,
  },
  {
    id: "local",
    name: "Local endpoint",
    descriptionKey: "upgrade1029NewComponents.aiProviderSetup.localDescription",
    advanced: true,
  },
] as const;
type ProviderChoice = (typeof providers)[number]["id"] | "github";

export function AiProviderSetup({
  companyId,
  agentId,
  environmentId,
  initialProvider,
  initialProtocol,
  providerLabel,
  advancedOnly = false,
  hideCancel = false,
  hideProviderHeading = false,
  submitLabel,
  reconnect,
  onCancel,
  onComplete,
}: {
  companyId: string;
  agentId?: string;
  environmentId?: string;
  initialProvider?: ProviderChoice;
  initialProtocol?: AiProviderRouting["protocol"];
  providerLabel?: string;
  advancedOnly?: boolean;
  hideCancel?: boolean;
  hideProviderHeading?: boolean;
  submitLabel?: string;
  reconnect?: AiManagedConnectionSummary;
  onCancel: () => void;
  onComplete: (
    binding: Exclude<AiConnectionBinding, { mode: "responsible_user" }>,
  ) => void;
}) {
  const [provider, setProvider] = useState<ProviderChoice | undefined>(
    reconnect
      ? reconnect.routing?.kind === "gateway" ||
        reconnect.routing?.kind === "local" ||
        reconnect.routing?.kind === "bedrock"
        ? reconnect.routing.kind
        : reconnect.provider
      : initialProvider,
  );
  const [step, setStep] = useState(
    reconnect || initialProvider ? "connect" : "provider",
  );
  const [ownershipChoice, setOwnership] = useState<"personal" | "shared">();
  const [allAgentsChoice, setAllAgents] = useState<boolean>();
  const [agentIds, setAgentIds] = useState(new Set(agentId ? [agentId] : []));
  const [protocol, setProtocol] = useState<AiProviderRouting["protocol"]>(
    reconnect?.routing?.protocol ?? initialProtocol ?? "responses",
  );
  const [auth, setAuth] = useState<AiProviderRouting["auth"]>(
    reconnect?.routing?.auth ?? "bearer",
  );
  const [baseUrl, setBaseUrl] = useState(reconnect?.routing?.baseUrl ?? "");
  const [region, setRegion] = useState(
    reconnect?.routing?.region ?? "us-east-1",
  );
  const [models, setModels] = useState(
    reconnect?.routing?.models.map((m) => m.id).join(", ") ?? "",
  );
  const [apiKey, setApiKey] = useState("");
  const client = useQueryClient();
  const accounts = useQuery({
    queryKey: ["ai-connections", companyId, agentId],
    queryFn: () => aiConnectionsApi.list(companyId, agentId),
  });
  const accountsView = useQueryView(accounts);
  const canManageConnections = accounts.data?.canManageConnections ?? false;
  const ownership = reconnect?.ownership ?? ownershipChoice ?? (!agentId && canManageConnections ? "shared" : "personal");
  const allAgents = allAgentsChoice ?? (!agentId && canManageConnections);
  const agents = useQuery({
    queryKey: ["agents", companyId, "provider-access"],
    queryFn: () => agentsApi.list(companyId),
  });
  const agentsView = useQueryView(agents);
  const label = providerLabel ?? providers.find((p) => p.id === provider)?.name ?? (provider === "github" ? "GitHub Copilot" : "provider");
  const displayLabel = providerLabel ?? (provider === "gateway" ? t("upgrade1029NewComponents.aiProviderSetup.gatewayName") : provider === "local" ? t("upgrade1029NewComponents.aiProviderSetup.localName") : label);
  const advanced = reconnect ? Boolean(reconnect.routing) : ["openrouter", "bedrock", "gateway", "local"].includes(provider ?? "");
  const nativeProvider: AiProvider =
    provider === "bedrock"
      ? "anthropic"
      : provider === "gateway" || provider === "local"
        ? protocol === "messages"
          ? "anthropic"
          : "openai"
        : (provider ?? "openai");
  const name =
    reconnect?.name ??
    `${ownership === "personal" ? "My" : "Company"} ${
      provider === "gateway" && baseUrl
        ? (() => {
            try {
              return new URL(baseUrl).hostname;
            } catch {
              return label;
            }
          })()
        : label
    }`;
  const complete = (result: {
    connectionId: string;
    grantId: string;
    method?: "api_key" | "subscription";
  }) => {
    void client.invalidateQueries({ queryKey: ["ai-connections", companyId] });
    void client.invalidateQueries({ queryKey: ["tools"] });
    onComplete({
      provider: nativeProvider,
      method: result.method ?? "api_key",
      mode: ownership === "shared" ? "shared" : "delegated",
      ...result,
    });
  };
  const save = useMutation({
    mutationFn: () => {
      const routing =
        reconnect?.routing ??
        aiProviderRoutingSchema.parse({
          kind: provider,
          protocol: provider === "bedrock" ? "bedrock" : protocol,
          auth: provider === "openrouter" ? "bearer" : auth,
          ...(provider === "bedrock"
            ? { region }
            : provider === "gateway" || provider === "local"
              ? { baseUrl }
              : {}),
          models: models
            .split(",")
            .map((id) => id.trim())
            .filter(Boolean)
            .map((id) => ({ id })),
        });
      return aiConnectionsApi.create(
        companyId,
        createAiConnectionSchema.parse({
          provider: nativeProvider,
          method: "api_key",
          name,
          ownership,
          allAgents,
          agentIds: [...agentIds],
          connectionId: reconnect?.id,
          routing,
          ...(auth !== "none" ? { apiKey } : {}),
        }),
      );
    },
    onSuccess: complete,
    onSettled: () => {
      setApiKey("");
    },
  });
  const choices = (advancedOnly: boolean) => (
    <ConnectionChoiceList
      choices={providers
        .filter((p) => Boolean("advanced" in p && p.advanced) === advancedOnly)
        .map((p) => ({
          ...p,
          name: p.id === "gateway" ? t("upgrade1029NewComponents.aiProviderSetup.gatewayName") : p.id === "local" ? t("upgrade1029NewComponents.aiProviderSetup.localName") : p.name,
          description: t(p.descriptionKey),
          icon:
            p.id === "gateway" || p.id === "local" ? (
              <span className="flex size-9 items-center justify-center rounded-lg bg-muted">
                {p.id === "gateway" ? (
                  <Network className="size-5" />
                ) : (
                  <Monitor className="size-5" />
                )}
              </span>
            ) : (
              <AppLogo name={p.name} brandKey={aiConnectionCatalogSlug(p.id)} />
            ),
        }))}
      onSelect={(id) => {
        setProvider(id as ProviderChoice);
        setStep("connect");
        setApiKey("");
        setAuth("bearer");
        save.reset();
      }}
    />
  );
  const modelSettings = (
    <label className="block space-y-2 text-xs text-muted-foreground">
      {t("upgrade1029NewComponents.aiProviderSetup.modelIdsCommaSeparated")}
      <Input
        aria-label={t("upgrade1029NewComponents.aiProviderSetup.modelIds")}
        value={models}
        onChange={(e) => setModels(e.target.value)}
        disabled={Boolean(reconnect)}
      />
      <span className="block">
        {t("upgrade1029NewComponents.aiProviderSetup.modelIdHint")}
      </span>
    </label>
  );
  const accessDefaults = !reconnect ? (
    <ConnectionAccessDefaults
      companyId={companyId}
      extra={advanced ? modelSettings : undefined}
      agents={agents.data ?? []}
      sentence={connectionDefaultSummarySentence({ grantKind: ownership === "shared" ? "organization" : "user", authKind: auth === "none" ? "none" : "api_key", installChoice: allAgents ? "all" : "specific", installCount: agentIds.size })}
      capabilities={{ canCreateOrganizationGrant: canManageConnections, canSetCompanyInstall: canManageConnections }}
      authKind={auth === "none" ? "none" : "api_key"}
      grantKind={ownership === "shared" ? "organization" : "user"}
      grantKinds={["user", "organization"]}
      setGrantKind={kind => setOwnership(kind === "organization" ? "shared" : "personal")}
      installChoice={allAgents ? "all" : "specific"}
      setInstallChoice={choice => setAllAgents(choice === "all")}
      installAgentIds={agentIds}
      setInstallAgentIds={setAgentIds}
      disabled={save.isPending}
      notice={!canManageConnections ? [t("upgrade1029NewComponents.aiProviderSetup.managerOnlyNotice")] : undefined}
    />
  ) : undefined;
  const cancel = () => reconnect || initialProvider ? onCancel() : setStep("provider");
  if (!reconnect && (accounts.isPending || accountsView.kind === "reconnecting")) return <p role="status">{t("upgrade1029NewComponents.aiProviderSetup.loadingPermissions")}</p>;
  if (!reconnect && accountsView.kind === "error") return <QueryErrorState error={accounts.error} action={t("upgrade1126C06.actions.loadConnectionPermissions")} onRetry={accountsView.retry} retrying={accountsView.isFetching} />;
  return (
    <div className="mx-auto w-full max-w-2xl space-y-6" onSubmit={(event) => event.stopPropagation()}>
      {!(step === "provider" && hideProviderHeading) && (
        <div className="space-y-2">
          <h2 className="text-xl font-semibold">
            {step === "provider"
              ? t("upgrade1029NewComponents.aiProviderSetup.connectModelProvider")
              : reconnect ? t("upgrade1029NewComponents.aiProviderSetup.reconnectProvider", { provider: displayLabel }) : t("upgrade1029NewComponents.aiProviderSetup.connectProvider", { provider: displayLabel })}
          </h2>
        </div>
      )}
      {agentsView.kind === "error" && <QueryErrorState size="inline" error={agents.error} action={t("upgrade1126C06.actions.loadAgents")} onRetry={agentsView.retry} retrying={agentsView.isFetching} />}
      {step === "provider" ? (
        <>
          {advancedOnly ? choices(true) : <>
          {choices(false)}
          <details>
            <summary className="cursor-pointer text-sm text-muted-foreground">
              {t("upgrade1029NewComponents.aiProviderSetup.advancedProviders")}
            </summary>
            <div className="pt-4">{choices(true)}</div>
          </details>
          </>}
          {!hideCancel && (
            <Button type="button" variant="ghost" onClick={onCancel}>
              {t("adapterImport.skillsReview.cancel")}
            </Button>
          )}
        </>
      ) : !advanced ? (
        <AiConnectionCredentialStep
          companyId={companyId}
          provider={nativeProvider}
          connectionId={reconnect?.id}
          initialMethod={reconnect?.method}
          fixedMethod={Boolean(reconnect)}
          name={name}
          hideName
          ownership={ownership}
          allAgents={allAgents}
          agentIds={[...agentIds]}
          environmentId={environmentId}
          onCancel={cancel}
          defaults={accessDefaults}
          disabled={!reconnect && ownership === "shared" && !allAgents && agentIds.size === 0}
          onComplete={complete}
        />
      ) : (
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          {(provider === "gateway" || provider === "local") && (
            <>
              <label className="block space-y-2 text-xs text-muted-foreground">
                {t("upgrade1029NewComponents.aiProviderSetup.providerUrl")}
                <Input
                  aria-label={t("upgrade1029NewComponents.aiProviderSetup.providerUrl")}
                  placeholder={
                    provider === "local"
                      ? "http://localhost:11434/v1"
                      : "https://gateway.example.com/v1"
                  }
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  disabled={Boolean(reconnect)}
                />
              </label>
              <label className="block space-y-2 text-xs text-muted-foreground">
                {t("upgrade1029NewComponents.aiProviderSetup.apiFormat")}
                <Select
                  value={protocol}
                  onValueChange={(v) => {
                    setProtocol(v as typeof protocol);
                    if (v !== "messages" && auth === "api_key")
                      setAuth("bearer");
                  }}
                  disabled={Boolean(reconnect) || Boolean(initialProtocol)}
                >
                  <SelectTrigger aria-label={t("upgrade1029NewComponents.aiProviderSetup.apiFormat")} className={cn("w-full", ANALYTICS_MASK_CLASS)}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className={ANALYTICS_MASK_CLASS}>
                    <SelectItem value="responses">
                      OpenAI Responses · Codex
                    </SelectItem>
                    <SelectItem value="messages">
                      Anthropic Messages · Claude
                    </SelectItem>
                    <SelectItem value="chat">
                      Chat Completions · OpenCode, Hermes
                    </SelectItem>
                  </SelectContent>
                </Select>
              </label>
            </>
          )}
          {provider === "bedrock" && (
            <label className="block space-y-2 text-xs text-muted-foreground">
              {t("secretsResidual.awsRegion")}
              <Input
                aria-label={t("secretsResidual.awsRegion")}
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                disabled={Boolean(reconnect)}
              />
            </label>
          )}
          {provider !== "openrouter" && (
            <label className="block space-y-2 text-xs text-muted-foreground">
              {t("newUi.k66880d2d8216")}
              <Select
                value={auth}
                onValueChange={(v) => setAuth(v as typeof auth)}
                disabled={Boolean(reconnect)}
              >
                <SelectTrigger aria-label={t("newUi.k66880d2d8216")} className={cn("w-full", ANALYTICS_MASK_CLASS)}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className={ANALYTICS_MASK_CLASS}>
                  <SelectItem value="bearer">
                    {provider === "bedrock"
                      ? t("upgrade1029NewComponents.aiProviderSetup.bedrockApiKey")
                      : t("newUi.kb22ac30e61f6")}
                  </SelectItem>
                  {provider !== "bedrock" && (
                    <>
                      {protocol === "messages" && (
                        <SelectItem value="api_key">
                          {t("upgrade1029NewComponents.aiProviderSetup.apiKeyHeader")}
                        </SelectItem>
                      )}
                      <SelectItem value="none">{t("upgrade1029NewComponents.aiProviderSetup.noAuthentication")}</SelectItem>
                    </>
                  )}
                </SelectContent>
              </Select>
            </label>
          )}
          {
            auth !== "none" && (
              <label className="block space-y-2 text-xs text-muted-foreground">
                {t("newUi.k16f0ee47f993")}
                <Input
                  aria-label={t("newUi.k16f0ee47f993")}
                  type="password"
                  autoComplete="new-password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                />
              </label>
            )
          }
          {reconnect && <details><summary className="cursor-pointer text-sm text-muted-foreground">{t("upgrade1029NewComponents.aiProviderSetup.modelSettings")}</summary>{modelSettings}</details>}
          <p className="text-xs text-muted-foreground">
            {t("upgrade1029NewComponents.aiProviderSetup.testAfterConnecting")}
          </p>
          {save.error && (
            <p role="alert" className="text-sm text-destructive">
              {save.error instanceof Error && save.error.name === "ZodError"
                ? t("upgrade1029NewComponents.aiProviderSetup.checkFields")
                : describeError(save.error).body}
            </p>
          )}
          {accessDefaults}
          <div className="flex items-center justify-between gap-3">
            <Button
              type="button"
              variant="ghost"
              onClick={cancel}
              disabled={save.isPending}
            >
              {t("appsConnect.common.back")}
            </Button>
            <Button
              type="submit"
              disabled={
                save.isPending || accounts.isPending || accountsView.kind === "reconnecting" || accountsView.kind === "error" ||
                (!reconnect && ownership === "shared" && !allAgents && agentIds.size === 0) ||
                (auth !== "none" && !apiKey.trim())
              }
            >
              {save.isPending
                ? submitLabel ? t("agentManagement.actions.saving") : t("upgrade2610Apps.credentialStep.connecting")
                : reconnect
                  ? t("appDetail.actions.reconnect")
                  : submitLabel ?? t("appsConnect.common.connect")}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
