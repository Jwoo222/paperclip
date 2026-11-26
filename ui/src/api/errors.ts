/**
 * Shared error classification and user-facing copy.
 *
 * Every surface that reacts to a failed request asks two questions: "is this a
 * blip that will fix itself?" and "what do I tell the user?". This module is
 * the single answer to both, so retry policy, the connectivity banner, toasts,
 * and inline errors agree with each other.
 *
 * Classification is structural on purpose: it reads `status`, `code`, `body`,
 * and `name` instead of importing `ApiError`/`ApiUnavailableError`, so the API
 * client can depend on this module without an import cycle, and errors thrown
 * by hand-rolled fetches (health, uploads) classify the same way.
 */

import { CancelledError } from "@tanstack/react-query";
import { t } from "@/i18n";

export type ErrorKind =
  | "transient"
  | "auth"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "invalid"
  | "aborted"
  | "unknown";

export interface ErrorDescription {
  title: string;
  body: string;
  /** True when trying the same request again later can succeed. */
  retryable: boolean;
}

export interface DescribeErrorOptions {
  /** What the user was doing, as a verb phrase: "save the comment". */
  action?: string;
}

/** HTTP statuses that mean "the server or a proxy will likely recover". */
const TRANSIENT_STATUSES = new Set([408, 425, 429, 502, 503, 504]);

/**
 * Error codes that mean "temporarily unavailable" regardless of the HTTP status
 * they arrive with. The Cloud gateway has sent `tenant_app_unavailable` with
 * non-5xx statuses, so these are matched by code, never by status alone.
 */
const TRANSIENT_CODES = new Set([
  "tenant_app_unavailable",
  "tenant_app_starting",
  // Plugin bridge (`PluginBridgeErrorCode`).
  "WORKER_UNAVAILABLE",
  "TIMEOUT",
]);

/** Transient errors that say "the whole server is unreachable", not one route. */
const CONNECTIVITY_STATUSES = new Set([502, 503, 504]);
const CONNECTIVITY_CODES = new Set(["tenant_app_unavailable", "tenant_app_starting"]);

// --- Copy table ---------------------------------------------------------------
//
// The only place user-facing error copy lives. Keys are server error codes (the
// raw `body.error`/`body.code`) or an `ErrorKind` fallback. Never return a raw
// code to the user: anything not in this table falls back to its kind's copy.

const UNAVAILABLE_BODY = "Paperclip is temporarily unavailable. Please try again in a moment.";

// FORK-LOCAL (Korean UI, 2026-10-29 merge): the copy for this table lives in
// ui/src/i18n/locales/{en,ko}/upgrade-1029-errors.json (English = upstream text)
// and resolves at call time, so a locale switch applies without a reload.
// Codes added by the 2026-11-26 merge live in upgrade-1126-c01.json.
const CODE_COPY_KEYS: Record<string, string> = {
  tenant_app_unavailable: "upgrade1029Errors.codes.tenantAppUnavailable",
  tenant_app_starting: "upgrade1029Errors.codes.tenantAppStarting",
  WORKER_UNAVAILABLE: "upgrade1029Errors.codes.workerUnavailable",
  TIMEOUT: "upgrade1029Errors.codes.timeout",
  // Queued message edits. The editor keeps the person's text in every case.
  queued_comment_revision_conflict: "upgrade1126C01.errors.codes.queueChanged",
  queued_comment_stale_queue: "upgrade1126C01.errors.codes.queueChanged",
  queued_comment_stale_target: "upgrade1126C01.errors.codes.queuedMessageChanged",
  queued_comment_not_pending: "upgrade1126C01.errors.codes.queuedMessageChanged",
  // Issue-thread interaction resolution (moved from lib/interaction-resolution-error.ts).
  interaction_audience_denied: "upgrade1029Errors.codes.interactionAudienceDenied",
  interaction_forbidden: "upgrade1029Errors.codes.interactionForbidden",
  interaction_settled: "upgrade1029Errors.codes.interactionSettled",
  interaction_submit_failed: "upgrade1029Errors.codes.interactionSubmitFailed",
};

