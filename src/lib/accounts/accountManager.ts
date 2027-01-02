import { invoke } from "@tauri-apps/api/core";
import { logger } from "@/lib/logger";
import { useAuthStore } from "../../stores/authStore";
import { useFileStore } from "../../stores/fileStore";
import {
  deleteSecret,
  getSecret,
  saveSecret,
  VAULT_KEY_PHONE,
  VAULT_KEY_SESSION,
} from "../secure/vault";

export interface StoredAccount {
  phone: string;
  addedAt: number;
  lastUsedAt?: number;
}

const ACCOUNTS_KEY = "teledrive_accounts_v1";
const ACTIVE_ACCOUNT_KEY = "teledrive_active_account_v1";

export function accountSessionKey(phone: string): string {
  return `telegram_session_account_${phone.trim()}`;
}

function storageAvailable(): boolean {
  try {
    return typeof localStorage !== "undefined";
  } catch {
    return false;
  }
}

export function listAccounts(): StoredAccount[] {
  if (!storageAvailable()) return [];
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (entry): entry is StoredAccount =>
          entry &&
          typeof entry === "object" &&
          typeof entry.phone === "string" &&
          entry.phone.trim().length > 0
      )
      .map((entry) => ({
        phone: entry.phone,
        addedAt: typeof entry.addedAt === "number" ? entry.addedAt : Date.now(),
        lastUsedAt:
          typeof entry.lastUsedAt === "number" ? entry.lastUsedAt : undefined,
      }));
  } catch {
    return [];
  }
}

function writeAccounts(accounts: StoredAccount[]): void {
  if (!storageAvailable()) return;
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // best effort
  }
}

export function getActiveAccountPhone(): string | null {
  if (!storageAvailable()) return null;
  try {
    return localStorage.getItem(ACTIVE_ACCOUNT_KEY);
  } catch {
    return null;
  }
}

function setActiveAccountPhone(phone: string | null): void {
  if (!storageAvailable()) return;
  try {
    if (phone) localStorage.setItem(ACTIVE_ACCOUNT_KEY, phone);
    else localStorage.removeItem(ACTIVE_ACCOUNT_KEY);
  } catch {
    // best effort
  }
}

/** Saves a freshly authenticated session under its phone number. */
export async function registerAccount(
  phone: string,
  session: string
): Promise<void> {
  const trimmed = phone.trim();
  if (!trimmed || !session) return;
  const now = Date.now();
  const accounts = listAccounts();
  const index = accounts.findIndex((entry) => entry.phone === trimmed);
  if (index >= 0) {
    accounts[index] = { ...accounts[index], lastUsedAt: now };
  } else {
    accounts.push({ phone: trimmed, addedAt: now, lastUsedAt: now });
  }
  writeAccounts(accounts);
  setActiveAccountPhone(trimmed);
  try {
    await saveSecret(accountSessionKey(trimmed), session);
  } catch (err) {
    logger.warn("[accounts] Failed to persist account session:", err);
  }
}

/**
 * Ensures the currently restored account exists in the saved accounts list.
 * Upgrades single-account installs transparently on startup.
 */
export async function ensureCurrentAccountRegistered(): Promise<void> {
  const { phoneNumber, sessionString, isAuthenticated } =
    useAuthStore.getState();
  if (!isAuthenticated || !phoneNumber || !sessionString) return;
  const accounts = listAccounts();
  const exists = accounts.some((entry) => entry.phone === phoneNumber);
  const storedSession = await getSecret(accountSessionKey(phoneNumber)).catch(
    () => null
  );
  if (!exists || !storedSession) {
    await registerAccount(phoneNumber, sessionString);
  } else {
    setActiveAccountPhone(phoneNumber);
  }
}

/** Removes an account record and its saved session without server logout. */
export async function forgetAccount(phone: string): Promise<void> {
  const trimmed = phone.trim();
  if (!trimmed) return;
  await deleteSecret(accountSessionKey(trimmed)).catch(() => {});
  writeAccounts(listAccounts().filter((entry) => entry.phone !== trimmed));
  if (getActiveAccountPhone() === trimmed) setActiveAccountPhone(null);
}

/**
 * Clears all in-memory drive state so another account can be activated without
 * leaking files, uploads, encryption keys, caches or sync state across accounts.
 * Preserves API credentials across the logout so they can be restored later.
 */
