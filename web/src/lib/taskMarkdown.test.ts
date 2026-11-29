import { describe, expect, it } from 'vitest';
import type { TaskRow } from '../db/schema';
import { buildTaskMarkdown } from './taskMarkdown';

/**
 * 纯函数测试：段落拼装（标题 / 备注 / 子任务清单）、空段落省略、
 * 完成态勾选标记。排序不在构建器职责内，按传入顺序输出。
 */

function makeTask(overrides: Partial<TaskRow> = {}): TaskRow {
  return {
    id: 'task-1',
    listId: 'list-1',
    parentId: null,
    title: '买菜',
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

function makeSub(overrides: Partial<TaskRow> = {}): TaskRow {
  return makeTask({ id: 'sub-1', parentId: 'task-1', title: '牛奶', ...overrides });
}

describe('buildTaskMarkdown', () => {
  it('完整任务：标题、备注、子任务清单，段落间空行分隔', () => {
    const markdown = buildTaskMarkdown(makeTask({ notes: '牛奶买**脱脂**的' }), [
      makeSub({ title: '牛奶' }),
      makeSub({ id: 'sub-2', title: '酸奶', done: 1, doneAt: '2026-01-01T01:00:00.000Z' }),
    ]);
    expect(markdown).toBe(
      '# 买菜\n\n牛奶买**脱脂**的\n\n- [ ] 牛奶\n- [x] 酸奶',
    );
  });

  it('没有备注或没有子任务时对应段落整体省略，不留空行', () => {
    expect(buildTaskMarkdown(makeTask(), [])).toBe('# 买菜');
    expect(buildTaskMarkdown(makeTask({ notes: '只记得买牛奶' }), [])).toBe(
      '# 买菜\n\n只记得买牛奶',
    );
    expect(buildTaskMarkdown(makeTask(), [makeSub()])).toBe('# 买菜\n\n- [ ] 牛奶');
  });

  it('备注是多行 Markdown 源文本时原样嵌入', () => {
    const markdown = buildTaskMarkdown(
      makeTask({ notes: '第一段\n\n- 列表项\n- 另一项' }),
      [],
    );
    expect(markdown).toBe('# 买菜\n\n第一段\n\n- 列表项\n- 另一项');
  });

  it('备注只有空白时视为没有备注', () => {
    expect(buildTaskMarkdown(makeTask({ notes: '  \n\t ' }), [])).toBe('# 买菜');
  });

  it('子任务按传入顺序输出，不重排', () => {
    const markdown = buildTaskMarkdown(makeTask(), [
      makeSub({ id: 'sub-b', title: '后排' }),
      makeSub({ id: 'sub-a', title: '前排' }),
    ]);
    expect(markdown).toBe('# 买菜\n\n- [ ] 后排\n- [ ] 前排');
  });
});
