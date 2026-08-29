/**
 * Manual backup and restore of the company file (checklist A8).
 *
 * A company is a single SQLite file, so a backup is a copy of it and a restore
 * is opening a copy. Nothing leaves the machine.
 */
import { t } from 'fyo';
import { fyo } from 'src/initFyo';
import { showDialog, showToast } from './interactive';

function getOpenFilePath(): string | null {
  const filePath = fyo.config.get('lastSelectedFilePath', null);
  if (typeof filePath !== 'string' || !filePath.length) {
    return null;
  }

  return filePath;
}

function getBackupName(): string {
  const companyName =
    (fyo.singles.AccountingSettings?.companyName as string) || 'company';
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  return `${companyName} - ${stamp}.books.db`;
}

export async function backupDatabase(): Promise<void> {
  const source = getOpenFilePath();
  if (!source) {
    await showDialog({
      title: t`Nothing to back up`,
      detail: t`Open a company before taking a backup.`,
      type: 'error',
    });
    return;
  }

  const { filePath, canceled } = await ipc.getSaveFilePath({
    title: t`Save Backup`,
    defaultPath: getBackupName(),
    filters: [{ name: 'SQLite DB File', extensions: ['db'] }],
  });

  if (canceled || !filePath) {
    return;
  }

  const { error } = await ipc.copyFile(source, filePath);
  if (error) {
    await showDialog({
      title: t`Backup Failed`,
      detail: error,
      type: 'error',
    });
    return;
  }

  showToast({ message: t`Backup saved`, type: 'success' });
}
