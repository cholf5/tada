import { describe, expect, it } from 'vitest';
import {
  formatCompletedAt,
  formatCreatedAt,
  formatDue,
  formatLastSync,
  isOverdue,
  shiftIsoDate,
} from './dates';

const TODAY = '2026-03-08';

describe('截止日期文案', () => {
  it('中文：今天 / 明天 / 昨天 / 月日 / 年月日', () => {
    expect(formatDue(TODAY, TODAY, 'zh')).toBe('今天');
    expect(formatDue(shiftIsoDate(TODAY, 1), TODAY, 'zh')).toBe('明天');
    expect(formatDue(shiftIsoDate(TODAY, -1), TODAY, 'zh')).toBe('昨天');
    expect(formatDue('2026-03-10', TODAY, 'zh')).toBe('3月10日');
    expect(formatDue('2027-01-01', TODAY, 'zh')).toBe('2027年1月1日');
  });

  it('英文：Today / Tomorrow / Yesterday / Mar 10 / Jan 1, 2027', () => {
    expect(formatDue(TODAY, TODAY, 'en')).toBe('Today');
    expect(formatDue(shiftIsoDate(TODAY, 1), TODAY, 'en')).toBe('Tomorrow');
    expect(formatDue(shiftIsoDate(TODAY, -1), TODAY, 'en')).toBe('Yesterday');
    expect(formatDue('2026-03-10', TODAY, 'en')).toBe('Mar 10');
    expect(formatDue('2027-01-01', TODAY, 'en')).toBe('Jan 1, 2027');
  });

  it('无法解析的日期原样返回', () => {
    expect(formatDue('not-a-date', TODAY, 'en')).toBe('not-a-date');
  });

  it('逾期判断不受语言影响', () => {
    expect(isOverdue('2026-03-07', TODAY)).toBe(true);
    expect(isOverdue(TODAY, TODAY)).toBe(false);
    expect(isOverdue(null, TODAY)).toBe(false);
  });
});

describe('上次同步文案', () => {
  it('没有记录时按语言显示', () => {
    expect(formatLastSync(null, 'zh')).toBe('尚未同步');
    expect(formatLastSync(null, 'en')).toBe('Not synced yet');
    expect(formatLastSync('not-a-date', 'en')).toBe('Not synced yet');
  });
});

describe('创建时间文案', () => {
  // 不带 Z 的 ISO 串按本地时区解析，任何测试环境时区下都是同一天
  const CREATED_AT = '2023-04-06T12:00:00';

  it('中文：年月日 + 星期', () => {
    const text = formatCreatedAt(CREATED_AT, 'zh');
    expect(text).toContain('2023年4月6日');
    expect(text).toContain('星期四');
  });

  it('英文：星期 + 月日年', () => {
    const text = formatCreatedAt(CREATED_AT, 'en');
    expect(text).toContain('Thursday');
    expect(text).toContain('April 6, 2023');
  });

  it('无效日期返回空串', () => {
    expect(formatCreatedAt('not-a-date', 'zh')).toBe('');
  });
});

describe('完成时间文案', () => {
  // 不带 Z 的 ISO 串按本地时区解析，任何测试环境时区下都是同一天
  const DONE_AT = '2023-04-06T12:30:00';

  it('中文：日期 + 时分', () => {
    const text = formatCompletedAt(DONE_AT, 'zh');
    expect(text).toContain('2023年4月6日');
    expect(text).toContain('30');
  });

  it('英文：月日年 + 时分', () => {
    const text = formatCompletedAt(DONE_AT, 'en');
    expect(text).toContain('April 6, 2023');
    expect(text).toContain('30');
  });

  it('无效日期返回空串', () => {
    expect(formatCompletedAt('not-a-date', 'zh')).toBe('');
  });
});
