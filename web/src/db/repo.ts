import { LIMITS } from '@tada/shared';
import { keyAtEnd, keyAtStart, keyBetween, maxKey, minKey } from './ordering';
import { dropOutbox, enqueueOutbox, outboxKey, splitOutboxKey } from './outbox';
import { TASKS_LIST_ID, type TadaDb, type Flag, type GroupRow, type ListRow, type TaskRow } from './schema';
import { toIsoDate } from '../lib/dates';
import { newId } from '../lib/ids';

export interface Clock {
  next(now?: number): string;
  /** 拉取到远端 HLC 后回灌，保证之后的本地写入严格大于它 */
  observe?(hlc: string): void;
}

export interface RepoDeps {
  db: TadaDb;
  clock: Clock;
  /** 便于测试注入固定时间 */
  now?: () => Date;
}

function timestamp(deps: RepoDeps): string {
  return (deps.now?.() ?? new Date()).toISOString();
}

/**
 * repo 层输入防御：把超出协议上限的文本截断。
 *
 * UI 的 maxLength 只是第一道防线（脚本、粘贴、旧数据都可能绕开），
 * 这里保证进入 outbox 的每一行都能通过 `@tada/shared` 的 schema，
 * 不会变成让整批 push 被 400 拒绝的毒丸。
 */
function clip(value: string, max: number): string {
  return value.length > max ? value.slice(0, max) : value;
}

function clipNotes(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  return clip(value, LIMITS.taskNotes);
}

/**
 * 墓碑或物理删除都要碰的表，统一声明避免 Dexie 事务表遗漏。
 *
 * `meta` 也必须在列：`clock.next()` 会把 lastHlc 水位落盘，而这一步发生在
 * 上面的事务里；漏掉 meta 会让 Dexie 抛 NotFoundError（曾被空 catch 吞掉，
 * 导致 lastHlc 从未真正写入）。
 */
const ALL_TABLES = (db: TadaDb) => [db.lists, db.groups, db.tasks, db.outbox, db.meta] as const;

/* ------------------------------------------------------------------ *
 * 列表
 * ------------------------------------------------------------------ */

export async function createList(
  deps: RepoDeps,
  name: string,
  color: string | null = null,
): Promise<string | null> {
  const trimmed = clip(name.trim(), LIMITS.listName);
  if (trimmed === '') return null;

  const { db, clock } = deps;
  const id = newId();
  const last = await db.lists.orderBy('orderKey').last();
  const orderKey = keyAtEnd(last?.orderKey ?? null);
  const ts = timestamp(deps);

  await db.transaction('rw', ALL_TABLES(db), async () => {
    const hlc = clock.next();
    const row: ListRow = {
      id,
      name: trimmed,
      color,
      orderKey,
      hlc,
      createdAt: ts,
      updatedAt: ts,
      deleted: 0,
      remote: 0,
    };
    await db.lists.put(row);
    await enqueueOutbox(db, 'lists', id, hlc);
  });

  return id;
}

export async function renameList(deps: RepoDeps, id: string, name: string): Promise<void> {
  const trimmed = clip(name.trim(), LIMITS.listName);
  if (trimmed === '') return;

  const { db, clock } = deps;
  await db.transaction('rw', ALL_TABLES(db), async () => {
    const row = await db.lists.get(id);
    if (!row || row.deleted === 1 || row.name === trimmed) return;
    const hlc = clock.next();
    await db.lists.put({ ...row, name: trimmed, hlc, updatedAt: timestamp(deps) });
    await enqueueOutbox(db, 'lists', id, hlc);
  });
}

export async function setListColor(
  deps: RepoDeps,
  id: string,
  color: string | null,
): Promise<void> {
  const { db, clock } = deps;
  await db.transaction('rw', ALL_TABLES(db), async () => {
    const row = await db.lists.get(id);
    if (!row || row.deleted === 1 || row.color === color) return;
    const hlc = clock.next();
    await db.lists.put({ ...row, color, hlc, updatedAt: timestamp(deps) });
    await enqueueOutbox(db, 'lists', id, hlc);
  });
}

