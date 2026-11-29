import { describe, expect, it } from 'vitest';
import type { GroupRow, ListRow, TaskRow } from '../db/schema';
import type { MessageKey } from '../lib/i18n';
import type { MenuNode } from './ContextMenu';
import {
  buildGroupMenuItems,
  buildListMenuItems,
  buildSubtaskMenuItems,
  buildTaskMenuItems,
  type GroupMenuContext,
  type ListMenuContext,
  type SubtaskMenuContext,
  type TaskMenuContext,
} from './menuItems';

/**
 * 菜单构建器是纯函数，直接测条目装配逻辑：
 * 形态门槛（顶层 / 完成态）、回调缺省不渲染、目标排除与禁用态。
 * label 断言用 i18n key 本身（stub 的 t 原样返回 key），不测文案。
 */

const t = (key: MessageKey): string => key;

function makeTask(overrides: Partial<TaskRow> = {}): TaskRow {
  return {
    id: 'task-1',
    listId: 'list-1',
    parentId: null,
    title: '任务',
    notes: null,
    done: 0,
    doneAt: null,
    dueAt: null,
    starred: 0,
    myDayAt: null,
    myDayOrderKey: null,
    orderKey: 'a0',
    hlc: 'hlc-test',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    deleted: 0,
    remote: 0,
    ...overrides,
  };
}

function makeList(overrides: Partial<ListRow> = {}): ListRow {
  return {
    id: 'list-1',
    name: '工作',
    color: null,
    groupId: null,
    orderKey: 'a0',
    hlc: 'hlc-test',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    deleted: 0,
    remote: 0,
    ...overrides,
  };
}

function makeGroup(overrides: Partial<GroupRow> = {}): GroupRow {
  return {
    id: 'group-1',
    name: '项目',
    orderKey: 'a0',
    hlc: 'hlc-test',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    deleted: 0,
    remote: 0,
    ...overrides,
  };
}

/** 条目 label 序列（分隔线 / 子菜单标记化），便于整体断言装配 */
function labels(items: MenuNode[]): string[] {
  return items.flatMap((node) => {
    if (node.kind === 'separator') return ['---'];
    if (node.kind === 'submenu') return [`[${node.label}]`];
    return [node.label];
  });
}

const taskCtx: TaskMenuContext = {
  t,
  today: '2026-01-01',
  lists: [makeList(), makeList({ id: 'list-2', name: '私人', orderKey: 'a1' })],
  onToggleDone: () => {},
  onToggleStar: () => {},
  onToggleMyDay: () => {},
  onSetDue: () => {},
  onCreateList: () => {},
  onMove: () => {},
  onCopy: () => {},
  onCopyMarkdown: () => {},
  onDelete: () => {},
};

function findItem(items: MenuNode[], label: string): { disabled?: boolean; onSelect: () => void } {
  const node = items.find((candidate) => candidate.kind === 'item' && candidate.label === label);
  if (!node || node.kind !== 'item') throw new Error(`条目不存在: ${label}`);
  return node;
}

describe('buildTaskMenuItems', () => {
  it('未完成顶层任务：完整条目按示意顺序装配（重命名由 TaskRow 自行拼在最前）', () => {
    expect(labels(buildTaskMenuItems(makeTask(), taskCtx))).toEqual([
      'task.addToMyDay',
      'task.star',
      'task.markDone',
      '---',
      'task.dueToday',
      'task.dueTomorrow',
      'task.createList',
      '---',
      '[task.moveTo]',
      '[task.copyTo]',
      'task.copyMarkdown',
      '---',
      'task.delete',
    ]);
  });

  it('已完成任务：第三项变「标记为未完成」，我的一天与快捷截止消失', () => {
    const items = buildTaskMenuItems(
      makeTask({ done: 1, doneAt: '2026-01-01T00:00:00.000Z' }),
      taskCtx,
    );
    expect(labels(items)).toContain('task.markUndone');
    expect(labels(items)).not.toContain('task.addToMyDay');
    expect(labels(items)).not.toContain('task.dueToday');
    expect(labels(items)).not.toContain('task.dueTomorrow');
  });

  it('已在我的一天的任务：文案切到「移出」，方向参数取反', () => {
    let received: boolean | undefined;
    const items = buildTaskMenuItems(makeTask({ myDayAt: '2026-01-01' }), {
      ...taskCtx,
      onToggleMyDay: (added: boolean) => {
        received = added;
      },
    });
    findItem(items, 'task.removeFromMyDay').onSelect();
    expect(received).toBe(false);
  });

  it('子任务行：星标 / 我的一天 / 截止 / 建列表 / 移动 / 复制到列表不出现，复制为 Markdown 保留', () => {
    const items = buildTaskMenuItems(makeTask({ parentId: 'task-0' }), taskCtx);
    expect(labels(items)).toEqual(['task.markDone', '---', 'task.copyMarkdown', '---', 'task.delete']);
  });

  it('回调缺省时对应条目不渲染（CompletedView 场景：没有 onToggleMyDay）', () => {
    const items = buildTaskMenuItems(makeTask(), { ...taskCtx, onToggleMyDay: undefined });
    expect(labels(items)).not.toContain('task.addToMyDay');
    expect(labels(items)).toContain('task.markDone');
  });

  it('复制为 Markdown：回调缺省不渲染也不留空分隔线；没有其他列表时单独成区', () => {
    const without = buildTaskMenuItems(makeTask({ parentId: 'task-0' }), {
      ...taskCtx,
      onCopyMarkdown: undefined,
    });
    expect(labels(without)).toEqual(['task.markDone', '---', 'task.delete']);

    // 只有一个列表：没有移动 / 复制目标，复制为 Markdown 不依赖目标存在
    const single = buildTaskMenuItems(makeTask(), { ...taskCtx, lists: [makeList()] });
    expect(labels(single)).toEqual([
      'task.addToMyDay',
      'task.star',
      'task.markDone',
      '---',
      'task.dueToday',
      'task.dueTomorrow',
      'task.createList',
      '---',
      'task.copyMarkdown',
      '---',
      'task.delete',
    ]);
  });

  it('移动 / 复制目标排除当前列表', () => {
    const items = buildTaskMenuItems(makeTask({ listId: 'list-2' }), taskCtx);
    const moveTo = items.find(
      (node) => node.kind === 'submenu' && node.label === 'task.moveTo',
    );
    if (!moveTo || moveTo.kind !== 'submenu') throw new Error('移动到子菜单不存在');
    expect(moveTo.items.map((child) => (child.kind === 'item' ? child.label : ''))).toEqual([
      '工作',
    ]);
  });
});

