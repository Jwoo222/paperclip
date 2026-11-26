import { t } from "@/i18n";

export const TEXT_PREVIEW_MAX_BYTES = 512 * 1024;

export async function readTextPreview(response: Response) {
  if (!response.ok) throw Object.assign(new Error(t("upgrade1126A13.textPreview.couldNotLoad", { status: response.status })), { status: response.status });
  if (!response.body) throw new Error(t("upgrade1126A13.textPreview.emptyResponse"));
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let text = "";
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > TEXT_PREVIEW_MAX_BYTES) throw new Error(t("upgrade1126A13.textPreview.tooLarge"));
      text += decoder.decode(chunk.value, { stream: true });
    }
    text += decoder.decode();
    if (text.includes("\0")) throw new Error(t("upgrade1126A13.textPreview.binary"));
    return text;
  } finally {
    await reader.cancel();
    reader.releaseLock();
  }
}

export async function loadAttachmentText(contentPath: string, signal?: AbortSignal) {
  if (!/^\/api\/attachments\/[a-zA-Z0-9-]+\/content$/.test(contentPath)) {
    throw new Error(t("upgrade1126A13.textPreview.unavailable"));
  }
  return readTextPreview(await fetch(contentPath, { credentials: "same-origin", redirect: "error", signal }));
}
