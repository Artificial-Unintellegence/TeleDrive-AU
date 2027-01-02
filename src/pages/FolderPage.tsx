import { useEffect } from "react";
import { useParams } from "react-router-dom";
import { FileBrowser } from "@/components/files/FileBrowser";
import { normalizeFolderPath } from "@/lib/utils";
import { useFileStore } from "@/stores/fileStore";

export default function FolderPage() {
  const { "*": path } = useParams();
  const folderPath = path ? normalizeFolderPath(path) : "/";
  useEffect(() => {
    useFileStore.setState({ currentFolder: folderPath });
    return () => useFileStore.setState({ currentFolder: "/" });
  }, [folderPath]);

  return <FileBrowser folderPath={folderPath} mode="drive" />;
}
