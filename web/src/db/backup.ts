import type { GroupRow, ListRow, TaskRow, TadaDb } from './schema';
import { todayIso } from '../lib/dates';

/**
 * 本地数据备份文件。
 *
 * 只包含分组、列表与任务（含墓碑行），**不包含**配对 token、lastSeq 或 HLC 水位；
 * 拿到文件的人无法访问中继，恢复/导入也需要用户自己处理。这样即使把备份
 * 发到别处，也不会泄露同步凭证。
 */
export const BACKUP_FORMAT = 'tada-backup';
// v2：快照加入 groups（列表分组）
export const BACKUP_VERSION = 2;

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  deviceName: string | null;
  groups: GroupRow[];
  lists: ListRow[];
  tasks: TaskRow[];
}

/** 导出当前本地库的快照。读事务保证 groups / lists / tasks / meta 是同一时刻。 */
export async function createBackup(db: TadaDb, now: Date = new Date()): Promise<BackupFile> {
  return db.transaction('r', [db.groups, db.lists, db.tasks, db.meta], async () => {
    const [groups, lists, tasks, deviceName] = await Promise.all([
      db.groups.toArray(),
      db.lists.toArray(),
      db.tasks.toArray(),
      db.meta.get('deviceName'),
    ]);

    return {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: now.toISOString(),
      deviceName: (deviceName?.value as string | undefined) ?? null,
      groups,
      lists,
      tasks,
    };
  });
}

export function backupFilename(now: Date = new Date()): string {
  return `tada-backup-${todayIso(now)}.json`;
}
