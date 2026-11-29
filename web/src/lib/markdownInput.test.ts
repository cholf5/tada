import { describe, expect, it } from 'vitest';
import { markdownIndent, markdownListEnter } from './markdownInput';

/** 期望编辑结果的简写：value 与新光标位置（选区折叠时） */
function expectCaret(
  actual: { value: string; selectionStart: number; selectionEnd: number } | null,
  value: string,
  caret: number,
) {
  expect(actual?.value).toBe(value);
  expect(actual?.selectionStart).toBe(caret);
  expect(actual?.selectionEnd).toBe(caret);
}

describe('markdownListEnter（回车续写）', () => {
  it('无序列表回车自动补 - ', () => {
    expectCaret(markdownListEnter('- 买牛奶', 5, 5), '- 买牛奶\n- ', 8);
  });

  it('有序列表回车序号自增', () => {
    expectCaret(markdownListEnter('1. 第一项', 6, 6), '1. 第一项\n2. ', 10);
  });

  it('序号进位：9 之后是 10', () => {
    expectCaret(markdownListEnter('9. x', 4, 4), '9. x\n10. ', 9);
  });

  it('右括号有序列表同样自增', () => {
    expectCaret(markdownListEnter('1) 甲', 4, 4), '1) 甲\n2) ', 8);
  });

  it('星号与加号标记保持原字符', () => {
    expectCaret(markdownListEnter('* a', 3, 3), '* a\n* ', 6);
    expectCaret(markdownListEnter('+ b', 3, 3), '+ b\n+ ', 6);
  });

  it('GFM 勾选框续写为未勾选状态', () => {
    expectCaret(markdownListEnter('- [x] 已办', 8, 8), '- [x] 已办\n- [ ] ', 15);
    expectCaret(markdownListEnter('- [ ] 待办', 8, 8), '- [ ] 待办\n- [ ] ', 15);
  });

  it('嵌套列表保持缩进', () => {
    expectCaret(markdownListEnter('  - a', 5, 5), '  - a\n  - ', 10);
  });

  it('光标在内容中间：拆行并把后半段移到新行', () => {
    expectCaret(markdownListEnter('10. hello world', 10, 10), '10. hello \n11. world', 15);
  });

  it('光标在内容开头：整项内容下移到新行', () => {
    expectCaret(markdownListEnter('- abc', 2, 2), '- \n- abc', 5);
  });

  it('空列表项回车退出列表，光标留在原行', () => {
    expectCaret(markdownListEnter('标题\n- \n- b', 5, 5), '标题\n\n- b', 3);
    expectCaret(markdownListEnter('- a\n- ', 7, 7), '- a\n', 4);
  });

  it('仅剩缩进的退出不残留标记', () => {
    expectCaret(markdownListEnter('  - ', 4, 4), '  ', 2);
  });

  it('非列表行返回 null（原生换行）', () => {
    expect(markdownListEnter('普通段落', 2, 2)).toBeNull();
  });

  it('光标在行首 / 标记区返回 null', () => {
    expect(markdownListEnter('- a', 0, 0)).toBeNull();
    expect(markdownListEnter('1. a', 1, 1)).toBeNull();
    expect(markdownListEnter('- a', 1, 1)).toBeNull();
  });

  it('标记后没有空格不算列表', () => {
    expect(markdownListEnter('-', 1, 1)).toBeNull();
    expect(markdownListEnter('1.x', 3, 3)).toBeNull();
  });

  it('跨行选区返回 null', () => {
    expect(markdownListEnter('- a\n- b', 0, 5)).toBeNull();
  });

  it('单行选区先删除再续写', () => {
    expectCaret(markdownListEnter('- abcd', 3, 5), '- a\n- d', 6);
  });

  it('有序序号封顶 9 位', () => {
    expectCaret(
      markdownListEnter('999999999. x', 12, 12),
      '999999999. x\n999999999. ',
      24,
    );
  });
});

describe('markdownIndent（Tab 缩进 / Shift+Tab 反缩进）', () => {
  it('无选区：光标所在行整体缩进，光标随内容平移', () => {
    expectCaret(markdownIndent('hello', 5, 5, false), '  hello', 7);
    expectCaret(markdownIndent('abc', 0, 0, false), '  abc', 2);
  });

  it('列表行缩进两格（列表嵌套）', () => {
    expectCaret(markdownIndent('  - a', 5, 5, false), '    - a', 7);
  });

  it('反缩进去掉至多两格', () => {
    expectCaret(markdownIndent('  - a', 5, 5, true), '- a', 3);
    expectCaret(markdownIndent('    x', 5, 5, true), '  x', 3);
  });

  it('反缩进一个制表符', () => {
    expectCaret(markdownIndent('\t- a', 4, 4, true), '- a', 3);
  });

  it('无缩进可去时原样返回，坐标不变', () => {
    expectCaret(markdownIndent('- a', 3, 3, true), '- a', 3);
  });

  it('多行选区整体缩进，选区覆盖处理后的整段', () => {
    const edit = markdownIndent('- a\n- b', 0, 7, false);
    expect(edit.value).toBe('  - a\n  - b');
    expect(edit.selectionStart).toBe(2);
    expect(edit.selectionEnd).toBe(11);
  });

  it('多行选区整体反缩进', () => {
    const edit = markdownIndent('  - a\n  - b', 0, 11, true);
    expect(edit.value).toBe('- a\n- b');
    expect(edit.selectionStart).toBe(0);
    expect(edit.selectionEnd).toBe(7);
  });

  it('选区恰好止于行首时该行不参与', () => {
    const edit = markdownIndent('- a\nzz', 0, 4, false);
    expect(edit.value).toBe('  - a\nzz');
    expect(edit.selectionStart).toBe(2);
    expect(edit.selectionEnd).toBe(6);
  });

  it('多行选区里光标前后的坐标各自平移', () => {
    const edit = markdownIndent('aaa\nbbb\nccc', 5, 8, false);
    expect(edit.value).toBe('aaa\n  bbb\nccc');
    expect(edit.selectionStart).toBe(7);
    expect(edit.selectionEnd).toBe(10);
  });

  it('空行不缩进', () => {
    const edit = markdownIndent('a\n\nb', 0, 4, false);
    expect(edit.value).toBe('  a\n\n  b');
    expect(edit.selectionStart).toBe(2);
    expect(edit.selectionEnd).toBe(8);
  });

  it('选区起点在缩进行内的坐标跟随内容', () => {
    const edit = markdownIndent('- a\n- b', 2, 4, false);
    expect(edit.value).toBe('  - a\n- b');
    expect(edit.selectionStart).toBe(4);
    expect(edit.selectionEnd).toBe(6);
  });
});