export async function reorderList(
  deps: RepoDeps,
  id: string,
  previousKey: string | null,
  nextKey: string | null,
): Promise<void> {
  const { db, clock } = deps;
  await db.transaction('rw', ALL_TABLES(db), async () => {
    const row = await db.lists.get(id);
    if (!row || row.deleted === 1) return;
    const orderKey = keyBetween(previousKey, nextKey);
    if (orderKey === row.orderKey) return;
    const hlc = clock.next();
    await db.lists.put({ ...row, orderKey, hlc, updatedAt: timestamp(deps) });
    await enqueueOutbox(db, 'lists', id, hlc);
  });
}

/**
 * 删除列表。
 *
 * - 从未上传过的列表：本地物理删除（连同列表内的任务），不产生网络流量。
 * - 已上传过的列表：写墓碑，并把列表下所有未删除任务一起写墓碑、入 outbox；
 *   否则这些任务在服务端永久残留，其他设备也永远拉不到它们的删除。
 *   全部在同一个 Dexie 事务里完成。
 */
export async function deleteList(deps: RepoDeps, id: string): Promise<void> {
  const { db, clock } = deps;
  await db.transaction('rw', ALL_TABLES(db), async () => {
    const row = await db.lists.get(id);
    if (!row) return;

    if (row.remote === 0) {
      await db.lists.delete(id);
      await dropOutbox(db, 'lists', id);
      const tasks = await db.tasks.where('listId').equals(id).toArray();
      for (const task of tasks) {
        await deleteTaskInTransaction(deps, task);
      }
      return;
    }

    const hlc = clock.next();
    await db.lists.put({ ...row, deleted: 1, hlc, updatedAt: timestamp(deps) });
    await enqueueOutbox(db, 'lists', id, hlc);

    // 列表删掉后其任务在 UI 里不可见，但服务端不会自动级联；逐条标记删除。
    // 从未上传过的任务仍走物理删除，避免为服务端根本不知道的行推墓碑。
    const tasks = await db.tasks.where('listId').equals(id).toArray();
    for (const task of tasks) {
      if (task.deleted === 1) continue;
      await deleteTaskInTransaction(deps, task);
    }
  });
}

/**
 * 补建内置「任务」列表（我的一天里直接新建的落点）。
 *
 * 固定 id 的普通 list 行：首次启动（或升级到本版本）时缺了就补，幂等；
 * 靠正常同步收敛到其他设备。行内 name 只是数据占位，显示名走 i18n 覆盖。
 */
export async function ensureTasksList(
  db: TadaDb,
  clock: Clock,
  now: Date = new Date(),
): Promise<void> {
  const existing = await db.lists.get(TASKS_LIST_ID);
  if (existing && existing.deleted === 0) return;

  await db.transaction('rw', ALL_TABLES(db), async () => {
    // 事务内重读：多标签页同时启动时可能已经建好
    const current = await db.lists.get(TASKS_LIST_ID);
    if (current && current.deleted === 0) return;
    const hlc = clock.next();
    const last = await db.lists.orderBy('orderKey').last();
    const row: ListRow = {
      id: TASKS_LIST_ID,
      name: 'Tasks',
      color: null,
      // 排序键对「任务」无实际用途（不进用户列表区、不可排序），合法即可
      orderKey: keyAtEnd(last?.orderKey ?? null),
      hlc,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      deleted: 0,
      remote: 0,
    };
    await db.lists.put(row);
    await enqueueOutbox(db, 'lists', TASKS_LIST_ID, hlc);
  });
}

/**
 * 复制列表（右键菜单）：模板式复制。
 *
 * - 新列表沿用原列表的颜色与分组，名字由调用方传入（UI 层拼「副本」后缀），
 *   落位在原列表所在区（未分组 / 所属分组）内紧跟其后；
 * - 任务连同子任务一起复制：保留标题 / 备注 / 截止 / 星标与区内相对顺序，
 *   完成状态重置为未完成，我的一天归属清除（复制出来的任务不应自动进当天计划）；
 * - 全部行新 id、remote: 0（按从未上传过的全新数据推送），每行一个 hlc、一条 outbox。
 */
