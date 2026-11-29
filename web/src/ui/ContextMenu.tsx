import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { IconName } from './icons';
import { Icon } from './icons';

/**
 * 右键菜单 /「⋯」菜单共用的基础组件。
 *
 * - 菜单项由 menuItems.ts 的构建器产出，右键和按钮两个入口共用同一份条目定义；
 * - 渲染在 document.body 的 portal 里（fixed 定位），不受行内容器 overflow 裁剪；
 * - 样式走主题 CSS 变量，经典 / Fluent 双主题自动适配。
 */

/** 菜单项模型：条目 / 子菜单 / 分隔线。子菜单只做一层（构建器保证不嵌套）。 */
export type MenuNode =
  | {
      kind: 'item';
      icon?: IconName;
      /** 列表色点：移动 / 复制目标用列表颜色区分，与 icon 互斥 */
      dot?: string;
      label: string;
      danger?: boolean;
      disabled?: boolean;
      onSelect: () => void;
    }
  | { kind: 'submenu'; icon?: IconName; label: string; items: MenuNode[] }
  | { kind: 'separator' };

/** 打开位置：光标坐标（右键）或锚元素矩形（「⋯」按钮在按钮下方弹出） */
export type MenuPosition =
  | { x: number; y: number }
  | {
      anchor: DOMRect;
      /** 触发元素：pointerdown 命中它时不按外点关闭，交给 click 的开关语义 */
      trigger?: Element;
    };

/** 组件本地菜单状态：openAt 打开、close 关闭，渲染交给 <ContextMenu> */
export function useContextMenu() {
  const [position, setPosition] = useState<MenuPosition | null>(null);
  const openAt = useCallback((pos: MenuPosition) => setPosition(pos), []);
  const close = useCallback(() => setPosition(null), []);
  return { position, openAt, close, isOpen: position !== null };
}

const EDGE_MARGIN = 8;
/** 菜单与触发点（光标 / 按钮边缘 / 父条目）的间距 */
const MENU_GAP = 6;

export function ContextMenu({
  position,
  items,
  onClose,
}: {
  position: MenuPosition;
  items: MenuNode[];
  onClose: () => void;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [placed, setPlaced] = useState<{ left: number; top: number } | null>(null);
  const [openSubmenu, setOpenSubmenu] = useState<number | null>(null);
  // ref 镜像：document 级 keydown 里读不到最新的 state
  const openSubmenuRef = useRef<number | null>(null);

  const showSubmenu = useCallback((index: number | null) => {
    openSubmenuRef.current = index;
    setOpenSubmenu(index);
  }, []);

  // 关闭时机：外点按下、Escape、滚动（捕获阶段）、resize。
  // 例外：滚动发生在菜单自身内部（可滚动的子菜单）不算环境变化，不关；
  // Escape 挂 window 捕获阶段并拦断传播——菜单是当前最上层，只收菜单这一层，
  // 不能让底层的详情面板 / 抽屉把自己的 Escape 处理也一起触发（监听器注册顺序不保证分层）。
  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      const root = rootRef.current;
      if (!root || !(event.target instanceof Node)) return;
      if (root.contains(event.target)) return;
      // 「⋯」触发按钮：按下不关，交给 click 做开 / 关切换
      if ('anchor' in position && position.trigger?.contains(event.target)) return;
      onClose();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      if (openSubmenuRef.current !== null) {
        showSubmenu(null);
      } else {
        onClose();
      }
    };
    const handleViewportChange = (event: Event) => {
      if (
        event.type === 'scroll' &&
        event.target instanceof Node &&
        rootRef.current?.contains(event.target)
      ) {
        return;
      }
      onClose();
    };
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('scroll', handleViewportChange, true);
    window.addEventListener('resize', handleViewportChange);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('scroll', handleViewportChange, true);
      window.removeEventListener('resize', handleViewportChange);
    };
  }, [onClose, position, showSubmenu]);

  // 挂载后量尺寸再落位：先藏在屏外，避免闪现在 (0, 0)
  useLayoutEffect(() => {
    const node = rootRef.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    let left: number;
    let top: number;
    if ('anchor' in position) {
      // 「⋯」按钮：右缘对齐按钮右缘、顶到按钮下方；下方放不下翻到按钮上方
      left = position.anchor.right - rect.width;
      top = position.anchor.bottom + MENU_GAP;
      if (top + rect.height > window.innerHeight - EDGE_MARGIN) {
        top = position.anchor.top - rect.height - MENU_GAP;
      }
    } else {
      // 右键：默认右上方向弹出，贴边时翻到另一侧
      left = position.x;
      top = position.y;
      if (left + rect.width > window.innerWidth - EDGE_MARGIN) {
        left = position.x - rect.width;
      }
      if (top + rect.height > window.innerHeight - EDGE_MARGIN) {
        top = position.y - rect.height;
      }
    }
    left = Math.max(EDGE_MARGIN, Math.min(left, window.innerWidth - rect.width - EDGE_MARGIN));
    top = Math.max(EDGE_MARGIN, Math.min(top, window.innerHeight - rect.height - EDGE_MARGIN));
    setPlaced({ left, top });
  }, [position]);

  if (items.length === 0) return null;

  return createPortal(
    <div
      ref={rootRef}
      className="context-menu"
      role="menu"
      style={
        placed
          ? { left: placed.left, top: placed.top }
          : { visibility: 'hidden', left: -9999, top: -9999 }
      }
      // 菜单区域内的右键不再弹浏览器菜单
      onContextMenu={(event) => event.preventDefault()}
    >
      {items.map((node, index) => {
        if (node.kind === 'separator') return <div key={index} className="menu-divider" />;
        if (node.kind === 'submenu') {
          return (
            <SubmenuItem
              key={index}
              node={node}
              open={openSubmenu === index}
              onOpenChange={(next) => showSubmenu(next ? index : null)}
              onAction={onClose}
            />
          );
        }
        return (
          <button
            key={index}
            type="button"
            role="menuitem"
            className={node.danger ? 'danger' : undefined}
            disabled={node.disabled}
            // 悬停普通条目时收起已打开的子菜单
            onMouseEnter={() => showSubmenu(null)}
            onClick={() => {
              onClose();
              node.onSelect();
            }}
          >
            {node.dot ? (
              <span className="menu-dot" style={{ background: node.dot }} />
            ) : node.icon ? (
              <Icon name={node.icon} size={16} className="menu-icon" />
            ) : null}
            <span className="menu-text">{node.label}</span>
          </button>
        );
      })}
    </div>,
    document.body,
  );
}

