import { useUIStore } from "../../stores/uiStore";
import i18n from "../../i18n";

function notificationsSupported(): boolean {
  return typeof window !== "undefined" && typeof Notification !== "undefined";
}

export async function requestNotificationPermission(): Promise<
  NotificationPermission | "unsupported"
> {
  if (!notificationsSupported()) return "unsupported";
  if (Notification.permission === "granted") return "granted";
  if (Notification.permission === "denied") return "denied";
  try {
    return await Notification.requestPermission();
  } catch {
    return "denied";
  }
}

/**
 * Fires a browser/desktop notification for background upload events. Only
 * notifies when the user enabled notifications and the app is not focused, so
 * active foreground use isn't interrupted (the in-app toast still shows).
 */
export function notifyUploadEvent(
  kind: "complete" | "error",
  fileName: string,
  detail?: string
): void {
  try {
    if (!useUIStore.getState().notificationsEnabled) return;
    if (!notificationsSupported() || Notification.permission !== "granted") return;
    if (typeof document !== "undefined" && !document.hidden) return;
    const title =
      kind === "complete"
        ? i18n.t("messages:upload.notifyCompleteTitle", {
            defaultValue: "Upload complete",
          })
        : i18n.t("messages:upload.notifyErrorTitle", {
            defaultValue: "Upload failed",
          });
    const body =
      kind === "complete"
        ? i18n.t("messages:upload.notifyCompleteBody", {
            name: fileName,
            defaultValue: `"${fileName}" finished uploading.`,
          })
        : i18n.t("messages:upload.notifyErrorBody", {
            name: fileName,
            message: detail || "",
            defaultValue: `"${fileName}" failed to upload${detail ? `: ${detail}` : "."}`,
          });
    const notification = new Notification(title, {
      body,
      tag: `teledrive-upload-${kind}-${fileName}`,
    });
    notification.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore
      }
      notification.close();
    };
  } catch {
    // Notifications are strictly best-effort.
  }
}
