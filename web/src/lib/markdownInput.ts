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

type RunLineVerdict = 'member' | 'skip' | 'stop';

/** 判断某行对「indent 层级的有序列表扫描」意味着什么 */
function classifyRunLine(line: string, indent: string): RunLineVerdict {
  if (line.trim() === '') return 'skip'; // 空行不打断（GFM 松散列表）
  const match = LIST_PATTERN.exec(line);
  if (!match) return 'stop'; // 普通段落打断列表
  const lineIndent = match[1] ?? '';
  if (lineIndent === indent) {
    // 同缩进：有序行是成员；无序行是另一种列表，打断
    return /^\d/.test(match[2] ?? '') ? 'member' : 'stop';
  }
  // 更深的行属于子列表或条目的延续内容，透明；更浅的非空行打断
  return lineIndent.length > indent.length ? 'skip' : 'stop';
}

/** 收集与 anchorIdx 行同缩进的有序成员（不含该行本身），按文档顺序返回 */
function collectOrderedRun(lines: string[], anchorIdx: number, indent: string): number[] {
  const members: number[] = [];
  for (let i = anchorIdx - 1; i >= 0; i--) {
    const verdict = classifyRunLine(lines[i] ?? '', indent);
    if (verdict === 'member') members.push(i);
    else if (verdict === 'stop') break;
  }
  for (let i = anchorIdx + 1; i < lines.length; i++) {
    const verdict = classifyRunLine(lines[i] ?? '', indent);
    if (verdict === 'member') members.push(i);
    else if (verdict === 'stop') break;
  }
  return members.sort((a, b) => a - b);
}

/** 把成员行按文档顺序重编为 1..N，保留分隔符 / 空白 / 勾选框 */
function renumberMembers(lines: string[], members: number[]): void {
  members.forEach((idx, pos) => {
    const line = lines[idx] ?? '';
    const match = LIST_PATTERN.exec(line);
    if (!match) return;
    const [full, indent, marker, sep, checkbox] = match;
    const delim = (marker ?? '').endsWith('.') ? '.' : ')';
    lines[idx] = `${indent ?? ''}${pos + 1}${delim}${sep ?? ''}${checkbox ?? ''}${line.slice(full.length)}`;
  });
}

/** 锚点行进入的（当前缩进）列表：含锚点行，整体重编为 1..N */
function renumberRun(lines: string[], anchorIdx: number): void {
  const anchor = matchListLine(lines[anchorIdx] ?? '');
  if (!anchor) return;
  renumberMembers(lines, [...collectOrderedRun(lines, anchorIdx, anchor.indent), anchorIdx]);
}

/** 锚点行离开的（原缩进）列表：锚点行视为已移走，剩余成员接续编号 */
function renumberRunAround(lines: string[], anchorIdx: number, indent: string): void {
  const members = collectOrderedRun(lines, anchorIdx, indent);
  if (members.length > 0) renumberMembers(lines, members);
}

/**
 * Tab 缩进 / Shift+Tab 反缩进：作用于光标所在行，或选区相交的各行
 * （选区恰好止于某行行首时不含该行）。缩进跳过空行，避免制造尾随空白。
 *
 * 有序列表行移动层级时，新旧两个层级都接续重编号：
 * - 进入的列表（含锚点行）从 1 连续编号，嵌套列表重新开始；
 * - 离开的列表（不含锚点行）剩余成员接续编号，外层不留断号。
 * 始终返回编辑结果（无变化时原样返回），由调用方决定是否拦截。
 */
export function markdownIndent(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  dedent: boolean,
): TextareaEdit {
  const lines = value.split('\n');

  // 每行在原 value 中的起始偏移（选区定位用）
  const starts: number[] = [];
  let offsetAcc = 0;
  for (const line of lines) {
    starts.push(offsetAcc);
    offsetAcc += line.length + 1;
  }
  const lineIndexOf = (position: number) => {
    let idx = 0;
    while (idx + 1 < lines.length && (starts[idx + 1] ?? 0) <= position) idx += 1;
    return idx;
  };

  const anchorIdx = lineIndexOf(selectionStart);
  let lastIdx = selectionEnd > selectionStart ? lineIndexOf(selectionEnd - 1) : anchorIdx;
  // 选区恰好止于某行行首：该行未真正选中，不参与缩进
  if (selectionEnd > selectionStart && selectionEnd === starts[lastIdx]) {
    lastIdx = Math.max(anchorIdx, lastIdx - 1);
  }

  // 锚点行（selectionStart 所在行）缩进前的快照，用于重编号与光标映射
  const anchorOldLine = lines[anchorIdx] ?? '';
  const anchorOld = matchListLine(anchorOldLine);

  for (let i = anchorIdx; i <= lastIdx; i++) {
    const line = lines[i] ?? '';
    if (dedent) {
      // 行首去掉一个制表符或至多两个空格
      const leading = /^\t|^ {1,2}/.exec(line);
      if (leading) lines[i] = line.slice(leading[0].length);
    } else if (line.length > 0) {
      // 空行不缩进，避免制造尾随空白
      lines[i] = INDENT_UNIT + line;
    }
  }

  // 有序列表行移动层级后，把新旧两个层级都接续重编号
  if (anchorOld && /^\d/.test(anchorOld.marker)) {
    renumberRun(lines, anchorIdx);
    renumberRunAround(lines, anchorIdx, anchorOld.indent);
  }

  // 变换后每行的起始偏移（光标映射用）
  const newStarts: number[] = [];
  let newAcc = 0;
  for (const line of lines) {
    newStarts.push(newAcc);
    newAcc += line.length + 1;
  }

  if (lastIdx !== anchorIdx) {
    // 多行选区：扩展为覆盖缩进后的整块（块级缩进的惯例）
    return {
      value: lines.join('\n'),
      selectionStart: newStarts[anchorIdx] ?? 0,
      selectionEnd: (newStarts[lastIdx] ?? 0) + (lines[lastIdx] ?? '').length,
    };
  }

  // 单光标 / 单行选区：光标贴住行内内容
  const mapOffset = (position: number) => {
    const anchorStart = starts[anchorIdx] ?? 0;
    const anchorNewStart = newStarts[anchorIdx] ?? 0;
    const anchorNow = lines[anchorIdx] ?? '';
    if (position > anchorStart + anchorOldLine.length) {
      // 终点落在锚点行换行符之后（选区止于下一行行首）：贴住新行尾
      return anchorNewStart + anchorNow.length + 1;
    }
    const oldOffset = position - anchorStart;
    if (!anchorOld) {
      // 非列表行：整行增删缩进，光标随行首平移（不越出行首）
      return Math.max(0, anchorNewStart + oldOffset + (anchorNow.length - anchorOldLine.length));
    }
    const anchorNew = matchListLine(anchorNow);
    // 增删缩进不会破坏列表标记，anchorNew 必然存在；防御性兜底
    if (!anchorNew) return anchorNewStart + oldOffset;
    if (oldOffset <= anchorOld.contentStart) {
      // 光标还在标记区：随前缀宽度平移（缩进 + 重编号引起的宽度变化）
      return Math.max(
        0,
        anchorNewStart + oldOffset + (anchorNew.contentStart - anchorOld.contentStart),
      );
    }
    // 光标在内容区：锚定到内容起点，序号宽度变化时光标贴住原内容
    return anchorNewStart + anchorNew.contentStart + (oldOffset - anchorOld.contentStart);
  };

  return {
    value: lines.join('\n'),
    selectionStart: mapOffset(selectionStart),
    selectionEnd: mapOffset(selectionEnd),
  };
}
