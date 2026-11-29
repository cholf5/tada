import Dexie, { type Table } from 'dexie';

/** SQLite 风格的布尔值：本地库里统一用 0/1，协议层再转 boolean */
export type Flag = 0 | 1;

/**
 * 本地行结构。
 *
 * 和 `@tada/shared` 的实体相比多了两处客户端专属字段：
 * - `deleted`：墓碑标记，0/1
 * - `remote`：这一行是否曾经进入过推送负载、或从服务端拉取过。
 *   它只用于删除策略：从未尝试上传过的行可以直接物理删除，不需要推墓碑；
 *   进过一次推负载的行一律按「可能在服务端」处理，避免请求在途时删除导致对端复活。
 */
export interface ListRow {
  id: string;
  name: string;
  color: string | null;
  /**
   * 所属分组（侧栏分组显示）。可选是有意的：
   * - 旧版本写入的 IndexedDB 行没有这个字段，读出来是 undefined，读取处统一 `?? null` 归一为未分组；
   * - 不新增 Dexie 索引——分组聚合走内存过滤，数据量小。
   */
  groupId?: string | null;
  orderKey: string;
  hlc: string;
  createdAt: string;
  updatedAt: string;
  deleted: Flag;
  remote: Flag;
}

/** 列表分组：一层封顶（组中组不做），无颜色字段 */
export interface GroupRow {
  id: string;
  name: string;
  orderKey: string;
  hlc: string;
  createdAt: string;
  updatedAt: string;
  deleted: Flag;
  remote: Flag;
}

export interface TaskRow {
  id: string;
  listId: string;
  parentId: string | null;
  title: string;
  notes: string | null;
  done: Flag;
  doneAt: string | null;
  dueAt: string | null;
  /**
   * 星标（「重要」视图）。可选是有意的：
   * - 旧版本写入的 IndexedDB 行没有这个字段，读出来是 undefined，所有读取处用 `=== 1` 判断；
   * - 不新增 Dexie 索引、不 bump version——查询沿用 `.filter` 模式，新旧行混存无害。
   */
  starred?: Flag;
  /**
   * 我的一天（每日计划视图）成员日期：本地日期 YYYY-MM-DD。可选是有意的，理由同 starred；
   * 成员判定是「等于今天」——跨午夜旧值天然失配，每日清零不需要任何重置写入。
   */
  myDayAt?: string | null;
  /** 我的一天内的排序键，与 myDayAt 同写同清；不加索引，理由同上 */
  myDayOrderKey?: string | null;
  orderKey: string;
  hlc: string;
  createdAt: string;
  updatedAt: string;
  deleted: Flag;
  remote: Flag;
}

export interface MetaValues {
  deviceId: string;
  deviceName: string;
  token: string | null;
  lastSeq: number;
  lastSyncedAt: string | null;
  /** 本地 HLC 水位：启动时用来初始化时钟，防止时间回拨 / 重载后写出更旧的 HLC */
  lastHlc: string | null;
  /** 1 = 刚配对完：首次全量 pull 后把「服务端没有的本地行」重新入队补推 */
  pairReseed: Flag;
}

export type MetaKey = keyof MetaValues;

/**
 * 内置「任务」列表：固定 id 的普通 list 行，bootstrap 时缺了就补建，靠正常同步收敛到各端。
 * 它不进侧栏的用户列表区（侧栏固定入口显示），不可改名 / 删除 / 配色 / 排序；
 * 行内 name 只是数据占位，显示名一律走 `listDisplayName` 的 i18n 覆盖。
 */
export const TASKS_LIST_ID = '00000000-0000-4000-8000-000000000001';

export interface MetaRow {
  key: string;
  value: unknown;
}

export interface OutboxRow {
  /** `${entity}:${rowId}` */
  key: string;
  entity: 'lists' | 'groups' | 'tasks';
  rowId: string;
  hlc: string;
  queuedAt: number;
}

/**
 * 被服务端 4xx 拒绝、且重试也无法通过的「毒丸」条目。
 *
 * 记录后从 outbox 移除，避免整条同步被一条坏数据永久卡死；本地行保留，
 * 用户下次编辑会重新入队（若数据仍不合法会再次被隔离）。
 */
export interface QuarantineRow {
  /** 与 outbox 相同的 `${entity}:${rowId}` */
  key: string;
  entity: 'lists' | 'groups' | 'tasks';
  rowId: string;
  hlc: string;
  reason: string;
  quarantinedAt: number;
}

/**
 * 自定义壁纸：单行 blob（id 固定 'custom'），只存本机。
 *
 * 刻意不参与同步与备份：壁纸是一台设备的屏幕观感（与主题、语言同待遇），
 * 进协议就得动冻结的 API（不变量 6），进备份会把 MB 级图片塞进 JSON。
 */
export interface WallpaperRow {
  id: string;
  mime: string;
  blob: Blob;
  updatedAt: string;
}

export class TadaDb extends Dexie {
  lists!: Table<ListRow, string>;
  groups!: Table<GroupRow, string>;
  tasks!: Table<TaskRow, string>;
  meta!: Table<MetaRow, string>;
  outbox!: Table<OutboxRow, string>;
  quarantine!: Table<QuarantineRow, string>;
  wallpapers!: Table<WallpaperRow, string>;

  constructor(name = 'tada') {
    super(name);
    this.version(1).stores({
      // 索引是协议约定的一部分：listId / done / orderKey / queuedAt
      lists: 'id, orderKey',
      tasks: 'id, listId, done, orderKey',
      meta: 'key',
      outbox: 'key, queuedAt',
    });
    // v2：新增 quarantine 表，用于隔离被 4xx 拒绝的毒丸条目
    this.version(2).stores({
      lists: 'id, orderKey',
      tasks: 'id, listId, done, orderKey',
      meta: 'key',
      outbox: 'key, queuedAt',
      quarantine: 'key, quarantinedAt',
    });
    // v3：子任务按 parentId 建索引（顶层任务 parentId 为 null，不进索引）
    this.version(3).stores({
      lists: 'id, orderKey',
      tasks: 'id, listId, parentId, done, orderKey',
      meta: 'key',
      outbox: 'key, queuedAt',
      quarantine: 'key, quarantinedAt',
    });
    // v4：新增 groups 表（列表分组）。lists.groupId 不建索引——分组聚合走内存过滤
    this.version(4).stores({
      lists: 'id, orderKey',
      groups: 'id, orderKey',
      tasks: 'id, listId, parentId, done, orderKey',
      meta: 'key',
      outbox: 'key, queuedAt',
      quarantine: 'key, quarantinedAt',
    });
    // v5：新增 wallpapers 表（自定义壁纸 blob）。只存本机，不进同步 / 备份
    this.version(5).stores({
      lists: 'id, orderKey',
      groups: 'id, orderKey',
      tasks: 'id, listId, parentId, done, orderKey',
      meta: 'key',
      outbox: 'key, queuedAt',
      quarantine: 'key, quarantinedAt',
      wallpapers: 'id',
    });
  }
}

export function createDb(name?: string): TadaDb {
  return new TadaDb(name);
}

export async function getMeta<K extends MetaKey>(
  db: TadaDb,
  key: K,
): Promise<MetaValues[K] | undefined> {
  const row = await db.meta.get(key);
  return row?.value as MetaValues[K] | undefined;
}

export async function setMeta<K extends MetaKey>(
  db: TadaDb,
  key: K,
  value: MetaValues[K],
): Promise<void> {
  await db.meta.put({ key, value });
}