export async function duplicateList(
  deps: RepoDeps,
  id: string,
  name: string,
): Promise<string | null> {
  const { db, clock } = deps;
  const trimmed = clip(name.trim(), LIMITS.listName);
  if (trimmed === '') return null;
  const clonedId = newId();
  const ts = timestamp(deps);

  const created = await db.transaction('rw', ALL_TABLES(db), async () => {
    const source = await db.lists.get(id);
    if (!source || source.deleted === 1) return null;

    // 同区落位：插在原列表与它的下一个同区邻居之间
    const zone = (await db.lists.orderBy('orderKey').toArray()).filter(
      (row) => row.deleted === 0 && (row.groupId ?? null) === (source.groupId ?? null),
    );
    const index = zone.findIndex((row) => row.id === id);
    const nextKey = index >= 0 && index + 1 < zone.length ? zone[index + 1]!.orderKey : null;
    const orderKey = keyBetween(source.orderKey, nextKey);

    const hlc = clock.next();
    const row: ListRow = {
      id: clonedId,
      name: trimmed,
      color: source.color,
      groupId: source.groupId ?? null,
      orderKey,
      hlc,
      createdAt: ts,
      updatedAt: ts,
      deleted: 0,
      remote: 0,
    };
    await db.lists.put(row);
    await enqueueOutbox(db, 'lists', clonedId, hlc);

    // 任务先复制顶层再复制子任务：子任务的 parentId 要映射到新父 id
    const tasks = await db.tasks.where('listId').equals(id).toArray();
    const live = tasks.filter((task) => task.deleted === 0);
    const idMap = new Map<string, string>();
    for (const task of live) {
      if (task.parentId !== null) continue;
      const taskId = newId();
      idMap.set(task.id, taskId);
      await putCopiedTask(deps, task, { id: taskId, parentId: null, listId: clonedId }, ts);
    }
    for (const task of live) {
      if (task.parentId === null) continue;
      const parentId = task.parentId !== null ? idMap.get(task.parentId) : undefined;
      // 悬空子任务（父任务已被删除）不复制
      if (!parentId) continue;
      await putCopiedTask(deps, task, { id: newId(), parentId, listId: clonedId }, ts);
    }
    return clonedId;
  });

  return created;
}

/* ------------------------------------------------------------------ *
 * 分组
 * ------------------------------------------------------------------ */

export async function createGroup(deps: RepoDeps, name: string): Promise<string | null> {
  const trimmed = clip(name.trim(), LIMITS.groupName);
  if (trimmed === '') return null;

  const { db, clock } = deps;
  const id = newId();
  const last = await db.groups.orderBy('orderKey').last();
  const orderKey = keyAtEnd(last?.orderKey ?? null);
  const ts = timestamp(deps);

  await db.transaction('rw', ALL_TABLES(db), async () => {
    const hlc = clock.next();
    const row: GroupRow = {
      id,
      name: trimmed,
      orderKey,
      hlc,
      createdAt: ts,
      updatedAt: ts,
      deleted: 0,
      remote: 0,
    };
    await db.groups.put(row);
    await enqueueOutbox(db, 'groups', id, hlc);
  });

  return id;
}

export async function renameGroup(deps: RepoDeps, id: string, name: string): Promise<void> {
  const trimmed = clip(name.trim(), LIMITS.groupName);
  if (trimmed === '') return;

  const { db, clock } = deps;
  await db.transaction('rw', ALL_TABLES(db), async () => {
    const row = await db.groups.get(id);
    if (!row || row.deleted === 1 || row.name === trimmed) return;
    const hlc = clock.next();
    await db.groups.put({ ...row, name: trimmed, hlc, updatedAt: timestamp(deps) });
    await enqueueOutbox(db, 'groups', id, hlc);
  });
}

export async function reorderGroup(
  deps: RepoDeps,
  id: string,
  previousKey: string | null,
  nextKey: string | null,
): Promise<void> {
  const { db, clock } = deps;
  await db.transaction('rw', ALL_TABLES(db), async () => {
    const row = await db.groups.get(id);
    if (!row || row.deleted === 1) return;
    const orderKey = keyBetween(previousKey, nextKey);
    if (orderKey === row.orderKey) return;
    const hlc = clock.next();
    await db.groups.put({ ...row, orderKey, hlc, updatedAt: timestamp(deps) });
    await enqueueOutbox(db, 'groups', id, hlc);
  });
}