function copyAt(prefix: string): { title: string; body: string } {
  return {
    title: t(`${prefix}.title`),
    body: t(`${prefix}.body`),
  };
}

function copyFor(group: "codes" | "kinds", key: string): { title: string; body: string } {
  return copyAt(`upgrade1029Errors.${group}.${key}`);
}

function codeCopy(code: string): { title: string; body: string } | undefined {
  const prefix = Object.hasOwn(CODE_COPY_KEYS, code) ? CODE_COPY_KEYS[code] : undefined;
  return prefix ? copyAt(prefix) : undefined;
}

const ERROR_KINDS = new Set<string>(["transient", "auth", "forbidden", "not_found", "conflict", "invalid", "aborted", "unknown"]);

function kindCopy(kind: ErrorKind): { title: string; body: string } {
  return copyFor("kinds", kind === "not_found" ? "notFound" : kind);
}

// Callers pass English verb phrases ("load workspaces") or already-translated
// ones. Known English phrases map to a translated phrase; others pass through.
const ACTION_KEYS: Record<string, string> = {
  "load access": "loadAccess",
  "load attachment details": "loadAttachmentDetails",
  "load the document": "loadTheDocument",
  "load the skill": "loadTheSkill",
  "load the thing": "loadTheThing",
  "load this agent": "loadThisAgent",
  "load this agent's artifacts": "loadThisAgentsArtifacts",
  "load this agent's tasks": "loadThisAgentsTasks",
  "load this conversation": "loadThisConversation",
  "load this goal": "loadThisGoal",
  "load this project": "loadThisProject",
  "load workspace files": "loadWorkspaceFiles",
  "load workspaces": "loadWorkspaces",
  "load your chats": "loadYourChats",
  "open this workspace": "openThisWorkspace",
  "save the document": "saveTheDocument",
  // Added in the 2026-11-26 merge (full key paths).
  "load adapter models": "upgrade1126C01.errors.actions.loadAdapterModels",
  "load agent setup data": "upgrade1126C01.errors.actions.loadAgentSetupData",
  "load projects": "upgrade1126C13.errors.actions.loadProjects",
  "load your profile": "upgrade1126C13.errors.actions.loadYourProfile",
  "load this plugin": "upgrade1126C13.errors.actions.loadThisPlugin",
  "load local folder settings": "upgrade1126C13.errors.actions.loadLocalFolderSettings",
  "run that search": "upgrade1126C13.errors.actions.runThatSearch",
  "load routines": "upgrade1126C13.errors.actions.loadRoutines",
  "load responsible people": "upgrade1126C13.errors.actions.loadResponsiblePeople",
  "load routine folders": "upgrade1126C13.errors.actions.loadRoutineFolders",
  "load this routine": "upgrade1126C13.errors.actions.loadThisRoutine",
  "refresh this routine": "upgrade1126C13.errors.actions.refreshThisRoutine",
  "load this routine’s responsibilities": "upgrade1126C13.errors.actions.loadThisRoutinesResponsibilities",
  "load this routine’s tasks": "upgrade1126C13.errors.actions.loadThisRoutinesTasks",
  "load this routine’s responsibility": "upgrade1126C13.errors.actions.loadThisRoutinesResponsibility",
  "save the routine": "upgrade1126C13.errors.actions.saveTheRoutine",
  "reload the routine": "upgrade1126C13.errors.actions.reloadTheRoutine",
  "restore the webhook": "upgrade1126C13.errors.actions.restoreTheWebhook",
  "remove the webhook": "upgrade1126C13.errors.actions.removeTheWebhook",
  "change the routine": "upgrade1126C13.errors.actions.changeTheRoutine",
  "start the routine run": "upgrade1126C13.errors.actions.startTheRoutineRun",
  "change this trigger": "upgrade1126C13.errors.actions.changeThisTrigger",
  "move the selected routines": "upgrade1126C13.errors.actions.moveTheSelectedRoutines",
  "save the folder": "upgrade1126C13.errors.actions.saveTheFolder",
  "update the folder": "upgrade1126C13.errors.actions.updateTheFolder",
  "delete the folder": "upgrade1126C13.errors.actions.deleteTheFolder",
  "move the routine": "upgrade1126C13.errors.actions.moveTheRoutine",
  "update the routine": "upgrade1126C13.errors.actions.updateTheRoutine",
};

