import { describe, expect, it } from 'vitest';
import { DETAIL_BREAKPOINT_PX, detailModeForWidth } from './detailMode';

describe('详情形态判定', () => {
  it('断点值本身算面板（≥ 850 为面板）', () => {
    expect(DETAIL_BREAKPOINT_PX).toBe(850);
    expect(detailModeForWidth(850)).toBe('panel');
  });

  it('断点以下一个像素是全屏', () => {
    expect(detailModeForWidth(849)).toBe('fullscreen');
  });

  it('极小与负数宽度都落全屏', () => {
    expect(detailModeForWidth(0)).toBe('fullscreen');
    expect(detailModeForWidth(-1)).toBe('fullscreen');
  });

  it('常见桌面宽度是面板', () => {
    expect(detailModeForWidth(851)).toBe('panel');
    expect(detailModeForWidth(1280)).toBe('panel');
  });
});
