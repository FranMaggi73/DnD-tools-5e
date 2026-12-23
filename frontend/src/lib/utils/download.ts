import { backupFileName, encodeBackup, type Backup } from '$lib/rules/backup';

/** Entrega el archivo como cualquier descarga del navegador. No pasa por ningún servidor. */
export function saveBackup(backup: Backup, name: string) {
  const url = URL.createObjectURL(new Blob([encodeBackup(backup)], { type: 'application/json' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: backupFileName(backup.kind, name) });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
