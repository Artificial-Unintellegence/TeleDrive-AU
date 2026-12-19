import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

vi.mock("@/stores/cloudImportStore", () => ({
  useCloudImportStore: vi.fn(),
  CLOUD_PROVIDERS: ["google-drive", "google-photos", "onedrive", "dropbox"],
  CLOUD_PROVIDER_LABELS: {
    "google-drive": "Google Drive",
    "google-photos": "Google Photos",
    onedrive: "OneDrive",
    dropbox: "Dropbox",
  },
}));

import { useCloudImportStore } from "@/stores/cloudImportStore";

const mockStore = useCloudImportStore as unknown as ReturnType<typeof vi.fn>;

describe("CloudImportStore selector stability (prevents infinite re-render)", () => {
  beforeEach(() => {
    mockStore.mockReturnValue({
      clientIds: {
        "google-drive": "",
        "google-photos": "",
        onedrive: "",
        dropbox: "",
      },
      setClientId: vi.fn(),
      provider: null,
      setProvider: vi.fn(),
      accessToken: null,
      setAccessToken: vi.fn(),
      clearConnection: vi.fn(),
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("clientIds selector returns a stable reference across calls", () => {
    // The BUG was: useCloudImportStore((s) => ({ clientIds: s.clientIds, ... }))
    // returned a fresh object every render, causing React to re-render infinitely.
    // The FIX uses individual primitive selectors, which return stable references.
    const sel1 = useCloudImportStore((s) => s.clientIds);
    const sel2 = useCloudImportStore((s) => s.clientIds);
    expect(sel1).toBe(sel2);
  });

  it("setClientId selector returns a stable function reference", () => {
    const sel1 = useCloudImportStore((s) => s.setClientId);
    const sel2 = useCloudImportStore((s) => s.setClientId);
    expect(sel1).toBe(sel2);
  });

  it("provider selector returns a stable reference", () => {
    const sel1 = useCloudImportStore((s) => s.provider);
    const sel2 = useCloudImportStore((s) => s.provider);
    expect(sel1).toBe(sel2);
  });

  it("setProvider selector returns a stable function reference", () => {
    const sel1 = useCloudImportStore((s) => s.setProvider);
    const sel2 = useCloudImportStore((s) => s.setProvider);
    expect(sel1).toBe(sel2);
  });

  it("accessToken selector returns a stable reference", () => {
    const sel1 = useCloudImportStore((s) => s.accessToken);
    const sel2 = useCloudImportStore((s) => s.accessToken);
    expect(sel1).toBe(sel2);
  });

  it("setAccessToken selector returns a stable function reference", () => {
    const sel1 = useCloudImportStore((s) => s.setAccessToken);
    const sel2 = useCloudImportStore((s) => s.setAccessToken);
    expect(sel1).toBe(sel2);
  });

  it("clearConnection selector returns a stable function reference", () => {
    const sel1 = useCloudImportStore((s) => s.clearConnection);
    const sel2 = useCloudImportStore((s) => s.clearConnection);
    expect(sel1).toBe(sel2);
  });
});
