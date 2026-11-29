import { describe, expect, it } from 'vitest';
import { TASKS_LIST_ID, type ListRow } from '../db/schema';
import type { MessageKey } from './i18n';
import { listDisplayName } from './listName';

const TS = '2026-01-01T00:00:00.000Z';

function makeList(id: string, name: string): ListRow {
  return {
    id,
    name,
    color: null,
    orderKey: 'a0',
    hlc: TS,
    createdAt: TS,
    updatedAt: TS,
    deleted: 0,
    remote: 0,
  };
}

/** 测试用翻译桩：只有 nav.tasks 有中文词条，其余原样返回 */
const t = (key: MessageKey): string => (key === 'nav.tasks' ? '任务' : key);

describe('listDisplayName（内置列表的 i18n 覆盖）', () => {
  it('内置「任务」列表显示为当前语言的名字，不读行内占位 name', () => {
    expect(listDisplayName(makeList(TASKS_LIST_ID, 'Tasks'), t)).toBe('任务');
    expect(listDisplayName(makeList(TASKS_LIST_ID, '随便什么占位'), t)).toBe('任务');
  });

  it('普通列表用存储名', () => {
    expect(listDisplayName(makeList('list-1', '工作'), t)).toBe('工作');
  });
});
