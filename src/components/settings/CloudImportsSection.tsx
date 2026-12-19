import { useCallback } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Cloud, Link, AlertTriangle, Info } from "lucide-react";
import { useCloudImportStore, CLOUD_PROVIDERS, CLOUD_PROVIDER_LABELS } from "@/stores/cloudImportStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

export default function CloudImportsSection() {
  const { t } = useTranslation("settings");
  const clientIds = useCloudImportStore((s) => s.clientIds);
  const setClientId = useCloudImportStore((s) => s.setClientId);

  const handleSave = useCallback(
    (provider: (typeof CLOUD_PROVIDERS)[number], value: string) => {
      const trimmed = value.trim();
      setClientId(provider, trimmed);
      toast.success(`${CLOUD_PROVIDER_LABELS[provider]} Client ID saved`);
    },
    [setClientId]
  );

  return (
    <div className="space-y-6 select-none">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold tracking-tight text-[#1F1F1F] dark:text-[#E3E3E3]">
          {t("cloudImports.title")}
        </h2>
        <p className="text-sm text-[#444746] dark:text-[#C4C7C5]">
          {t("cloudImports.description")}
        </p>
      </div>

      <div className="space-y-4">
        {CLOUD_PROVIDERS.map((provider) => (
          <div
            key={provider}
            className="p-5 rounded-xl border border-slate-200/90 dark:border-white/[0.06] bg-white dark:bg-[#0c0d0f] shadow-xs"
          >
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-full flex items-center justify-center shrink-0">
                  <Cloud className="h-4 w-4 text-indigo-600 dark:text-[#8ab4f8]" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#1F1F1F] dark:text-[#E3E3E3]">
                    {CLOUD_PROVIDER_LABELS[provider]}
                  </h3>
                  <p className="text-xs text-[#747775] dark:text-[#8E918F]">
                    {t("cloudImports.clientIdHint")}
                  </p>
                </div>
              </div>
              {Boolean(clientIds[provider]) ? (
                <span className="text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300 border border-emerald-100 dark:border-emerald-500/20 rounded-full px-2.5 py-0.5">
                  {t("cloudImports.configured")}
                </span>
              ) : null}
            </div>
            <div className="flex gap-2">
              <Input
                value={clientIds[provider] ?? ""}
                onChange={(e) => handleSave(provider, e.target.value)}
                placeholder={t("cloudImports.clientIdPlaceholder")}
                className="flex-1 min-w-0"
              />
              <Button size="sm" onClick={() => handleSave(provider, clientIds[provider] ?? "")}>
                {t("cloudImports.save")}
              </Button>
            </div>
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
              {t("cloudImports.oauthNote", {
                provider: CLOUD_PROVIDER_LABELS[provider],
                defaultValue:
                  "Register an OAuth app for {{provider}} and paste its Client ID here. TeleDrive uses PKCE; no client secret is stored.",
              })}
            </p>
          </div>
        ))}
      </div>

      <div className="p-4 rounded-xl border border-slate-200/60 dark:border-white/[0.06] bg-[#F0F4F9] dark:bg-[#060709] text-xs text-[#444746] dark:text-[#c4c7c5] leading-relaxed flex items-start gap-3">
        <Info className="h-4.5 w-4.5 text-indigo-600 dark:text-[#8ab4f8] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p>
            <Trans
              t={t}
              i18nKey="cloudImports.howItWorks"
              defaults="Connect a cloud account, browse your files, and select what to import. TeleDrive downloads each file over its authenticated stream and uploads it to Telegram in automatic 2 GiB segments."
            />
          </p>
          <p>
            <Link
              className="text-[#0B57D0] underline underline-offset-4 hover:text-[#1a73e8] dark:text-[#8ab4f8] dark:hover:text-[#a8c7fa]"
            >
              {t("cloudImports.learnMore", "Learn more")}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
