/**
 * 任务标题里的 URL 解析：只认 http / https，其余内容一律保持纯文本。
 * 纯函数、不碰 DOM（node 环境可测），供 TaskTitleText 在任务行 / 详情面板复用。
 * 安全边界：javascript: 等其他 scheme 由正则前缀挡住，再用 new URL 二次校验兜底。
 */

export type TitleSegment =
  | { kind: 'text'; value: string }
  | { kind: 'link'; value: string; href: string };

/** 候选 URL：http/https 前缀（大小写不敏感），到下一个空白为止 */
const URL_PATTERN = /https?:\/\/[^\s]+/gi;

/**
 * 候选起点的前一个字符若是这些（RFC 3986 scheme 字符集 + : / @），
 * 说明 URL 嵌在更大的 token 里（如 `javascript://https://x`、`abchttps://example.com`），
 * 此时整个 token 保持纯文本，只渲染其中的 https 段会误导。
 */
const TOKEN_CHARS = /[A-Za-z0-9+.\-/:@]/;

/** URL 尾部要剥离回文本的标点（全角 + 常用半角），避免「链接里带句号」 */
const TRAILING_PUNCTUATION = new Set([
  '。',
  '、',
  '，',
  '；',
  '：',
  '！',
  '？',
  '…',
  '（',
  '）',
  '《',
  '》',
  '「',
  '」',
  '『',
  '』',
  '【',
  '】',
  '“',
  '”',
  '‘',
  '’',
  '.',
  ',',
  ';',
  ':',
  '!',
  '?',
  '(',
  ')',
  '[',
  ']',
  '{',
  '}',
  '"',
  "'",
  '>',
  '　',
]);

/**
 * 候选内部出现全角标点即截断：中文句子经常不加空格直接粘在 URL 后
 * （如 `https://example.com。明天见`），而 new URL 会把「。后缀」IDNA 成
 * 合法主机名导致整段误判为链接。全角标点不可能出现在正常粘贴的 URL 里，
 * 截断后剩余部分归入文本段。
 */
const FULLWIDTH_PUNCTUATION = /[。、，；：！？…　（）「」『』【】《》“”‘’]/;

/** new URL 二次校验：http(s) 前缀后跟奇怪内容（如裸 `https://`、非法端口）时不算链接 */
function isHttpUrl(candidate: string): boolean {
  try {
    const url = new URL(candidate);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function countChar(value: string, ch: string): number {
  let count = 0;
  for (const c of value) if (c === ch) count += 1;
  return count;
}

/**
 * authority 段（第一个 / 之前）出现非 ASCII 字符即在该处截断：
 * 「协议头后直接粘中文文本」（如 `https://example.com明天见`）会被 IDNA
 * 当成合法国际化主机名而误判成链接。代价是纯中文域名（不带路径）不再成链，
 * 属已知取舍——中文域名在任务标题里远比「文本直贴 URL」罕见。
 */
function cutNonAsciiAuthority(value: string): string {
  const schemeEnd = value.indexOf('://') + 3;
  const slash = value.indexOf('/', schemeEnd);
  const authorityEnd = slash === -1 ? value.length : slash;
  for (let i = schemeEnd; i < authorityEnd; i += 1) {
    if (value.charCodeAt(i) > 0x7f) return value.slice(0, i);
  }
  return value;
}

/**
 * 把标题拆成文本段 / 链接段：
 * - 只有能通过 new URL 且 protocol 是 http/https 的候选才成为链接段；
 * - 候选尾部标点剥离回文本段，内部全角标点视为文本边界；
 * - 验证失败、或嵌在更大 token 里的候选整段保持纯文本。
 */
export function parseTitleSegments(title: string): TitleSegment[] {
  if (title === '') return [];
  const segments: TitleSegment[] = [];
  let cursor = 0;
  for (const match of title.matchAll(URL_PATTERN)) {
    const start = match.index;
    const raw = match[0]!;
    // 前一个字符仍在同一 token 内：这不是 URL 的起点，跳过（保持纯文本）
    if (start > 0 && TOKEN_CHARS.test(title[start - 1]!)) continue;
    let value = raw;
    // 内部全角标点截断（句子粘在 URL 后的情况），截掉的字符归入后续文本段
    const cutAt = value.search(FULLWIDTH_PUNCTUATION);
    if (cutAt >= 0) value = value.slice(0, cutAt);
    value = cutNonAsciiAuthority(value);
    // 尾部标点剥离回文本；右括号仅在括号失衡时才剥（维基百科式 URL 里的
    // 配对括号是路径的一部分，不能剥掉，否则 href 失衡 404）
    while (
      value.length > 0 &&
      TRAILING_PUNCTUATION.has(value[value.length - 1]!)
    ) {
      const last = value[value.length - 1]!;
      if (last === ')' || last === '）') {
        const open = countChar(value, last === ')' ? '(' : '（');
        const close = countChar(value, last);
        if (close <= open) break;
      }
      value = value.slice(0, -1);
    }
    if (!isHttpUrl(value)) continue;
    if (start > cursor) {
      segments.push({ kind: 'text', value: title.slice(cursor, start) });
    }
    segments.push({ kind: 'link', value, href: value });
    // 只推进到剥离标点后的位置：被剥掉的标点归入后续文本段
    cursor = start + value.length;
  }
  if (cursor < title.length) {
    segments.push({ kind: 'text', value: title.slice(cursor) });
  }
  return segments;
}
