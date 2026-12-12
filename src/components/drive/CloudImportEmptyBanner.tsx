import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { Cloud, ArrowRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface CloudImportEmptyBannerProps {
  visible: boolean;
  onDismiss: () => void;
  onImport: () => void;
}

export const CloudImportEmptyBanner = React.memo(function CloudImportEmptyBanner({
  visible,
  onDismiss,
  onImport,
}: CloudImportEmptyBannerProps) {
  const { t } = useTranslation("drive");
  const [dismissed, setDismissed] = useState(false);

  if (!visible || dismissed) return null;

  return (
    <div
      className="m-4 md:m-6 rounded-2xl border border-indigo-200/70 dark:border-indigo-500/20 bg-indigo-50 dark:bg-indigo-950/30 px-4 py-3.5 sm:px-6 sm:py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 animate-fade-in"
    >
      <div className="flex items-start gap-3 sm:flex-1">
        <div className="flex flex-col justify-center h-full sm:mb-0">
          <Cloud className="h-5 w-5 text-indigo-500 dark:text-indigo-400 shrink-0 mb-1" />
          <p className="text-sm font-semibold text-indigo-900 dark:text-indigo-100 leading-none">
            {t("cloudImport.emptyBanner.title")}
          </p>
          <p className="text-xs text-indigo-700 dark:text-indigo-200 leading-relaxed mt-0.5">
            {t("cloudImport.emptyBanner.subtitle")}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 sm:shrink-0">
        <Button
          size="sm"
          onClick={onImport}
          className="text-xs bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white px-3 py-2 rounded-lg font-semibold shadow-sm"
        >
          <ArrowRight className="h-3.5 w-3.5 mr-1.5" />
          {t("cloudImport.emptyBanner.import")}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setDismissed(true);
            onDismiss();
          }}
          className="text-xs text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/20 px-2 py-2 rounded-lg"
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
});
