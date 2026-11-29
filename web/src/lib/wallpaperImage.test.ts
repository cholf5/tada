import { describe, expect, it } from 'vitest';
import { fitWithin } from './wallpaperImage';

describe('fitWithin', () => {
  it('长边超过上限时等比缩到长边贴住 2560', () => {
    expect(fitWithin(3840, 2160, 2560)).toEqual({ width: 2560, height: 1440 });
    expect(fitWithin(2160, 3840, 2560)).toEqual({ width: 1440, height: 2560 });
  });

  it('比上限小的图保持原样，不放大', () => {
    expect(fitWithin(1280, 800, 2560)).toEqual({ width: 1280, height: 800 });
    expect(fitWithin(3000, 100, 2560)).toEqual({ width: 2560, height: 85 });
  });

  it('尺寸四舍五入且至少 1px', () => {
    expect(fitWithin(3, 5, 4)).toEqual({ width: 2, height: 4 });
    expect(fitWithin(1, 1, 2560)).toEqual({ width: 1, height: 1 });
    expect(fitWithin(0, 0, 2560)).toEqual({ width: 1, height: 1 });
  });
});