describe('buildGroupMenuItems', () => {
  const groupCtx = (overrides: Partial<GroupMenuContext> = {}): GroupMenuContext => ({
    t,
    isFirst: false,
    isLast: false,
    onRename: () => {},
    onMove: () => {},
    onUngroup: () => {},
    ...overrides,
  });

  it('中间位置全量条目可用；第一位上移禁用、末位下移禁用', () => {
    expect(
      buildGroupMenuItems(makeGroup(), groupCtx()).filter(
        (node) => node.kind === 'item' && !node.disabled,
      ),
    ).toHaveLength(4);

    const first = buildGroupMenuItems(makeGroup(), groupCtx({ isFirst: true }));
    expect(findItem(first, 'common.moveUp').disabled).toBe(true);
    expect(findItem(first, 'common.moveDown').disabled).toBe(false);

    const last = buildGroupMenuItems(makeGroup(), groupCtx({ isLast: true }));
    expect(findItem(last, 'common.moveDown').disabled).toBe(true);
  });
});

describe('buildListMenuItems', () => {
  const listCtx = (overrides: Partial<ListMenuContext> = {}): ListMenuContext => ({
    t,
    isFirst: false,
    isLast: false,
    zones: [
      { id: null, name: 'list.ungroupedZone' },
      { id: 'group-1', name: '项目' },
      { id: 'group-2', name: '生活' },
    ],
    onMoveToZone: () => {},
    onMove: () => {},
    onDuplicate: () => {},
    onPrint: () => {},
    onDelete: () => {},
    ...overrides,
  });

  it('移动到子菜单排除当前所在区（分组内列表看不到本组）', () => {
    const items = buildListMenuItems(makeList({ groupId: 'group-1' }), listCtx());
    const submenu = items.find((node) => node.kind === 'submenu');
    if (!submenu || submenu.kind !== 'submenu') throw new Error('移动到子菜单不存在');
    expect(submenu.items.map((child) => (child.kind === 'item' ? child.label : ''))).toEqual([
      'list.ungroupedZone',
      '生活',
    ]);
  });

  it('目标区只有当前区时不渲染移动到（未分组唯一列表）', () => {
    const items = buildListMenuItems(makeList(), listCtx({ zones: [{ id: null, name: 'list.ungroupedZone' }] }));
    expect(labels(items)).not.toContain('[list.moveTo]');
  });
});

describe('buildSubtaskMenuItems', () => {
  it('按完成态切换文案；回调缺省时条目不出现', () => {
    const open = buildSubtaskMenuItems(makeTask(), {
      t,
      onToggleDone: () => {},
      onDelete: () => {},
    } satisfies SubtaskMenuContext);
    expect(labels(open)).toEqual(['task.markDone', '---', 'detail.deleteSubtask']);

    const done = buildSubtaskMenuItems(makeTask({ done: 1 }), { t, onToggleDone: () => {} });
    expect(labels(done)).toEqual(['task.markUndone']);

    expect(buildSubtaskMenuItems(makeTask(), { t })).toEqual([]);
  });
});