export async function clearDriveStateForAccountActivation(options: {
  disconnect?: boolean;
} = {}): Promise<void> {
  const { stopIndexRetries } = await import("../telegram/bootstrap");
  stopIndexRetries();
  try {
    const { stopRemoteSync } = await import("../sync/remoteSync");
    stopRemoteSync();
  } catch {
    // ignore
  }
  try {
    const { cancelUploadItem } = await import("../upload/uploadManager");
    for (const item of useFileStore.getState().uploadQueue) {
      if (
        item.status === "uploading" ||
        item.status === "pending" ||
        item.status === "paused" ||
        item.status === "conflict"
      ) {
        cancelUploadItem(item.id);
      }
    }
  } catch {
    // ignore
  }
  try {
    const { clearCachedFilesSnapshot } = await import(
      "../storage/localIndexCache"
    );
    await clearCachedFilesSnapshot();
  } catch {
    // ignore
  }

  useFileStore.setState({
    files: [],
    selectedIds: [],
    selectedIdsSet: new Set(),
    currentFolder: "/",
    draggedItemIds: [],
    isLoading: false,
    isSyncing: false,
    uploadQueue: [],
    isOperating: false,
    snapshots: [],
    indexQueueState: "idle",
    indexQueueRetryInSec: 0,
    indexQueueError: null,
    bootstrapComplete: false,
    indexLoadState: "loading",
    indexLoadError: null,
    lastIndexMsgId: 0,
    lastRemoteSyncAt: null,
    lastBackupAt: null,
  });

  try {
    const { useEncryptionStore } = await import("../secure/e2ee");
    useEncryptionStore.getState().resetSessionOnLogout();
  } catch {
    // ignore
  }
  try {
    const { clearThumbnailMemoryCache } = await import("../files/thumbnails");
    clearThumbnailMemoryCache();
  } catch {
    // ignore
  }
  try {
    const { resetChannelFolderRegistry } = await import(
      "../telegram/channelFolders"
    );
    resetChannelFolderRegistry();
  } catch {
    // ignore
  }
  try {
    const { clearPendingLogin } = await import("../telegram/loginStorage");
    await clearPendingLogin();
  } catch {
    // ignore
  }

  // Preserve current API credentials before logout, so they can be restored
  // after the account switch (restoreSession will re-read them from vault).
  const currentApiId = useAuthStore.getState().apiId;
  const currentApiHash = useAuthStore.getState().apiHash;

  useAuthStore.getState().logout({ preserveCache: false });

  // Restore the preserved credentials so the vault still has them recorded.
  if (currentApiId !== null && currentApiHash !== null) {
    useAuthStore.getState().setCredentials(currentApiId, currentApiHash);
  }

  if (options.disconnect) {
    try {
      const { disconnectClient } = await import("../telegram/client");
      await disconnectClient();
    } catch {
      // ignore
    }
  }
}

/**
 * Switch to another saved Telegram account: switch the active session,
 * re-authenticate the GramJS client and reload that account's drive index.
 */
export async function switchAccount(targetPhone: string): Promise<void> {
  const trimmed = targetPhone.trim();
  if (!trimmed) throw new Error("Missing account phone number.");
  const current = useAuthStore.getState();
  if (current.isAuthenticated && current.phoneNumber === trimmed) return;

  const session = await getSecret(accountSessionKey(trimmed));
  if (!session) {
    throw new Error(
      "No saved session for this account. Sign in again to add it."
    );
  }

  try {
    const { flushAllQueues } = await import("../storage/indexQueue");
    await flushAllQueues().catch(() => {});
  } catch {
    // ignore
  }

  await clearDriveStateForAccountActivation({ disconnect: true });

  await invoke("save_session", { session, phone: trimmed });
  await saveSecret(VAULT_KEY_SESSION, session);
  await saveSecret(VAULT_KEY_PHONE, trimmed);

  const { restoreSession } = await import("../telegram/restoreSession");
  const restored = await restoreSession();
  if (!restored) {
    throw new Error(
      "Could not authorize the selected account. Please sign in again."
    );
  }

  const { bootstrapTeleDrive } = await import("../telegram/bootstrap");
  await bootstrapTeleDrive(undefined, trimmed);

  const now = Date.now();
  const accounts = listAccounts();
  const index = accounts.findIndex((entry) => entry.phone === trimmed);
  if (index >= 0) {
    accounts[index] = { ...accounts[index], lastUsedAt: now };
  } else {
    accounts.push({ phone: trimmed, addedAt: now, lastUsedAt: now });
  }
  writeAccounts(accounts);
  setActiveAccountPhone(trimmed);

  void session;
}
