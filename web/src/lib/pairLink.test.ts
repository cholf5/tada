import { describe, expect, it } from 'vitest';
import { parsePairCode } from './pairLink';

describe('配对深链接解析', () => {
  it('从 /pair 的查询串读出码并统一为大写', () => {
    expect(parsePairCode('/pair', '?code=aaaa111111')).toBe('AAAA111111');
    expect(parsePairCode('/pair', '?code=AAAA111111')).toBe('AAAA111111');
  });

  it('保留查询串里的其他参数不受影响', () => {
    expect(parsePairCode('/pair', '?code=AAAA111111&utm_source=qr')).toBe('AAAA111111');
  });

  it('非 /pair 路径返回 null', () => {
    expect(parsePairCode('/', '?code=AAAA111111')).toBeNull();
    expect(parsePairCode('/settings', '?code=AAAA111111')).toBeNull();
  });

  it('缺码或非法码返回 null', () => {
    expect(parsePairCode('/pair', '')).toBeNull();
    expect(parsePairCode('/pair', '?code=')).toBeNull();
    expect(parsePairCode('/pair', '?code=ABC')).toBeNull(); // 不足 6 位
    expect(parsePairCode('/pair', '?code=GGGG111111')).toBeNull(); // 非十六进制
    expect(parsePairCode('/pair', `?code=${'A'.repeat(33)}`)).toBeNull(); // 超 32 位
  });

  it('接受边界长度：6 位与 32 位', () => {
    expect(parsePairCode('/pair', '?code=ABC123')).toBe('ABC123');
    expect(parsePairCode('/pair', `?code=${'A'.repeat(32)}`)).toBe('A'.repeat(32));
  });
});