/**
 * 删除分组：组内列表全部回到未分组，不删列表。
 *
 * - 从未上传过的分组：本地物理删除，不产生网络流量；
 * - 已上传过的分组：写墓碑（服务端不级联清 groupId，各端删组时自己归位组内列表）；
 * - 组内列表逐个清 groupId，各自新 hlc、入 outbox，全部在同一个 Dexie 事务里完成。
 */
export async function deleteGroup(deps: RepoDeps, id: string): Promise<void> {
  const { db, clock } = deps;
  await db.transaction('rw', ALL_TABLES(db), async () => {
    const row = await db.groups.get(id);
    if (!row) return;

    // 先收集成员再动组行：事务内两次查询之间不会有其他写入
    const members = await db.lists.filter((list) => list.deleted === 0 && list.groupId === id).toArray();

    if (row.remote === 0) {
      await db.groups.delete(id);
      await dropOutbox(db, 'groups', id);
    } else {
      const hlc = clock.next();
      await db.groups.put({ ...row, deleted: 1, hlc, updatedAt: timestamp(deps) });
      await enqueueOutbox(db, 'groups', id, hlc);
    }

    for (const list of members) {
      const hlc = clock.next();
      await db.lists.put({ ...list, groupId: null, hlc, updatedAt: timestamp(deps) });
      await enqueueOutbox(db, 'lists', list.id, hlc);
    }
  });
}

/**
 * 把列表移进 / 移出分组，同时落位：一次写、一个 hlc、一条 outbox。
 *
 * groupId 非空但组不存在或已删除时不写——对端并发删组的竞态下，
 * 宁可让这次拖动落空，也不写出悬空引用。
 */
export async function setListGroup(
  deps: RepoDeps,
  id: string,
  groupId: string | null,
  previousKey: string | null,
  nextKey: string | null,
): Promise<void> {
  const { db, clock } = deps;
  await db.transaction('rw', ALL_TABLES(db), async () => {
    const row = await db.lists.get(id);
    if (!row || row.deleted === 1) return;
    if (groupId !== null) {
      const group = await db.groups.get(groupId);
      if (!group || group.deleted === 1) return;
    }
    const orderKey = keyBetween(previousKey, nextKey);
    if (row.groupId === groupId && orderKey === row.orderKey) return;
    const hlc = clock.next();
    await db.lists.put({ ...row, groupId, orderKey, hlc, updatedAt: timestamp(deps) });
    await enqueueOutbox(db, 'lists', id, hlc);
  });
}

/* ------------------------------------------------------------------ *
 * 任务
 * ------------------------------------------------------------------ */

async function firstTaskKey(
  db: TadaDb,
  listId: string,
  at: 'start' | 'end' = 'start',
): Promise<string> {
  const rows = await db.tasks.where('listId').equals(listId).toArray();
  // 只参考顶层任务的排序键：子任务自己有一套顺序，不应影响新任务的插入位置
  const keys = rows.filter((r) => r.parentId === null).map((r) => r.orderKey);
  return at === 'start' ? keyAtStart(minKey(keys)) : keyAtEnd(maxKey(keys));
}

export async function createTask(
  deps: RepoDeps,
  listId: string,
  title: string,
  options: { notes?: string | null; dueAt?: string | null; myDay?: boolean; at?: 'start' | 'end' } = {},
): Promise<string | null> {
  const trimmed = clip(title.trim(), LIMITS.taskTitle);
  if (trimmed === '') return null;

  const { db, clock } = deps;
  // 内置「任务」列表可能在会话中途被远端墓碑拉删（旧版客户端当普通列表删了）：
  // 顺带补建，避免产出落在无行 listId 上的孤儿任务。行健在时只是一次主键查询。
  if (listId === TASKS_LIST_ID) await ensureTasksList(db, clock);
  const orderKey = await firstTaskKey(db, listId, options.at ?? 'start');
  const id = newId();
  const ts = timestamp(deps);
  const today = toIsoDate(new Date(ts));
  // 直接在我的一天里新建时，同一次写里带上成员标记，追加到当天计划区末尾
  const myDayOrderKey = options.myDay ? await myDayEndKey(db, today) : null;

  await db.transaction('rw', ALL_TABLES(db), async () => {
    const hlc = clock.next();
    const row: TaskRow = {
      id,
      listId,
      parentId: null,
      title: trimmed,
      notes: clipNotes(options.notes),
      done: 0,
      doneAt: null,
      dueAt: options.dueAt ?? null,
      // 新行统一显式带上星标，避免「半新半旧」的行有的有字段有的没有
      starred: 0,
      myDayAt: options.myDay ? today : null,
      myDayOrderKey,
      orderKey,
      hlc,
      createdAt: ts,
      updatedAt: ts,
      deleted: 0,
      remote: 0,
    };
    await db.tasks.put(row);
    await enqueueOutbox(db, 'tasks', id, hlc);
  });

  return id;
}