/** 带子菜单的条目：悬停 / 点击展开，右侧放不下翻到左侧 */
function SubmenuItem({
  node,
  open,
  onOpenChange,
  onAction,
}: {
  node: Extract<MenuNode, { kind: 'submenu' }>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAction: () => void;
}) {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const subRef = useRef<HTMLDivElement | null>(null);
  const [placed, setPlaced] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    if (!open) {
      setPlaced(null);
      return;
    }
    const trigger = triggerRef.current;
    const sub = subRef.current;
    if (!trigger || !sub) return;
    const itemRect = trigger.getBoundingClientRect();
    const subRect = sub.getBoundingClientRect();
    const flip = itemRect.right + subRect.width > window.innerWidth - EDGE_MARGIN;
    const left = flip
      ? itemRect.left - subRect.width - MENU_GAP
      : itemRect.right + MENU_GAP;
    // 6 = 父菜单 padding：子菜单顶边与父条目视觉对齐
    const top = Math.max(
      EDGE_MARGIN,
      Math.min(
        itemRect.top - MENU_GAP,
        window.innerHeight - subRect.height - EDGE_MARGIN,
      ),
    );
    setPlaced({
      left: Math.max(EDGE_MARGIN, Math.min(left, window.innerWidth - subRect.width - EDGE_MARGIN)),
      top,
    });
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        role="menuitem"
        aria-haspopup="menu"
        aria-expanded={open}
        // 悬停展开；点击只负责展开（触屏没有 hover），收起交给 Escape / 外点 / 移到别的条目
        onMouseEnter={() => onOpenChange(true)}
        onClick={() => onOpenChange(true)}
      >
        {node.icon ? <Icon name={node.icon} size={16} className="menu-icon" /> : null}
        <span className="menu-text">{node.label}</span>
        <Icon name="chevron" size={14} className="menu-chevron" />
      </button>
      {open ? (
        <div
          ref={subRef}
          className="context-submenu"
          role="menu"
          onContextMenu={(event) => event.preventDefault()}
          style={
            placed
              ? { left: placed.left, top: placed.top }
              : { visibility: 'hidden', left: -9999, top: -9999 }
          }
        >
          {node.items.map((child, index) => {
            if (child.kind === 'separator') return <div key={index} className="menu-divider" />;
            // 构建器保证子菜单里不再嵌套子菜单；万一出现，跳过而不是渲染错误结构
            if (child.kind === 'submenu') return null;
            return (
              <button
                key={index}
                type="button"
                role="menuitem"
                className={child.danger ? 'danger' : undefined}
                disabled={child.disabled}
                onClick={() => {
                  onAction();
                  child.onSelect();
                }}
              >
                {child.dot ? (
                  <span className="menu-dot" style={{ background: child.dot }} />
                ) : child.icon ? (
                  <Icon name={child.icon} size={16} className="menu-icon" />
                ) : null}
                <span className="menu-text">{child.label}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </>
  );
}
