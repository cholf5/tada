import { describe, expect, it } from 'vitest';
import { parseTitleSegments } from './links';

function kinds(segments: ReturnType<typeof parseTitleSegments>) {
  return segments.map((segment) => segment.kind);
}

describe('parseTitleSegments', () => {
  it('https URL 从中文句子里拆出链接段', () => {
    const segments = parseTitleSegments('看看这个 https://example.com/a?b=1 不错');
    expect(kinds(segments)).toEqual(['text', 'link', 'text']);
    expect(segments[1]).toEqual({ kind: 'link', value: 'https://example.com/a?b=1', href: 'https://example.com/a?b=1' });
    expect(segments[0]).toEqual({ kind: 'text', value: '看看这个 ' });
    expect(segments[2]).toEqual({ kind: 'text', value: ' 不错' });
  });

  it('http URL 同样识别', () => {
    const segments = parseTitleSegments('文档在 http://example.com/page.html');
    expect(kinds(segments)).toEqual(['text', 'link']);
    expect(segments[1]).toEqual({ kind: 'link', value: 'http://example.com/page.html', href: 'http://example.com/page.html' });
  });

  it('javascript: 恶意 scheme 保持纯文本', () => {
    expect(parseTitleSegments('javascript:alert(1)')).toEqual([
      { kind: 'text', value: 'javascript:alert(1)' },
    ]);
  });

  it('混合文本里出现多个 URL，各自成段', () => {
    const segments = parseTitleSegments('前 https://a.com 中 http://b.com/x 后');
    expect(kinds(segments)).toEqual(['text', 'link', 'text', 'link', 'text']);
    expect(segments[1]).toEqual({ kind: 'link', value: 'https://a.com', href: 'https://a.com' });
    expect(segments[3]).toEqual({ kind: 'link', value: 'http://b.com/x', href: 'http://b.com/x' });
  });

  it('URL 后跟中文句号：句号剥离归文本段', () => {
    const segments = parseTitleSegments('看 https://example.com。明天见');
    expect(kinds(segments)).toEqual(['text', 'link', 'text']);
    expect(segments[1]).toEqual({ kind: 'link', value: 'https://example.com', href: 'https://example.com' });
    expect(segments[2]).toEqual({ kind: 'text', value: '。明天见' });
  });

  it('URL 后跟半角句号同样剥离', () => {
    const segments = parseTitleSegments('打开 https://example.com.');
    expect(kinds(segments)).toEqual(['text', 'link', 'text']);
    expect(segments[1]).toEqual({ kind: 'link', value: 'https://example.com', href: 'https://example.com' });
    expect(segments[2]).toEqual({ kind: 'text', value: '.' });
  });

  it('URL 在标题结尾', () => {
    const segments = parseTitleSegments('打开 https://example.com/open');
    expect(kinds(segments)).toEqual(['text', 'link']);
    expect(segments[1]).toEqual({ kind: 'link', value: 'https://example.com/open', href: 'https://example.com/open' });
  });

  it('两个连续 URL（空格分隔）各自成链接', () => {
    const segments = parseTitleSegments('https://a.com https://b.com');
    expect(kinds(segments)).toEqual(['link', 'text', 'link']);
  });

  it('URL 被全角括号包裹：尾括号归文本', () => {
    const segments = parseTitleSegments('（详见 https://example.com）');
    expect(kinds(segments)).toEqual(['text', 'link', 'text']);
    expect(segments[1]).toEqual({ kind: 'link', value: 'https://example.com', href: 'https://example.com' });
    expect(segments[2]).toEqual({ kind: 'text', value: '）' });
  });

  it('空串返回空数组', () => {
    expect(parseTitleSegments('')).toEqual([]);
  });

  it('无 URL 的短文本保持单段纯文本', () => {
    expect(parseTitleSegments('买菜')).toEqual([{ kind: 'text', value: '买菜' }]);
  });

  it('HTTPS 大写 scheme 也能识别，原文保留大小写', () => {
    const segments = parseTitleSegments('HTTPS://EXAMPLE.COM/Path');
    expect(kinds(segments)).toEqual(['link']);
    expect(segments[0]).toEqual({ kind: 'link', value: 'HTTPS://EXAMPLE.COM/Path', href: 'HTTPS://EXAMPLE.COM/Path' });
  });

  it('伪协议 javascript://https://x 整段保持纯文本', () => {
    expect(parseTitleSegments('javascript://https://x')).toEqual([
      { kind: 'text', value: 'javascript://https://x' },
    ]);
  });

  it('URL 紧跟在字母后面（嵌在更大 token 里）保持纯文本', () => {
    expect(parseTitleSegments('abchttps://example.com')).toEqual([
      { kind: 'text', value: 'abchttps://example.com' },
    ]);
  });

  it('URL 紧跟在中文字后面正常成链', () => {
    const segments = parseTitleSegments('详情见https://example.com');
    expect(kinds(segments)).toEqual(['text', 'link']);
    expect(segments[1]).toEqual({ kind: 'link', value: 'https://example.com', href: 'https://example.com' });
  });

  it('中文句子不加空格直接粘在 URL 后：从第一个全角标点处截断', () => {
    // new URL 会把「。后缀」IDNA 成合法主机名，必须在全角标点处截断
    const segments = parseTitleSegments('链接“https://example.com”已失效');
    expect(kinds(segments)).toEqual(['text', 'link', 'text']);
    expect(segments[1]).toEqual({ kind: 'link', value: 'https://example.com', href: 'https://example.com' });
    expect(segments[2]).toEqual({ kind: 'text', value: '”已失效' });
  });

  it('裸 https:// 无法通过 new URL 校验，保持纯文本', () => {
    const segments = parseTitleSegments('见 https:// 和 http://ok.com');
    expect(kinds(segments)).toEqual(['text', 'link']);
    expect(segments[0]).toEqual({ kind: 'text', value: '见 https:// 和 ' });
    expect(segments[1]).toEqual({ kind: 'link', value: 'http://ok.com', href: 'http://ok.com' });
  });

  it('配对括号是路径的一部分：维基百科式 URL 保留右括号', () => {
    const segments = parseTitleSegments('条目 https://en.wikipedia.org/wiki/X_(y) 在这里');
    expect(kinds(segments)).toEqual(['text', 'link', 'text']);
    expect(segments[1]).toEqual({
      kind: 'link',
      value: 'https://en.wikipedia.org/wiki/X_(y)',
      href: 'https://en.wikipedia.org/wiki/X_(y)',
    });
  });

  it('括号失衡时右括号只剥到配平为止，多余的归文本', () => {
    // 候选尾部的 )) 只剥一个：剥掉外层多余的，URL 里配对的 (y) 保留
    const segments = parseTitleSegments('(see https://en.wikipedia.org/wiki/X_(y))');
    expect(kinds(segments)).toEqual(['text', 'link', 'text']);
    expect(segments[1]).toEqual({
      kind: 'link',
      value: 'https://en.wikipedia.org/wiki/X_(y)',
      href: 'https://en.wikipedia.org/wiki/X_(y)',
    });
    expect(segments[2]).toEqual({ kind: 'text', value: ')' });
    // https://x.com) 的右括号无左括号配对，剥离
    const unbalanced = parseTitleSegments('见 https://x.com)');
    expect(unbalanced[1]).toEqual({ kind: 'link', value: 'https://x.com', href: 'https://x.com' });
    expect(unbalanced[2]).toEqual({ kind: 'text', value: ')' });
  });

  it('authority 段直贴非 ASCII 文本时截断，不把文本 IDNA 进主机名', () => {
    const segments = parseTitleSegments('https://example.com明天见');
    expect(kinds(segments)).toEqual(['link', 'text']);
    expect(segments[0]).toEqual({ kind: 'link', value: 'https://example.com', href: 'https://example.com' });
    expect(segments[1]).toEqual({ kind: 'text', value: '明天见' });
  });

  it('path 段的中文不受 authority 截断影响', () => {
    const segments = parseTitleSegments('https://example.com/a1b2可以看到');
    expect(kinds(segments)).toEqual(['link']);
    expect(segments[0]).toEqual({
      kind: 'link',
      value: 'https://example.com/a1b2可以看到',
      href: 'https://example.com/a1b2可以看到',
    });
  });
});
