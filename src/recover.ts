import { t } from "./i18n";
import { ask } from "@tauri-apps/plugin-dialog";
import { api } from "./api";

/** A folder that lost its project.json still has the app's own backups. Offer to put the missing files back. True when they were. */
export async function offerRecovery(path: string): Promise<boolean> {
  const found = await api.recoverProject(path, false).catch(() => null);
  if (!found?.available) return false;
  const when = found.at ? new Date(found.at * 1000).toLocaleString() : t("an earlier time");
  const yes = await ask(
    t("This project's main file is missing. A backup from {when} can put it back ({files} missing file{n}).\n\nNothing that is in the folder now is overwritten. Changes made after that backup may not be included.", { when: when, files: found.files, n: found.files === 1 ? "" : "s" }),
    { title: t("Restore this project?"), kind: "warning", okLabel: "Restore", cancelLabel: t("Not now") });
  if (!yes) return false;
  await api.recoverProject(path, true);
  return true;
}
