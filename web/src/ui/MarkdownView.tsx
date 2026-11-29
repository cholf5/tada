import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

/**
 * 备注预览的 Markdown 渲染（GFM：表格 / 删除线 / 任务列表 / 自动链接）。
 * 直接产出 React 元素，不经过 HTML 字符串，也不用 dangerouslySetInnerHTML；
 * 内嵌 HTML 默认按纯文本处理，URL 走 react-markdown 的内置协议白名单，
 * 延续 TaskTitleText 的转义先例。
 */
const components: Components = {
  // 链接新开页并切断 opener，同标题内链接的先例
  a: ({ node, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" />,
};

export function MarkdownView({ source }: { source: string }) {
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
      {source}
    </ReactMarkdown>
  );
}