/**
 * 在某个顶层任务下创建子任务（只支持一层）。
 *
 * - 子任务继承父任务的 listId，追加到现有子任务末尾；
 * - 父任务已完成时先把它重新打开，否则会出现「父任务已完成、子任务未完成」；
 * - 父任务不存在、已删除或本身就是子任务时不创建。
 */
export async function createSubtask(
  deps: RepoDeps,
  parentId: string,
  title: string,
): Promise<string | null> {
  const trimmed = clip(title.trim(), LIMITS.taskTitle);
  if (trimmed === '') return null;

  const { db, clock } = deps;
  const id = newId();
  const ts = timestamp(deps);

  const parent = await db.tasks.get(parentId);
  if (!parent || parent.deleted === 1 || parent.parentId !== null) return null;

  const created = await db.transaction('rw', ALL_TABLES(db), async () => {
    // 事务内重读父任务：上面的查询之后它可能已被删除或被同步覆盖
    const current = await db.tasks.get(parentId);
    if (!current || current.deleted === 1 || current.parentId !== null) return false;

    const siblings = await db.tasks.where('parentId').equals(parentId).toArray();
    const orderKey = keyAtEnd(maxKey(siblings.map((row) => row.orderKey)));

    if (current.done === 1) {
      const reopenHlc = clock.next();
      await db.tasks.put({ ...current, done: 0, doneAt: null, hlc: reopenHlc, updatedAt: ts });
      await enqueueOutbox(db, 'tasks', parentId, reopenHlc);
    }

    const hlc = clock.next();
    const row: TaskRow = {
      id,
      listId: current.listId,
      parentId,
      title: trimmed,
      notes: null,
      done: 0,
      doneAt: null,
      dueAt: null,
      // 子任务不出星标（跟随父任务），也不出我的一天标记，新行统一显式置空
      starred: 0,
      myDayAt: null,
      myDayOrderKey: null,
      orderKey,
      hlc,
      createdAt: ts,
      updatedAt: ts,
      deleted: 0,
      remote: 0,
    };
    await db.tasks.put(row);
    await enqueueOutbox(db, 'tasks', id, hlc);
    return true;
  });

  return created ? id : null;
}

export type TaskPatch = Partial<Pick<TaskRow, 'title' | 'notes' | 'dueAt' | 'parentId'>>;

export async function updateTask(
  deps: RepoDeps,
  id: string,
  patch: TaskPatch,
): Promise<void> {
  const { db, clock } = deps;
  await db.transaction('rw', ALL_TABLES(db), async () => {
    const row = await db.tasks.get(id);
    if (!row || row.deleted === 1) return;

    const next: TaskRow = { ...row };
    if (patch.title !== undefined) {
      const title = clip(patch.title.trim(), LIMITS.taskTitle);
      if (title === '') return;
      next.title = title;
    }
    if (patch.notes !== undefined) next.notes = clipNotes(patch.notes);
    if (patch.dueAt !== undefined) next.dueAt = patch.dueAt;
    if (patch.parentId !== undefined) {
      if (patch.parentId === null) {
        next.parentId = null;
      } else {
        // 只允许挂在同列表的顶层任务下：禁止自引用、多层嵌套、跨列表挂载，
        // 也禁止把「自己已有子任务」的任务变成子任务（会变成多层）
        if (patch.parentId === id) return;
        const parent = await db.tasks.get(patch.parentId);
        if (
          !parent ||
          parent.deleted === 1 ||
          parent.parentId !== null ||
          parent.listId !== row.listId
        ) {
          return;
        }
        const children = await db.tasks.where('parentId').equals(id).toArray();
        if (children.some((child) => child.deleted === 0)) return;
        next.parentId = patch.parentId;
      }
    }

    const unchanged =
      next.title === row.title &&
      next.notes === row.notes &&
      next.dueAt === row.dueAt &&
      next.parentId === row.parentId;
    if (unchanged) return;

    const hlc = clock.next();
    await db.tasks.put({ ...next, hlc, updatedAt: timestamp(deps) });
    await enqueueOutbox(db, 'tasks', id, hlc);
  });
}