function actionPhrase(action: string): string {
  const key = Object.hasOwn(ACTION_KEYS, action) ? ACTION_KEYS[action] : undefined;
  if (!key) return action;
  return t(key.includes(".") ? key : `upgrade1029Errors.actions.${key}`);
}

/** Copy for a specific code or kind, for callers that build their own messages. */
export function errorCopy(key: string): { title: string; body: string } {
  return codeCopy(key) ?? kindCopy(ERROR_KINDS.has(key) ? (key as ErrorKind) : "unknown");
}

// --- Field extraction -------------------------------------------------------------

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function stringField(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** The HTTP status an error carries, if any. */
export function errorStatus(err: unknown): number | null {
  const status = record(err)?.status;
  return typeof status === "number" && Number.isFinite(status) ? status : null;
}

/**
 * Every server-provided code on an error: `ApiError.code` (the raw
 * `body.error`), `body.code`, and `body.details.code`. Plugin bridge errors put
 * their code on `body.code`; HttpErrors put a machine code on `details.code`.
 */
export function errorCodes(err: unknown): string[] {
  const error = record(err);
  if (!error) return [];
  const body = record(error.body);
  const codes = [
    stringField(error.code),
    stringField(body?.error),
    stringField(body?.code),
    stringField(record(body?.details)?.code),
  ];
  return [...new Set(codes.filter((code): code is string => code !== null))];
}

/**
 * True for a machine code (`tenant_app_unavailable`, `WORKER_UNAVAILABLE`,
 * `TIMEOUT`) rather than a sentence a person wrote. Single readable words such
 * as "Forbidden" are not codes.
 */
export function isRawErrorCode(value: string): boolean {
  const text = value.trim();
  if (!text || /\s/.test(text)) return false;
  return ERROR_KINDS.has(text) || text === "unauthorized"
    || /^[A-Za-z0-9]+(?:[_.][A-Za-z0-9]+)+$/.test(text) || /^[A-Z][A-Z0-9_]{2,}$/.test(text);
}

/** A server message that is safe to show: not a raw code, not a generic status line. */
function readableServerMessage(err: unknown): string | null {
  const error = record(err);
  const body = record(error?.body);
  // OAuth endpoints (RFC 6749) put the readable sentence in `error_description`
  // and a machine code in `error`.
  const candidates = [stringField(body?.message), stringField(body?.error), stringField(body?.error_description)];
  if (err instanceof Error) candidates.push(stringField(err.message));
  for (const candidate of candidates) {
    if (!candidate) continue;
    if (isRawErrorCode(candidate)) continue;
    if (/^Request failed: \d+$/.test(candidate)) continue;
    if (candidate === UNAVAILABLE_BODY || candidate === kindCopy("transient").body) continue;
    return candidate;
  }
  return null;
}

// --- Classification ---------------------------------------------------------------

function isAbortError(err: unknown): boolean {
  // React Query's `CancelledError` keeps the default `name` ("Error"), so it
  // can only be recognized by class.
  return record(err)?.name === "AbortError" || err instanceof CancelledError;
}

function isNetworkTypeError(err: unknown): boolean {
  // Fetch uses different network-failure messages across browsers. Do not
  // classify arbitrary TypeErrors (programming bugs) as outages.
  return err instanceof TypeError && /fetch|network|load failed/i.test(err.message);
}

function isApiUnavailableError(err: unknown): boolean {
  return record(err)?.name === "ApiUnavailableError";
}

export function classifyError(err: unknown): ErrorKind {
  if (err === null || err === undefined) return "unknown";
  if (isAbortError(err)) return "aborted";
  if (isApiUnavailableError(err) || isNetworkTypeError(err)) return "transient";
  if (errorCodes(err).some((code) => TRANSIENT_CODES.has(code))) return "transient";

  const status = errorStatus(err);
  if (status === null) return "unknown";
  if (TRANSIENT_STATUSES.has(status)) return "transient";
  if (status === 401) return "auth";
  if (status === 403) return "forbidden";
  if (status === 404 || status === 410) return "not_found";
  if (status === 409 || status === 412) return "conflict";
  if (status >= 400 && status < 500) return "invalid";
  return "unknown";
}

export function isTransientError(err: unknown): boolean {
  return classifyError(err) === "transient";
}

/**
 * A transient error that means the server as a whole is unreachable (network
 * drop, proxy 5xx, gateway "app unavailable"), as opposed to one route being
 * busy (429, a plugin worker restarting). Only these move the app-wide
 * connectivity state; per-route blips are left to query retry.
 */
export function isConnectivityError(err: unknown): boolean {
  if (isApiUnavailableError(err) || isNetworkTypeError(err)) return true;
  if (errorCodes(err).some((code) => CONNECTIVITY_CODES.has(code))) return true;
  const status = errorStatus(err);
  if (status === null || !CONNECTIVITY_STATUSES.has(status)) return false;
  // A plugin worker 503 is one route, not the server.
  return !errorCodes(err).some((code) => TRANSIENT_CODES.has(code) && !CONNECTIVITY_CODES.has(code));
}

/** HTTP 4xx other than the transient ones; retrying the same request cannot help. */
export function isClientError(err: unknown): boolean {
  const kind = classifyError(err);
  return kind === "auth" || kind === "forbidden" || kind === "not_found" || kind === "conflict" || kind === "invalid";
}

// --- Retry-After --------------------------------------------------------------------

const MAX_RETRY_AFTER_MS = 5 * 60_000;

/** Parse an HTTP `Retry-After` value (delta-seconds or HTTP-date) into milliseconds. */
export function parseRetryAfter(value: string | null | undefined, now = Date.now()): number | null {
  if (!value) return null;
  const text = value.trim();
  if (/^\d+(?:\.\d+)?$/.test(text)) {
    return Math.min(Math.round(Number(text) * 1000), MAX_RETRY_AFTER_MS);
  }
  const date = Date.parse(text);
  if (Number.isNaN(date)) return null;
  return Math.min(Math.max(0, date - now), MAX_RETRY_AFTER_MS);
}

/** The server-requested delay carried by an error, if any. */
export function errorRetryAfterMs(err: unknown): number | null {
  const value = record(err)?.retryAfterMs;
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

// --- Copy -----------------------------------------------------------------------------

/**
 * User-facing copy for any error. Never returns a raw `snake_case` code:
 * known codes use the table above, readable server messages pass through for
 * client errors, and everything else uses the copy for its kind.
 */
export function describeError(err: unknown, options: DescribeErrorOptions = {}): ErrorDescription {
  const kind = classifyError(err);
  const retryable = kind === "transient" || kind === "unknown";
  const coded = errorCodes(err).map((code) => codeCopy(code)).find(Boolean);
  const fallback = kindCopy(kind);

  let body: string;
  if (coded) body = coded.body;
  else if (kind === "transient" || kind === "aborted") body = fallback.body;
  else body = readableServerMessage(err) ?? fallback.body;

  const title = options.action && kind !== "transient"
    ? t("upgrade1029Errors.couldNotAction", { action: actionPhrase(options.action) })
    : (coded?.title ?? fallback.title);
  return { title, body, retryable };
}

/**
 * The `message` for an `ApiError` built from an HTTP response: the server's own
 * text when it is readable, otherwise copy from the table. Keeps raw codes out
 * of every `{error.message}` render and `toast(err.message)` call.
 */
export function apiErrorMessage(status: number, body: unknown): string {
  const raw = stringField(record(body)?.error);
  if (raw && !isRawErrorCode(raw)) return raw;
  return describeError({ status, body, code: raw }).body;
}
