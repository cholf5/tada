/**
 * 服务端与客户端共用的实体结构。
 *
 * `id` 只出现在「一行」或「一次 change」上，`data` 里不含 id —— 这样
 * 客户端本地行和推送负载可以同一份类型往返。
 */

export interface List {
  id: string;
  name: string;
  color: string | null;
  /** 所属分组（侧栏分组显示）。可选：旧数据没有这个字段，缺省视为未分组 */
  groupId?: string | null;
  orderKey: string;
  createdAt: string;
  updatedAt: string;
}

/** 列表分组：一层封顶（组中组不做），无颜色字段 */
export interface Group {
  id: string;
  name: string;
  orderKey: string;
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: string;
  listId: string;
  parentId: string | null;
  title: string;
  notes: string | null;
  done: boolean;
  doneAt: string | null;
  dueAt: string | null;
  /** 星标（「重要」视图）。可选：旧数据没有这个字段，缺省视为 false */
  starred?: boolean;
  orderKey: string;
  createdAt: string;
  updatedAt: string;
}

export type ListData = Omit<List, 'id'>;
export type TaskData = Omit<Task, 'id'>;
export type GroupData = Omit<Group, 'id'>;

export const ENTITIES = ['lists', 'groups', 'tasks'] as const;
export type EntityName = (typeof ENTITIES)[number];

/** entity 名 → data 类型，供泛型工具使用 */
export interface EntityMap {
  lists: ListData;
  groups: GroupData;
  tasks: TaskData;
}