export async function setTaskDone(deps: RepoDeps, id: string, done: boolean): Promise<void> {
  const { db, clock } = deps;
  await db.transaction('rw', ALL_TABLES(db), async () => {
    const row = await db.tasks.get(id);
    if (!row || row.deleted === 1) return;

    const target: Flag = done ? 1 : 0;
    const ts = timestamp(deps);

    if (row.done !== target) {
      const hlc = clock.next();
      await db.tasks.put({
        ...row,
        done: target,
        doneAt: done ? ts : null,
        hlc,
        updatedAt: ts,
      });
      await enqueueOutbox(db, 'tasks', id, hlc);
    }

    // 完成顶层任务时把未完成的子任务一起完成（UI 会在调用前提示确认）；
    // 取消完成不反向恢复子任务，否则用户单独勾掉的子任务会被父任务重置。
    if (!done || row.parentId !== null) return;

    const children = await db.tasks.where('parentId').equals(id).toArray();
    for (const child of children) {
      if (child.deleted === 1 || child.done === 1) continue;
      const childHlc = clock.next();
      await db.tasks.put({ ...child, done: 1, doneAt: ts, hlc: childHlc, updatedAt: ts });
      await enqueueOutbox(db, 'tasks', child.id, childHlc);
    }
  });
}

/**
 * 切换星标（「重要」视图）。写法镜像 setTaskDone：同事务、clock.next、enqueueOutbox，
 * 但无子任务级联——子任务不出星标，重要视图只看顶层任务。
 */
export async function setTaskStarred(
  deps: RepoDeps,
  id: string,
  starred: boolean,
): Promise<void> {
  const { db, clock } = deps;
  await db.transaction('rw', ALL_TABLES(db), async () => {
    const row = await db.tasks.get(id);
    if (!row || row.deleted === 1) return;

    const target: Flag = starred ? 1 : 0;
    // 旧版本写入的行可能没有 starred 字段（undefined）：先归一再比较，避免 undefined 陷阱
    if ((row.starred ?? 0) === target) return;

    const hlc = clock.next();
    await db.tasks.put({ ...row, starred: target, hlc, updatedAt: timestamp(deps) });
    await enqueueOutbox(db, 'tasks', id, hlc);
  });
}

/** 我的一天计划区的追加位置：现有当天成员的最大排序键之后（旧日期残留不参与）。 */
async function myDayEndKey(db: TadaDb, today: string): Promise<string> {
  const rows = await db.tasks
    .filter((task) => task.deleted === 0 && task.myDayAt === today)
    .toArray();
  return keyAtEnd(maxKey(rows.map((row) => row.myDayOrderKey ?? '')));
}

/**
 * 加入 / 移出我的一天（每日计划视图）。
 *
 * - 成员判定是 `myDayAt === 今天`：跨午夜旧值天然失配即视为已清零，
 *   不需要任何跨天重置写入，任务本体留在原列表；
 * - 加入时追加到当天计划区末尾（排序键取现有成员最大值之后）；
 * - 子任务不出现在我的一天（聚合视图只看顶层任务），直接忽略。
 */
export async function setTaskMyDay(deps: RepoDeps, id: string, added: boolean): Promise<void> {
  const { db, clock } = deps;
  const ts = timestamp(deps);
  const today = toIsoDate(new Date(ts));

  await db.transaction('rw', ALL_TABLES(db), async () => {
    const row = await db.tasks.get(id);
    if (!row || row.deleted === 1 || row.parentId !== null) return;

    if (added) {
      if (row.myDayAt === today) return;
      const orderKey = await myDayEndKey(db, today);
      const hlc = clock.next();
      await db.tasks.put({ ...row, myDayAt: today, myDayOrderKey: orderKey, hlc, updatedAt: ts });
      await enqueueOutbox(db, 'tasks', id, hlc);
      return;
    }

    // 旧版本写入的行可能没有这两个字段（undefined）：先归一再比较
    if ((row.myDayAt ?? null) === null && (row.myDayOrderKey ?? null) === null) return;
    const hlc = clock.next();
    await db.tasks.put({ ...row, myDayAt: null, myDayOrderKey: null, hlc, updatedAt: ts });
    await enqueueOutbox(db, 'tasks', id, hlc);
  });
}

