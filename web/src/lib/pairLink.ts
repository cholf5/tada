/**
 * 配对深链接：`https://<实例>/pair?code=XXXXXXXXXX`
 *
 * 已配对设备在设置页生成二维码/链接（内容就是上面的地址），新设备打开后
 * 由启动逻辑读出码、自动跳到设置页预填。解析核心是纯函数，浏览器封装薄薄
 * 一层，便于在 node 环境测试。
 */

/** 配对码格式：6-32 位大写十六进制（服务端发 10 位）。 */
const CODE_PATTERN = /^[0-9A-F]{6,32}$/;

/** 从路径与查询串解析配对码；不匹配返回 null。 */
export function parsePairCode(pathname: string, search: string): string | null {
  if (pathname !== '/pair') return null;
  const code = new URLSearchParams(search).get('code');
  if (!code) return null;
  const upper = code.toUpperCase();
  return CODE_PATTERN.test(upper) ? upper : null;
}

/** 当前页面 URL 里的配对码；非 /pair 路径或码非法时返回 null。 */
export function readPairCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  return parsePairCode(window.location.pathname, window.location.search);
}

/** 已配对设备生成给新设备的配对链接（与当前实例同源）。 */
export function buildPairLink(code: string): string {
  return `${window.location.origin}/pair?code=${encodeURIComponent(code)}`;
}

/**
 * 消费后把码从地址栏清掉：刷新不会再次触发预填，URL 也不再携带敏感值。
 * 历史里替换当前条目，不产生新记录。
 */
export function clearPairCodeFromUrl(): void {
  if (typeof window === 'undefined') return;
  const { pathname, search, hash } = window.location;
  if (!parsePairCode(pathname, search)) return;
  window.history.replaceState(null, '', `${pathname}${hash}`);
}
