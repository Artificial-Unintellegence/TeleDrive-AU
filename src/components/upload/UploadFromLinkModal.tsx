import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { probeRemoteUrl } from "@/lib/remote-upload-source";
import type { RemoteUploadProbe } from "@/lib/remote-upload-source";

interface UploadFromLinkModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function UploadFromLinkModal({ isOpen, onClose }: UploadFromLinkModalProps) {
  const { t } = useTranslation("drive");

  const [url, setUrl] = useState("");
  const [probe, setProbe] = useState<RemoteUploadProbe | null>(null);
  const [probeLoading, setProbeLoading] = useState(false);
  const [probeError, setProbeError] = useState<string | null>(null);

  const handleProbe = async () => {
    setProbeLoading(true);
    setProbeError(null);
    try {
      const result = await probeRemoteUrl(url);
      setProbe(result.probe);
      toast(t("upload.fromLink.probeSuccess"), {
        description: `${t("upload.fromLink.size")}: ${result.probe.size}`,
      });
    } catch (err: any) {
      setProbeError(err.message ?? t("upload.fromLink.probeFailed"));
      toast(t("upload.fromLink.probeError"), {
        description: err.message ?? t("upload.fromLink.probeFailed"),
      });
    } finally {
      setProbeLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => {
      if (!open) onClose();
    }}>
      <DialogContent className="p-6 space-y-4">
        <DialogHeader>
          <DialogTitle>{t("upload.fromLink.title")}</DialogTitle>
        </DialogHeader>

        <Input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder={t("upload.fromLink.urlPlaceholder")}
          disabled={probeLoading}
          className="w-full"
        />

        <Button onClick={handleProbe} disabled={probeLoading}>
          {probeLoading ? t("common.probing") : t("upload.fromLink.probe")}
        </Button>

        {probe && (
          <div className="pt-4">
            <p>{t("upload.fromLink.size")}: {probe.size}</p>
            <Button variant="default" onClick={onClose}>
              {t("upload.fromLink.upload")}
            </Button>
          </div>
        )}

        {probeError && (
          <p className="text-sm text-destructive mt-2">{probeError}</p>
        )}
      </DialogContent>
    </Dialog>
  );
}