/**
 * 我的一天计划区内拖拽排序：只写 myDayOrderKey，不影响任务在原列表的位置。
 * 不在当天我的一天的行（含旧日期残留）不响应排序。
 */
export async function reorderMyDayTask(
  deps: RepoDeps,
  id: string,
  previousKey: string | null,
  nextKey: string | null,
): Promise<void> {
  const { db, clock } = deps;
  await db.transaction('rw', ALL_TABLES(db), async () => {
    const row = await db.tasks.get(id);
    if (!row || row.deleted === 1 || (row.myDayAt ?? null) === null) return;
    const orderKey = keyBetween(previousKey, nextKey);
    if (orderKey === (row.myDayOrderKey ?? null)) return;
    const hlc = clock.next();
    await db.tasks.put({ ...row, myDayOrderKey: orderKey, hlc, updatedAt: timestamp(deps) });
    await enqueueOutbox(db, 'tasks', id, hlc);
  });
}

export async function moveTaskToList(
  deps: RepoDeps,
  id: string,
  listId: string,
): Promise<void> {
  const { db, clock } = deps;
  const orderKey = await firstTaskKey(db, listId);
  await db.transaction('rw', ALL_TABLES(db), async () => {
    const row = await db.tasks.get(id);
    // 子任务跟随父任务移动，不允许单独换列表
    if (!row || row.deleted === 1 || row.listId === listId || row.parentId !== null) return;
    const ts = timestamp(deps);
    const hlc = clock.next();
    await db.tasks.put({ ...row, listId, orderKey, hlc, updatedAt: ts });
    await enqueueOutbox(db, 'tasks', id, hlc);

    // 子任务必须和父任务在同一个列表里，否则 UI 里会找不到它们
    const children = await db.tasks.where('parentId').equals(id).toArray();
    for (const child of children) {
      if (child.deleted === 1) continue;
      const childHlc = clock.next();
      await db.tasks.put({ ...child, listId, hlc: childHlc, updatedAt: ts });
      await enqueueOutbox(db, 'tasks', child.id, childHlc);
    }
  });
}

export async function reorderTask(
  deps: RepoDeps,
  id: string,
  previousKey: string | null,
  nextKey: string | null,
): Promise<void> {
  const { db, clock } = deps;
  await db.transaction('rw', ALL_TABLES(db), async () => {
    const row = await db.tasks.get(id);
    if (!row || row.deleted === 1) return;
    const orderKey = keyBetween(previousKey, nextKey);
    if (orderKey === row.orderKey) return;
    const hlc = clock.next();
    await db.tasks.put({ ...row, orderKey, hlc, updatedAt: timestamp(deps) });
    await enqueueOutbox(db, 'tasks', id, hlc);
  });
}

/**
 * 复制一行任务（右键菜单的复制列表 / 复制任务共用）。
 *
 * 模板式语义：保留标题 / 备注 / 截止 / 星标与区内相对顺序（orderKey 原样带走，
 * 跨列表 / 跨容器不冲突），完成状态重置为未完成，我的一天归属清除。
 * 全部行 remote: 0，按从未上传过的全新数据推送。调用方必须已经处在事务里。
 */
async function putCopiedTask(
  deps: RepoDeps,
  source: TaskRow,
  overrides: { id: string; parentId: string | null; listId: string; orderKey?: string },
  ts: string,
): Promise<void> {
  const { db, clock } = deps;
  const hlc = clock.next();
  const copy: TaskRow = {
    ...source,
    id: overrides.id,
    listId: overrides.listId,
    parentId: overrides.parentId,
    orderKey: overrides.orderKey ?? source.orderKey,
    done: 0,
    doneAt: null,
    myDayAt: null,
    myDayOrderKey: null,
    hlc,
    createdAt: ts,
    updatedAt: ts,
    deleted: 0,
    remote: 0,
  };
  await db.tasks.put(copy);
  await enqueueOutbox(db, 'tasks', overrides.id, hlc);
}

