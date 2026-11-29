import { describe, expect, it, vi } from 'vitest';
import type { TadaDb, TaskRow } from '../db/schema';
import type { AppActions } from '../state/actions';
import { makeTaskHandlers, pendingSubtasks } from './taskHandlers';

describe('完成父任务前的子任务确认', () => {
  it('还有未完成子任务时返回需要确认的数量', () => {
    expect(pendingSubtasks({ done: 0 }, { total: 3, done: 1 })).toBe(2);
  });

  it('子任务全部完成或没有子任务时不需要确认', () => {
    expect(pendingSubtasks({ done: 0 }, { total: 3, done: 3 })).toBe(0);
    expect(pendingSubtasks({ done: 0 }, undefined)).toBe(0);
  });

  it('取消完成父任务时不需要确认', () => {
    expect(pendingSubtasks({ done: 1 }, { total: 3, done: 0 })).toBe(0);
  });
});

describe('行内重命名', () => {
  it('去空白后调用 updateTask；空标题或未改动不写库', () => {
    const updateTask = vi.fn(async () => undefined);
    const actions = { updateTask } as unknown as AppActions;
    const handlers = makeTaskHandlers(actions, {} as TadaDb, () => undefined);
    const task = { id: 'task-1', title: '旧标题' } as TaskRow;

    handlers.onRename(task, '  新标题  ');
    expect(updateTask).toHaveBeenCalledWith('task-1', { title: '新标题' });

    updateTask.mockClear();
    handlers.onRename(task, '   ');
    handlers.onRename(task, '旧标题');
    expect(updateTask).not.toHaveBeenCalled();
  });
});

describe('我的一天切换', () => {
  it('目标态由调用方显式传入并透传给 setTaskMyDay；子任务拦截', () => {
    const setTaskMyDay = vi.fn(async () => undefined);
    const actions = { setTaskMyDay } as unknown as AppActions;
    const handlers = makeTaskHandlers(actions, {} as TadaDb, () => undefined);

    // 方向不在 handler 里现场判定：跨午夜后调用方按渲染态取反，避免与菜单文案脱节
    handlers.onToggleMyDay({ id: 'task-1', parentId: null } as TaskRow, true);
    expect(setTaskMyDay).toHaveBeenCalledWith('task-1', true);

    handlers.onToggleMyDay({ id: 'task-1', parentId: null } as TaskRow, false);
    expect(setTaskMyDay).toHaveBeenLastCalledWith('task-1', false);

    setTaskMyDay.mockClear();
    handlers.onToggleMyDay({ id: 'task-2', parentId: 'task-1' } as TaskRow, true);
    expect(setTaskMyDay).not.toHaveBeenCalled();
  });
});

describe('复制为 Markdown', () => {
  it('拼好文本写入剪贴板（子任务路径不查库）', async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const actions = {} as unknown as AppActions;
    const handlers = makeTaskHandlers(actions, {} as TadaDb, () => undefined);

    handlers.onCopyMarkdown({
      id: 'task-1',
      parentId: 'p-1',
      title: '子任务',
      notes: null,
      done: 0,
    } as TaskRow);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(writeText).toHaveBeenCalledWith('# 子任务');
    vi.unstubAllGlobals();
  });
});
