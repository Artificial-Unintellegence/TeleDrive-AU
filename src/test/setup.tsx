import { vi } from "vitest";
import type { ReactNode } from "react";
import "@testing-library/jest-dom";

// Mock react-i18next so components render without requiring i18n to be
// initialized via main.tsx. Provides a valid (no-op) initReactI18next
// plugin so src/i18n/index.ts's i18n.use(initReactI18next) doesn't throw.
vi.mock("react-i18next", () => {
  const initReactI18next = {
    type: "3rdParty" as const,
    init: vi.fn(),
    create: vi.fn(),
    install: vi.fn((i18n: any) => {
      i18n.t = (key: string, opts?: any) => {
        if (opts?.defaultValue) return opts.defaultValue;
        return String(key).split(".").pop() ?? key;
      };
    }),
  };
  return {
    useTranslation: () => ({
      t: (key: string, opts?: any) => {
        if (opts?.defaultValue) return opts.defaultValue;
        return String(key).split(".").pop() ?? key;
      },
      i18n: {
        t: (key: string) => key,
        language: "en",
        languages: ["en"],
        isInitialized: true,
      },
    }),
    Trans: ({ children }: { children?: ReactNode }) => (
      <>{children ?? null}</>
    ),
    initReactI18next,
  };
});

// Mock sonner's toast.
vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  },
}));

// Mock Tauri invoke.
vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn().mockResolvedValue(undefined),
}));
