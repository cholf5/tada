import { useMemo } from 'react';
import * as repo from '../db/repo';
import type { RepoDeps, TaskPatch } from '../db/repo';
import type { SyncEngine } from '../sync/engine';
import { getPrefs } from '../lib/prefs';
import type { View } from '../state/view';

export interface AppActions {
  createList(name: string, color?: string | null): Promise<string | null>;
  renameList(id: string, name: string): Promise<void>;
  setListColor(id: string, color: string | null): Promise<void>;
  deleteList(id: string): Promise<void>;
  reorderList(id: string, previousKey: string | null, nextKey: string | null): Promise<void>;
  /** 复制列表（模板式）：名字由调用方拼好副本后缀后传入 */
  duplicateList(id: string, name: string): Promise<string | null>;

  createGroup(name: string): Promise<string | null>;
  renameGroup(id: string, name: string): Promise<void>;
  deleteGroup(id: string): Promise<void>;
  reorderGroup(id: string, previousKey: string | null, nextKey: string | null): Promise<void>;
  setListGroup(
    id: string,
    groupId: string | null,
    previousKey: string | null,
    nextKey: string | null,
  ): Promise<void>;

  createTask(
    listId: string,
    title: string,
    options?: { dueAt?: string | null; myDay?: boolean },
  ): Promise<string | null>;
  createSubtask(parentId: string, title: string): Promise<string | null>;
  updateTask(id: string, patch: TaskPatch): Promise<void>;
  setTaskDone(id: string, done: boolean): Promise<void>;
  setTaskStarred(id: string, starred: boolean): Promise<void>;
  /** 加入 / 移出我的一天 */
  setTaskMyDay(id: string, added: boolean): Promise<void>;
  deleteTask(id: string): Promise<void>;
  moveTask(id: string, listId: string): Promise<void>;
  /** 复制任务（含子任务）到另一个列表 */
  copyTask(id: string, listId: string): Promise<void>;
  reorderTask(id: string, previousKey: string | null, nextKey: string | null): Promise<void>;
  /** 我的一天计划区内拖拽排序 */
  reorderMyDayTask(id: string, previousKey: string | null, nextKey: string | null): Promise<void>;
}

/** 所有写操作走这里：先落本地库，再通知同步引擎 1s 后推送 */
export function useActions(deps: RepoDeps, engine: SyncEngine): AppActions {
  return useMemo(() => {
    const notify = <T,>(promise: Promise<T>): Promise<T> =>
      promise.then((value) => {
        engine.notifyLocalChange();
        return value;
      });

    return {
      createList: (name, color) => notify(repo.createList(deps, name, color ?? null)),
      renameList: (id, name) => notify(repo.renameList(deps, id, name)),
      setListColor: (id, color) => notify(repo.setListColor(deps, id, color)),
      deleteList: (id) => notify(repo.deleteList(deps, id)),
      reorderList: (id, previousKey, nextKey) =>
        notify(repo.reorderList(deps, id, previousKey, nextKey)),
      duplicateList: (id, name) => notify(repo.duplicateList(deps, id, name)),
      createGroup: (name) => notify(repo.createGroup(deps, name)),
      renameGroup: (id, name) => notify(repo.renameGroup(deps, id, name)),
      deleteGroup: (id) => notify(repo.deleteGroup(deps, id)),
      reorderGroup: (id, previousKey, nextKey) =>
        notify(repo.reorderGroup(deps, id, previousKey, nextKey)),
      setListGroup: (id, groupId, previousKey, nextKey) =>
        notify(repo.setListGroup(deps, id, groupId, previousKey, nextKey)),
      createTask: (listId, title, options) =>
        notify(
          repo.createTask(deps, listId, title, {
            dueAt: options?.dueAt ?? null,
            myDay: options?.myDay,
            // 新任务落在头部还是尾部由本机偏好决定（repo 保持与偏好解耦）
            at: getPrefs().newTaskAtTop ? 'start' : 'end',
          }),
        ),
      createSubtask: (parentId, title) => notify(repo.createSubtask(deps, parentId, title)),
      updateTask: (id, patch) => notify(repo.updateTask(deps, id, patch)),
      setTaskDone: (id, done) => notify(repo.setTaskDone(deps, id, done)),
      setTaskStarred: (id, starred) => notify(repo.setTaskStarred(deps, id, starred)),
      setTaskMyDay: (id, added) => notify(repo.setTaskMyDay(deps, id, added)),
      deleteTask: (id) => notify(repo.deleteTask(deps, id)),
      moveTask: (id, listId) => notify(repo.moveTaskToList(deps, id, listId)),
      copyTask: (id, listId) => notify(repo.copyTaskToList(deps, id, listId)),
      reorderTask: (id, previousKey, nextKey) =>
        notify(repo.reorderTask(deps, id, previousKey, nextKey)),
      reorderMyDayTask: (id, previousKey, nextKey) =>
        notify(repo.reorderMyDayTask(deps, id, previousKey, nextKey)),
    };
  }, [deps, engine]);
}

export type { View };
