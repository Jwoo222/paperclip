import type { AgentConfigurationDocument } from "@paperclipai/shared";
import { chatEndpointsApi } from "../../api/chatEndpoints";
import { t } from "@/i18n";
import { equal, type AgentConfigurationSnapshot } from "./load";
import { requireItem, requireExplicitFields, unique, type AddConfigurationStep } from "./steps";

export function planChannelChanges(snapshot: AgentConfigurationSnapshot, document: AgentConfigurationDocument, add: AddConfigurationStep) {
  const { id: agentId, companyId } = snapshot.agent;
  const before = snapshot.document.spec.channels!;
  const next = document.spec.channels;
  if (next) {
    unique(next.map(row => row.id), "channels");
    for (const row of next) {
      const previous = requireItem(before, channel => channel.id === row.id, t("upgrade1126A12.agentConfig.items.channel", { id: row.id }));
      if (row.provider !== previous.provider) throw new Error(t("upgrade1126A12.agentConfig.channels.providerImmutable"));
      unique(row.resources.map(resource => resource.id), `channels.${row.id}.resources`);
      for (const resource of row.resources) {
        const existing = requireItem(previous.resources, value => value.id === resource.id, t("upgrade1126A12.agentConfig.items.channelResource", { id: resource.id }));
        requireExplicitFields(existing, resource, `channels.${row.id}.resources.${resource.id}`);
      }
      if (!equal(previous.settings, row.settings)) {
        requireExplicitFields(previous.settings, row.settings, `channels.${row.id}.settings`);
        const changes = Object.fromEntries(Object.entries(row.settings).filter(([key, value]) =>
          !equal(value, previous.settings[key as keyof typeof previous.settings])));
        add(t("upgrade1126A12.agentConfig.channels.stepSettings", { id: row.id }), () => chatEndpointsApi.update(row.id, changes));
      }
      const resources = previous.resources.map(resource => row.resources.find(value => value.id === resource.id) ?? { ...resource, enabled: false });
      if (!equal(previous.resources, resources)) {
        add(t("upgrade1126A12.agentConfig.channels.stepResources", { id: row.id }), () => chatEndpointsApi.updateResources(row.id, resources));
      }
    }
    for (const previous of before) if (!next.some(row => row.id === previous.id)) {
      add(t("upgrade1126A12.agentConfig.channels.stepRemove", { id: previous.id }), () => chatEndpointsApi.setup(previous.id, { action: "remove" }));
    }
  }
  const operations = document.spec.channelOperations;
  if (!operations) return;
  unique(operations.setup.map(row => row.id), "channelOperations.setup");
  for (const input of operations.create) add(t("upgrade1126A12.agentConfig.channels.stepCreate", { provider: input.provider }), () => chatEndpointsApi.create(companyId, { ...input, assignedAgentId: agentId }));
  for (const operation of operations.setup) {
    const previous = requireItem(before, channel => channel.id === operation.id, t("upgrade1126A12.agentConfig.items.channel", { id: operation.id }));
    if (operation.input.action === "remove" && next && !equal(next.find(row => row.id === operation.id), previous)) throw new Error(t("upgrade1126A12.agentConfig.channels.editedAndRemoved", { id: operation.id }));
    if (next && !next.some(row => row.id === operation.id)) throw new Error(t("upgrade1126A12.agentConfig.channels.removedAndConfigured", { id: operation.id }));
    add(t("upgrade1126A12.agentConfig.channels.stepSetup", { action: operation.input.action, id: operation.id }), () => chatEndpointsApi.setup(operation.id, operation.input));
  }
  unique(operations.revokeIdentityLinks.map(row => `${row.endpointId}/${row.principalId}`), "channelOperations.revokeIdentityLinks");
  for (const operation of operations.revokeIdentityLinks) {
    if ((next && !next.some(row => row.id === operation.endpointId)) || operations.setup.some(row => row.id === operation.endpointId && row.input.action === "remove")) throw new Error(t("upgrade1126A12.agentConfig.channels.removedAndIdentities", { id: operation.endpointId }));
    const channel = requireItem(snapshot.channels, row => row.detail.id === operation.endpointId, t("upgrade1126A12.agentConfig.items.channel", { id: operation.endpointId }));
    requireItem(channel.principals, row => row.principalId === operation.principalId, t("upgrade1126A12.agentConfig.items.identity", { id: operation.principalId }));
    add(t("upgrade1126A12.agentConfig.channels.stepRevokeIdentity", { id: operation.principalId }), () => chatEndpointsApi.revokeLink(operation.endpointId, operation.principalId));
  }
}
