/**
 * 「我的一天」视图的过滤纯函数：列表名显示的 i18n 覆盖。
 * ListRow 是纯类型导入（编译后擦除），不会把 dexie 拉进测试环境。
 */
import { TASKS_LIST_ID, type ListRow } from '../db/schema';
import type { MessageKey } from './i18n';

/** useI18n().t 的最小形状：这里只需要无变量的词条 */
type Translate = (key: MessageKey) => string;

/**
 * 列表显示名：内置「任务」列表的行内 name 只是数据占位（跨语言设备共享同一行），
 * 界面一律按当前语言显示（中文「任务」/ English "Tasks"）；普通列表用存储名。
 */
export function listDisplayName(list: Pick<ListRow, 'id' | 'name'>, t: Translate): string {
  return list.id === TASKS_LIST_ID ? t('nav.tasks') : list.name;
}