/**
 * 把任务复制到另一个列表（右键菜单）：连同子任务一起复制，落在目标列表顶部。
 * 只支持顶层任务——子任务跟随父任务，不单独复制。
 */
export async function copyTaskToList(
  deps: RepoDeps,
  id: string,
  targetListId: string,
): Promise<void> {
  const { db } = deps;
  const ts = timestamp(deps);
  await db.transaction('rw', ALL_TABLES(db), async () => {
    const source = await db.tasks.get(id);
    if (!source || source.deleted === 1 || source.parentId !== null) return;
    const target = await db.lists.get(targetListId);
    if (!target || target.deleted === 1 || target.id === source.listId) return;
    const orderKey = await firstTaskKey(db, targetListId);

    const taskId = newId();
    await putCopiedTask(deps, source, { id: taskId, parentId: null, listId: targetListId, orderKey }, ts);

    const children = await db.tasks.where('parentId').equals(id).toArray();
    for (const child of children) {
      if (child.deleted === 1) continue;
      await putCopiedTask(deps, child, { id: newId(), parentId: taskId, listId: targetListId }, ts);
    }
  });
}

export async function deleteTask(deps: RepoDeps, id: string): Promise<void> {
  const { db } = deps;
  await db.transaction('rw', ALL_TABLES(db), async () => {
    const row = await db.tasks.get(id);
    if (!row) return;
    await deleteTaskInTransaction(deps, row);
  });
}

/** 调用方必须已经处在 lists/tasks/outbox 事务里。顶层任务会级联删除子任务。 */
async function deleteTaskInTransaction(
  deps: RepoDeps,
  row: TaskRow,
  depth = 0,
): Promise<void> {
  const { db, clock } = deps;

  // 事务内重读：级联或批量删除时，传进来的 row 可能已经被前面的调用删掉了
  const current = await db.tasks.get(row.id);
  if (!current || current.deleted === 1) return;

  if (depth === 0) {
    const children = await db.tasks.where('parentId').equals(current.id).toArray();
    for (const child of children) {
      if (child.deleted === 1) continue;
      await deleteTaskInTransaction(deps, child, 1);
    }
  }

  if (current.remote === 0) {
    await db.tasks.delete(current.id);
    await dropOutbox(db, 'tasks', current.id);
    return;
  }
  const hlc = clock.next();
  await db.tasks.put({ ...current, deleted: 1, hlc, updatedAt: timestamp(deps) });
  await enqueueOutbox(db, 'tasks', current.id, hlc);
}

/* ------------------------------------------------------------------ *
 * 通用辅助
 * ------------------------------------------------------------------ */

/** 未删除列表，按 orderKey 排序 */
export async function liveLists(db: TadaDb): Promise<ListRow[]> {
  const rows = await db.lists.orderBy('orderKey').toArray();
  return rows.filter((row) => row.deleted === 0);
}

/** 未删除分组，按 orderKey 排序 */
export async function liveGroups(db: TadaDb): Promise<GroupRow[]> {
  const rows = await db.groups.orderBy('orderKey').toArray();
  return rows.filter((row) => row.deleted === 0);
}

/** 某列表内某状态的未删除顶层任务，按 orderKey 排序（子任务只在详情里展示） */
export async function tasksInList(
  db: TadaDb,
  listId: string,
  done: boolean,
): Promise<TaskRow[]> {
  const rows = await db.tasks.where('listId').equals(listId).toArray();
  const target: Flag = done ? 1 : 0;
  return rows
    .filter((row) => row.deleted === 0 && row.done === target && row.parentId === null)
    .sort(byOrderKey);
}

/** 某个任务的未删除子任务，按 orderKey 排序（只支持一层） */
export async function subtasksOf(db: TadaDb, parentId: string): Promise<TaskRow[]> {
  const rows = await db.tasks.where('parentId').equals(parentId).toArray();
  return rows.filter((row) => row.deleted === 0).sort(byOrderKey);
}

export function byOrderKey(a: { orderKey: string }, b: { orderKey: string }): number {
  return a.orderKey < b.orderKey ? -1 : a.orderKey > b.orderKey ? 1 : 0;
}

export { outboxKey, splitOutboxKey, maxKey };
