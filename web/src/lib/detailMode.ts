/**
 * 任务详情的形态断点。
 *
 * 只有一个断点：视口 ≥ 850px 用桌面右栏面板（Inspector 式，不阻塞列表），
 * 否则用全屏详情页。侧栏抽屉的 720px 断点与此独立，互不影响。
 */
export const DETAIL_BREAKPOINT_PX = 850;

export type DetailMode = 'panel' | 'fullscreen';

/** 纯函数判定：给定视口宽度返回详情形态。 */
export function detailModeForWidth(width: number): DetailMode {
  return width >= DETAIL_BREAKPOINT_PX ? 'panel' : 'fullscreen';
}
