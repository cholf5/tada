import { useEffect, useState } from 'react';
import { DETAIL_BREAKPOINT_PX, detailModeForWidth, type DetailMode } from '../lib/detailMode';

/**
 * 当前视口对应的详情形态。
 *
 * 用 JS 判定（matchMedia + change 监听）而不是让 CSS media query 独自决定：
 * history 条目、body 滚动锁都要跟着形态走，容器结构必须由同一个判定源驱动。
 */
export function useDetailMode(): DetailMode {
  const [mode, setMode] = useState<DetailMode>(() => detailModeForWidth(window.innerWidth));

  useEffect(() => {
    const query = window.matchMedia?.(`(min-width: ${DETAIL_BREAKPOINT_PX}px)`);
    if (!query) return;
    // 订阅前先按当前宽度同步一次，初始渲染与 effect 之间窗口尺寸变化不落空
    setMode(detailModeForWidth(window.innerWidth));
    const onChange = () => setMode(detailModeForWidth(window.innerWidth));
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  return mode;
}
