import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/** 稳定的空集合：没有新进入的任务时不制造新的引用 */
const EMPTY: ReadonlySet<string> = new Set();

/**
 * 这次渲染新进入列表的任务 id：previous 为 null（视图首次拿到数据）时只做种子，
 * 不算进入；只按集合差判断，id 顺序变化（拖拽、星标置顶）不算进入。
 */
export function addedTaskIds(
  previous: ReadonlySet<string> | null,
  ids: readonly string[],
): string[] {
  if (previous === null) return [];
  return ids.filter((id) => !previous.has(id));
}

/**
 * 任务进入列表的判定：对比前后两次渲染的 id，返回本次新进入的 id 集合。
 *
 * - 传 undefined 表示视图数据还没到（useLive 首次返回 undefined）：真实数据到达时
 *   只做种子、不播动画，打开视图不会让已有任务整页滑动；
 * - 同一个列表容器里刷新时（完成 / 取消完成 / 新建 / 同步落库 / 换分组），
 *   新出现的 id 标记一次；顺序变化不算进入；
 * - 结算放在 useLayoutEffect 里，标记在浏览器绘制前落到 DOM 上，行不会先闪到
 *   最终位置再跳回去；动画播完后摘掉标记，折叠区重新展开时不会把旧动画再播一遍。
 */
export function useEnteringIds(
  ids: readonly string[] | undefined,
): ReadonlySet<string> {
  const [entering, setEntering] = useState<ReadonlySet<string>>(EMPTY);
  const knownRef = useRef<Set<string> | null>(null);
  // ids 每次渲染都是新数组；按内容变化触发，顺序变化不影响进入判定
  const key = ids === undefined ? null : ids.join('\n');

  useLayoutEffect(() => {
    if (ids === undefined) {
      knownRef.current = null;
      setEntering((previous) => (previous.size === 0 ? previous : EMPTY));
      return;
    }
    const current = new Set(ids);
    const previous = knownRef.current;
    knownRef.current = current;
    const added = addedTaskIds(previous, ids);
    setEntering((previousEntering) => {
      // 保留还在列表里、动画可能没播完的旧标记：短时间内连续进入不会把前一行截断
      const next = new Set(ids.filter((id) => previousEntering.has(id)));
      for (const id of added) next.add(id);
      if (next.size === 0) return previousEntering.size === 0 ? previousEntering : EMPTY;
      return next;
    });
    // ids 的内容由 key 决定，key 不变时闭包里的数组无需重新结算
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // 动画播完就摘掉标记：折叠的已完成区重新展开时不会把旧动画再播一遍
  useEffect(() => {
    if (entering.size === 0) return;
    const timer = window.setTimeout(() => setEntering(EMPTY), 250);
    return () => window.clearTimeout(timer);
  }, [entering]);

  return entering;
}
