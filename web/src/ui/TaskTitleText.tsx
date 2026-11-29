import { Fragment, type KeyboardEvent } from 'react';
import { parseTitleSegments } from '../lib/links';

/**
 * 任务标题渲染：标题里的 http(s) URL 渲染为链接，其余文本保持 React 自动转义
 * （不使用 dangerouslySetInnerHTML）。链接在新标签打开；点击事件就地拦下，
 * 避免冒泡触发外层「打开任务详情」。
 */
export function TaskTitleText({ title }: { title: string }) {
  return (
    <>
      {parseTitleSegments(title).map((segment, index) =>
        segment.kind === 'text' ? (
          <Fragment key={index}>{segment.value}</Fragment>
        ) : (
          <a
            key={index}
            className="task-link"
            href={segment.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(event) => event.stopPropagation()}
          >
            {segment.value}
          </a>
        ),
      )}
    </>
  );
}

/**
 * role="button" 标题容器（span）的键盘激活：Enter / Space 触发回调。
 * 只在事件落在容器自身时生效——焦点在容器内的链接上时，Enter 是链接自己的行为，
 * 不能再触发打开详情。
 */
export function handleTitleButtonKeyDown(
  event: KeyboardEvent<HTMLSpanElement>,
  onActivate: () => void,
): void {
  if (event.target !== event.currentTarget) return;
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    onActivate();
  }
}
