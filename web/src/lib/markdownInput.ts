/**
 * 备注「写入」态的 Markdown 输入辅助：列表续写与 Tab 缩进。
 *
 * 全部是纯函数：输入 textarea 的值与选区，返回应用后的值与新选区；
 * 返回 null 表示不拦截，textarea 走原生行为（如 Shift+Enter 换行）。
 * 调用方负责在 keydown 里 preventDefault 并把结果写回 textarea
 * （程序化赋值不触发 onChange，需要同步 dirty 标记）。
 */

/** 应用编辑后的 textarea 状态 */
export interface TextareaEdit {
  value: string;
  selectionStart: number;
  selectionEnd: number;
}

/** 缩进单位：Markdown 惯例两个空格 */
const INDENT_UNIT = '  ';

// 列表行：缩进 + 无序（- * +）或有序（1. / 1)）标记 + 空白 + 可选 GFM 勾选框
const LIST_PATTERN = /^([ \t]*)([-+*]|\d{1,9}[.)])([ \t]+)(\[[xX ]\] )?/;

interface ListLine {
  indent: string;
  marker: string;
  sep: string;
  /** 行内内容起点（缩进 + 标记 + 空白 + 勾选框 之后） */
  contentStart: number;
  /** 原行是否带勾选框（续写的新行一律未勾选） */
  hasCheckbox: boolean;
}

function matchListLine(line: string): ListLine | null {
  const match = LIST_PATTERN.exec(line);
  if (!match) return null;
  // 分组 1~3 由正则保证存在，checkbox 是可选组；?? 只为满足严格索引
  const indent = match[1] ?? '';
  const marker = match[2] ?? '';
  const sep = match[3] ?? '';
  const checkbox = match[4];
  return {
    indent,
    marker,
    sep,
    hasCheckbox: checkbox !== undefined,
    contentStart: match[0].length,
  };
}

/** 续写行的标记：无序保持原字符；有序序号自增（封顶 9 位，避免溢出） */
function nextMarker(marker: string): string {
  const ordered = /^(\d{1,9})([.)])$/.exec(marker);
  if (!ordered) return marker;
  return `${Math.min(Number(ordered[1]) + 1, 999_999_999)}${ordered[2]}`;
}

/** index 所在行的行首；index<=0 时为 0 */
function lineStartOf(text: string, index: number): number {
  if (index <= 0) return 0;
  return text.lastIndexOf('\n', index - 1) + 1;
}

/**
 * 回车续写：光标在列表项内容区时，插入「\n + 同缩进 + 标记 + 勾选框」，
 * 有序列表序号自增，光标后的内容随行下移；光标停在空列表项上则清掉标记
 * 退出列表（继续回车进入普通段落）。非列表行、光标在标记区、跨行选区
 * 返回 null，走原生换行。
 */
export function markdownListEnter(
  value: string,
  selectionStart: number,
  selectionEnd: number,
): TextareaEdit | null {
  // 跨行选区的拆行语义不明确，交给浏览器
  if (selectionEnd > selectionStart && value.slice(selectionStart, selectionEnd).includes('\n')) {
    return null;
  }

  // 单行选区与原生 Enter 一致：先删选区再按光标位置处理
  let text = value;
  let caret = selectionStart;
  if (selectionEnd > selectionStart) {
    text = value.slice(0, selectionStart) + value.slice(selectionEnd);
  }

  const lineStart = lineStartOf(text, caret);
  const lineEndAt = text.indexOf('\n', caret);
  const lineEnd = lineEndAt === -1 ? text.length : lineEndAt;
  const line = text.slice(lineStart, lineEnd);
  const caretInLine = caret - lineStart;

  const list = matchListLine(line);
  // 光标在标记区（行首 / 缩进 / 标记本身）不续写，原生换行
  if (!list || caretInLine < list.contentStart) return null;

  const before = line.slice(list.contentStart, caretInLine);
  const after = line.slice(caretInLine);

  // 空列表项上回车：清掉标记退出列表，而不是无限生成新项
  if (before.trim() === '' && after.trim() === '') {
    // 行尾原有的换行已在 slice(lineEnd) 里，这里不能再补一个
    const nextValue = text.slice(0, lineStart) + list.indent + text.slice(lineEnd);
    const caretNext = lineStart + list.indent.length;
    return { value: nextValue, selectionStart: caretNext, selectionEnd: caretNext };
  }

  const prefix = list.indent + nextMarker(list.marker) + list.sep + (list.hasCheckbox ? '[ ] ' : '');
  const nextValue =
    text.slice(0, lineStart) + line.slice(0, caretInLine) + '\n' + prefix + after + text.slice(lineEnd);
  const caretNext = lineStart + caretInLine + 1 + prefix.length;
  return { value: nextValue, selectionStart: caretNext, selectionEnd: caretNext };
}

/**
 * Tab 缩进 / Shift+Tab 反缩进：作用于光标所在行，或选区相交的各行
 * （选区恰好止于某行行首时不含该行）。缩进跳过空行，避免制造尾随空白。
 * 始终返回编辑结果（无变化时原样返回），由调用方决定是否拦截。
 */
export function markdownIndent(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  dedent: boolean,
): TextareaEdit {
  const firstStart = lineStartOf(value, selectionStart);
  // 选区包含末字符所在行；无选区时只处理光标所在行
  let lastStart =
    selectionEnd > selectionStart ? lineStartOf(value, selectionEnd - 1) : firstStart;
  // 选区恰好止于某行行首：该行未真正选中，不参与缩进
  if (selectionEnd > selectionStart && selectionEnd === lastStart) {
    lastStart = Math.max(firstStart, value.lastIndexOf('\n', lastStart - 2) + 1);
  }
  const lastEndAt = value.indexOf('\n', lastStart);
  const lastEnd = lastEndAt === -1 ? value.length : lastEndAt;

  const lines = value.slice(firstStart, lastEnd).split('\n');

  let newStart = selectionStart;
  let newEnd = selectionEnd;
  let offset = 0; // 当前行首在原 value 中的位置（按处理前行长累计）

  for (const [i, line] of lines.entries()) {
    const lineStart = firstStart + offset;
    let next = line;
    if (dedent) {
      // 行首去掉一个制表符或至多两个空格
      const leading = /^\t|^ {1,2}/.exec(line);
      if (leading) next = line.slice(leading[0].length);
    } else if (line.length > 0) {
      next = INDENT_UNIT + line;
    }
    const change = next.length - line.length;
    if (change !== 0) {
      newStart = shiftPosition(newStart, lineStart, change);
      newEnd = shiftPosition(newEnd, lineStart, change);
    }
    lines[i] = next;
    offset += line.length + 1;
  }

  return {
    value: value.slice(0, firstStart) + lines.join('\n') + value.slice(lastEnd),
    selectionStart: newStart,
    selectionEnd: newEnd,
  };
}

/** 行首增删缩进后修正位置：行首之后的坐标随内容平移，反缩进时不越过行首 */
function shiftPosition(position: number, lineStart: number, change: number): number {
  if (position < lineStart) return position;
  return Math.max(position + change, change < 0 ? lineStart : 0);
}
