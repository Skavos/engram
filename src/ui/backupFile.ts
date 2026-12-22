import { exportBackup } from '../db/backup';
import { updateSettings } from '../db/repo';
import { dayKey } from '../core/time';

export type BackupOutcome = 'shared' | 'downloaded' | 'cancelled';

/**
 * One tap: the backup goes to the share sheet (e.g. Google Drive – a second place, which is the
 * point of a backup); without file sharing it is downloaded. Must run inside a tap.
 */
export async function saveBackup(opts: { download?: boolean } = {}): Promise<BackupOutcome> {
  const now = new Date();
  const json = await exportBackup(now);
  const name = `recall-sicherung-${dayKey(now)}.json`;
  const file = new File([json], name, { type: 'application/json' });

  if (!opts.download && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Recall-Sicherung' });
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
      // Share failed for another reason – fall back to a download.
      download(file);
      await updateSettings({ lastBackupAt: now });
      return 'downloaded';
    }
    await updateSettings({ lastBackupAt: now });
    return 'shared';
  }
  download(file);
  await updateSettings({ lastBackupAt: now });
  return 'downloaded';
}

function download(file: File): void {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}
