/**
 * 任务 → Markdown 文本的纯函数：标题（一级标题）、备注原文、子任务清单。
 * 供「复制为 Markdown」菜单项与详情按钮共用，node 环境可直接测试。
 * TaskRow 是纯类型导入（编译后擦除），不会把 dexie 拉进测试环境。
 */
import type { TaskRow } from '../db/schema';

/**
 * 拼接规则：段落之间空一行，空段落（无备注 / 无子任务）整段省略。
 * 备注本身是 Markdown 源文本，原样嵌入不做加工；子任务按传入顺序输出，
 * 排序由调用方保证（subtasksOf 按 orderKey 排好）。
 */
export function buildTaskMarkdown(task: TaskRow, subtasks: TaskRow[]): string {
  const sections: string[] = [`# ${task.title}`];
  const notes = task.notes?.trim();
  if (notes) sections.push(notes);
  if (subtasks.length > 0) {
    sections.push(
      subtasks
        .map((sub) => `- [${sub.done === 1 ? 'x' : ' '}] ${sub.title}`)
        .join('\n'),
    );
  }
  return sections.join('\n\n');
}

/**
 * 拼好并写入剪贴板。返回是否成功：剪贴板 API 在非安全上下文（如局域网 http）
 * 下不存在或会被拒绝，调用方按返回值决定要不要给「已复制」反馈。
 */
export async function copyTaskMarkdown(task: TaskRow, subtasks: TaskRow[]): Promise<boolean> {
  const markdown = buildTaskMarkdown(task, subtasks);
  try {
    await navigator.clipboard.writeText(markdown);
    return true;
  } catch {
    return false;
  }
}
