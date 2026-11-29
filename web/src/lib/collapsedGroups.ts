/**
 * 侧栏分组的折叠状态：只保存在本机（localStorage），不参与同步。
 *
 * 同一份分组数据在不同设备上可能想以不同的展开程度展示（手机屏幕小，
 * 倾向折叠更多组），所以它和主题、语言一样属于「设备自己的偏好」。
 */

const KEY = 'tada.collapsedGroups';

type ReadableStorage = Pick<Storage, 'getItem'>;
type WritableStorage = Pick<Storage, 'setItem'>;
type StorageLike = ReadableStorage & WritableStorage;

function defaultStorage(): StorageLike | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    // 部分浏览器的隐私模式会直接在访问 localStorage 时抛错
    return null;
  }
}

/** 读取本机折叠的分组 id 集合；没有、读不到或结构不合法时视为全部展开。 */
export function readCollapsedGroupIds(storage: ReadableStorage | null = defaultStorage()): Set<string> {
  try {
    const raw = storage?.getItem(KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((id): id is string => typeof id === 'string'));
  } catch {
    return new Set();
  }
}

/** 记住折叠集合；写失败（隐私模式、配额满）不影响本次折叠生效。 */
export function writeCollapsedGroupIds(
  ids: ReadonlySet<string>,
  storage: WritableStorage | null = defaultStorage(),
): void {
  try {
    storage?.setItem(KEY, JSON.stringify([...ids]));
  } catch {
    // 忽略：折叠状态记不住只是下次回到全部展开，不应该打断当前操作
  }
}
