import { LIMITS } from '@tada/shared';
import { useMemo, useRef, useState } from 'react';
import {
  DndContext,
  closestCenter,
  pointerWithin,
  useDroppable,
  type CollisionDetection,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { TASKS_LIST_ID, type GroupRow, type ListRow } from '../db/schema';
import { moveNeighborKeys } from '../db/ordering';
import { useBranding } from '../hooks/useBranding';
import { useI18n } from '../hooks/useI18n';
import { brandIconUrl } from '../lib/branding';
import { listColor } from '../lib/colors';
import { readCollapsedGroupIds, writeCollapsedGroupIds } from '../lib/collapsedGroups';
import type { MessageKey } from '../lib/i18n';
import { confirmDelete, getContextMenuEnabled } from '../lib/prefs';
import { groupSidebarLists, type SidebarGroupSection } from '../lib/sidebarGroups';
import type { View } from '../state/view';
import { ContextMenu, useContextMenu } from './ContextMenu';
import { Icon, type IconName } from './icons';
import { buildGroupMenuItems, buildListMenuItems } from './menuItems';
import { useSortableSensors } from './useSortableSensors';

const NAV: { view: View; labelKey: MessageKey; icon: IconName }[] = [
  { view: { kind: 'myday' }, labelKey: 'nav.myday', icon: 'sunrise' },
  { view: { kind: 'planned' }, labelKey: 'nav.planned', icon: 'calendar' },
  { view: { kind: 'important' }, labelKey: 'nav.important', icon: 'star' },
  { view: { kind: 'all' }, labelKey: 'nav.all', icon: 'inbox' },
  { view: { kind: 'completed' }, labelKey: 'nav.completed', icon: 'check' },
];

/** 内置「任务」列表：固定入口排在导航区末尾（学 MS To Do 的 Tasks），不进用户列表区 */
const TASKS_NAV_ITEM: { view: View; labelKey: MessageKey; icon: IconName } = {
  view: { kind: 'list', id: TASKS_LIST_ID },
  labelKey: 'nav.tasks',
  icon: 'home',
};

/** 内置「任务」列表的固定导航项：与 NAV 项同样式，计数为该列表的未完成任务数 */
function TasksNavItem({
  active,
  count,
  onNavigate,
}: {
  active: boolean;
  count: number;
  onNavigate: (view: View) => void;
}) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      className={`sidebar-item${active ? ' is-active' : ''}`}
      aria-current={active ? 'page' : undefined}
      onClick={() => onNavigate(TASKS_NAV_ITEM.view)}
    >
      <Icon name={TASKS_NAV_ITEM.icon} size={18} />
      <span className="list-name">{t(TASKS_NAV_ITEM.labelKey)}</span>
      {count > 0 ? <span className="list-count">{count}</span> : null}
    </button>
  );
}

/** 拖拽数据判别：列表项 / 组头（可排序）/ 组容器（只接收列表拖入） */
type ListDragData = { type: 'list'; groupId: string | null };
type GroupHeaderDragData = { type: 'group-header' };
type GroupDropData = { type: 'group-drop'; groupId: string };

/**
 * 侧栏的碰撞检测：拖组时只在组头之间找落点；拖列表时在「列表项 + 分组容器」
 * 里找落点。指针命中优先，没有命中再退回最近中心——组容器是嵌套矩形，
 * 纯 closestCenter 会把指针吸到很远的目标上。
 */
const sidebarCollisionDetection: CollisionDetection = (args) => {
  const activeType = args.active.data.current?.type;
  const droppableContainers = args.droppableContainers.filter((container) => {
    const type = container.data.current?.type;
    if (activeType === 'group-header') return type === 'group-header';
    return type === 'list' || type === 'group-drop';
  });

  const scoped = { ...args, droppableContainers };
  const pointer = pointerWithin(scoped);
  if (pointer.length > 0) return pointer;
  return closestCenter(scoped);
};

/** 侧栏里的单个列表：整行可拖拽，点击仍然是导航，右键出列表菜单。 */
function SortableListButton({
  list,
  active,
  count,
  zones,
  isFirst,
  isLast,
  onNavigate,
  onMoveList,
  onMoveListToZone,
  onDuplicateList,
  onPrintList,
  onDeleteList,
  draggedRef,
}: {
  list: ListRow;
  active: boolean;
  count: number;
  /** 右键「移动到」的目标区（未分组 + 各分组），当前区由构建器排除 */
  zones: { id: string | null; name: string }[];
  isFirst: boolean;
  isLast: boolean;
  onNavigate: (view: View) => void;
  onMoveList: (direction: 'up' | 'down') => void;
  onMoveListToZone: (groupId: string | null) => void;
  onDuplicateList: () => void;
  onPrintList: () => void;
  onDeleteList: () => void;
  draggedRef: { current: boolean };
}) {
  const { t } = useI18n();
  const menu = useContextMenu();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: list.id,
    data: { type: 'list', groupId: list.groupId ?? null } satisfies ListDragData,
  });

  const menuItems = buildListMenuItems(list, {
    t,
    isFirst,
    isLast,
    zones,
    onMoveToZone: onMoveListToZone,
    onMove: onMoveList,
    onDuplicate: onDuplicateList,
    onPrint: onPrintList,
    onDelete: () => {
      void confirmDelete(
        t('list.deleteConfirm', { name: list.name }),
        t('confirm.deleteListTitle'),
      ).then((confirmed) => {
        if (confirmed) onDeleteList();
      });
    },
  });

  return (
    <li
      ref={setNodeRef}
      className={`sidebar-list-item${isDragging ? ' is-dragging' : ''}`}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <button
        type="button"
        className={`sidebar-item list-item${active ? ' is-active' : ''}`}
        aria-current={active ? 'page' : undefined}
        onClick={() => {
          // 拖拽结束后的那次 click 不应该顺带导航
          if (draggedRef.current) return;
          onNavigate({ kind: 'list', id: list.id });
        }}
        onContextMenu={(event) => {
          if (!getContextMenuEnabled()) return;
          event.preventDefault();
          menu.openAt({ x: event.clientX, y: event.clientY });
        }}
        {...attributes}
        {...listeners}
      >
        <span className="list-dot" style={{ background: listColor(list.color) }} />
        <span className="list-name">{list.name}</span>
        {count > 0 ? <span className="list-count">{count}</span> : null}
      </button>
      {menu.position ? (
        <ContextMenu position={menu.position} items={menuItems} onClose={menu.close} />
      ) : null}
    </li>
  );
}

/** 侧栏里的一个分组：组头可拖拽排序、可折叠、可右键，组体接收列表拖入。 */
function GroupSection({
  section,
  collapsed,
  view,
  counts,
  isFirst,
  isLast,
  zones,
  onNavigate,
  onToggleCollapse,
  onRename,
  onDelete,
  onMoveGroup,
  onMoveList,
  onMoveListToZone,
  onDuplicateList,
  onPrintList,
  onDeleteList,
  draggedRef,
}: {
  section: SidebarGroupSection;
  collapsed: boolean;
  view: View;
  counts: Record<string, number>;
  isFirst: boolean;
  isLast: boolean;
  zones: { id: string | null; name: string }[];
  onNavigate: (view: View) => void;
  onToggleCollapse: (groupId: string) => void;
  onRename: (groupId: string, name: string) => void;
  onDelete: (groupId: string) => void;
  onMoveGroup: (direction: 'up' | 'down') => void;
  onMoveList: (listId: string, direction: 'up' | 'down') => void;
  onMoveListToZone: (listId: string, groupId: string | null) => void;
  onDuplicateList: (listId: string) => void;
  onPrintList: (listId: string) => void;
  onDeleteList: (listId: string) => void;
  draggedRef: { current: boolean };
}) {
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const menu = useContextMenu();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: section.group.id,
    data: { type: 'group-header' } satisfies GroupHeaderDragData,
  });
  const { setNodeRef: setDropRef } = useDroppable({
    id: `group-drop:${section.group.id}`,
    data: { type: 'group-drop', groupId: section.group.id } satisfies GroupDropData,
  });

  const memberCount = section.lists.reduce((sum, list) => sum + (counts[list.id] ?? 0), 0);

  const menuItems = buildGroupMenuItems(section.group, {
    t,
    isFirst,
    isLast,
    onRename: () => setEditing(true),
    onMove: onMoveGroup,
    onUngroup: () => {
      if (draggedRef.current) return;
      // 与组头垃圾桶按钮同一确认：组内列表回到未分组，不删列表
      void confirmDelete(
        t('group.deleteConfirm', { name: section.group.name }),
        t('confirm.deleteGroupTitle'),
      ).then((confirmed) => {
        if (confirmed) onDelete(section.group.id);
      });
    },
  });

  if (editing) {
    // 重命名期间不参与拖拽：一个普通输入行，Enter / blur 提交、Escape 还原
    return (
      <li className="sidebar-group is-editing">
        <input
          className="group-rename-input"
          key={section.group.name}
          defaultValue={section.group.name}
          maxLength={LIMITS.groupName}
          autoFocus
          aria-label={t('group.rename')}
          onBlur={(event) => {
            setEditing(false);
            const value = event.currentTarget.value.trim();
            if (value && value !== section.group.name) onRename(section.group.id, value);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              event.currentTarget.blur();
            } else if (event.key === 'Escape') {
              event.currentTarget.value = section.group.name;
              event.currentTarget.blur();
            }
          }}
        />
      </li>
    );
  }

  return (
    <li
      ref={setDropRef}
      className={`sidebar-group${collapsed ? ' is-collapsed' : ''}`}
    >
      <div
        ref={setNodeRef}
        className={`group-header${isDragging ? ' is-dragging' : ''}`}
        style={{ transform: CSS.Translate.toString(transform), transition }}
        onContextMenu={(event) => {
          if (!getContextMenuEnabled()) return;
          event.preventDefault();
          menu.openAt({ x: event.clientX, y: event.clientY });
        }}
      >
        {/* 折叠是独立的键盘可达入口：组名按钮的 Enter 被 KeyboardSensor 占用为拖拽 */}
        <button
          type="button"
          className="group-chevron-btn"
          aria-expanded={!collapsed}
          aria-label={t('group.toggleCollapse')}
          onClick={() => {
            if (draggedRef.current) return;
            onToggleCollapse(section.group.id);
          }}
        >
          <Icon name="chevron" size={14} className="group-chevron" />
        </button>
        <button
          type="button"
          className="group-toggle"
          onClick={() => {
            if (draggedRef.current) return;
            onToggleCollapse(section.group.id);
          }}
          {...attributes}
          {...listeners}
        >
          <span className="group-name">{section.group.name}</span>
          {memberCount > 0 ? <span className="list-count">{memberCount}</span> : null}
        </button>
        <span className="group-actions">
          <button
            type="button"
            className="icon-btn group-action"
            aria-label={t('group.rename')}
            onClick={() => setEditing(true)}
          >
            <Icon name="pencil" size={13} />
          </button>
          <button
            type="button"
            className="icon-btn group-action"
            aria-label={t('group.delete')}
            onClick={() => {
              if (draggedRef.current) return;
              void confirmDelete(
                t('group.deleteConfirm', { name: section.group.name }),
                t('confirm.deleteGroupTitle'),
              ).then((confirmed) => {
                if (confirmed) onDelete(section.group.id);
              });
            }}
          >
            <Icon name="trash" size={13} />
          </button>
        </span>
      </div>
      {menu.position ? (
        <ContextMenu position={menu.position} items={menuItems} onClose={menu.close} />
      ) : null}
      {!collapsed ? (
        <SortableContext
          items={section.lists.map((list) => list.id)}
          strategy={verticalListSortingStrategy}
        >
          <ul className="sidebar-group-lists">
            {section.lists.map((list, index) => (
              <SortableListButton
                key={list.id}
                list={list}
                active={view.kind === 'list' && view.id === list.id}
                count={counts[list.id] ?? 0}
                zones={zones}
                isFirst={index === 0}
                isLast={index === section.lists.length - 1}
                onNavigate={onNavigate}
                onMoveList={(direction) => onMoveList(list.id, direction)}
                onMoveListToZone={(groupId) => onMoveListToZone(list.id, groupId)}
                onDuplicateList={() => onDuplicateList(list.id)}
                onPrintList={() => onPrintList(list.id)}
                onDeleteList={() => onDeleteList(list.id)}
                draggedRef={draggedRef}
              />
            ))}
            {section.lists.length === 0 ? (
              <li className="group-empty" aria-hidden="true">
                {t('group.empty')}
              </li>
            ) : null}
          </ul>
        </SortableContext>
      ) : null}
    </li>
  );
}

export function Sidebar({
  lists,
  groups,
  counts,
  mydayCount,
  plannedCount,
  importantCount,
  smartVisible,
  view,
  open,
  onNavigate,
  onNewList,
  onNewGroup,
  onReorderList,
  onSetListGroup,
  onReorderGroup,
  onRenameGroup,
  onDeleteGroup,
  onDuplicateList,
  onDeleteList,
  onPrintList,
}: {
  lists: ListRow[];
  groups: GroupRow[];
  counts: Record<string, number>;
  /** 「我的一天」入口的计数；与 MyDayView 的任务总数同口径 */
  mydayCount: number;
  /** 「计划内」入口的未完成计数；与 PlannedView 的任务总数同口径 */
  plannedCount: number;
  /** 「重要」入口的未完成星标计数；与 ImportantView 的任务总数同口径 */
  importantCount: number;
  /** 四个可开关智能列表的可见性：显示开关 + 自动隐藏 + 当前视图豁免，在 Workspace 统一算好 */
  smartVisible: { planned: boolean; important: boolean; all: boolean; completed: boolean };
  view: View;
  open: boolean;
  onNavigate: (view: View) => void;
  onNewList: (name: string) => void;
  onNewGroup: (name: string) => void;
  onReorderList: (id: string, previousKey: string | null, nextKey: string | null) => void;
  onSetListGroup: (
    id: string,
    groupId: string | null,
    previousKey: string | null,
    nextKey: string | null,
  ) => void;
  onReorderGroup: (id: string, previousKey: string | null, nextKey: string | null) => void;
  onRenameGroup: (id: string, name: string) => void;
  onDeleteGroup: (id: string) => void;
  /** 右键菜单：复制列表（名字由调用方拼好副本后缀） */
  onDuplicateList: (id: string) => void;
  /** 右键菜单：删除列表（确认在调用方） */
  onDeleteList: (id: string) => void;
  /** 右键菜单：打印列表 */
  onPrintList: (id: string) => void;
}) {
  const { t } = useI18n();
  // 新建列表 / 新建分组是「点击才出现输入框」的行内编辑：平时只显示按钮
  const [addingList, setAddingList] = useState(false);
  const [addingGroup, setAddingGroup] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [newGroupName, setNewGroupName] = useState('');
  const sensors = useSortableSensors();
  const draggedRef = useRef(false);
  const branding = useBranding();

  // 内置「任务」列表不进用户列表区（它在导航区有自己的固定入口）
  const userLists = useMemo(
    () => lists.filter((list) => list.id !== TASKS_LIST_ID),
    [lists],
  );
  // 分节是纯计算：未分组在上、分组在下，悬空 groupId 兜底为未分组
  const sections = useMemo(() => groupSidebarLists(userLists, groups), [userLists, groups]);

  // 右键「移动到」的目标区：未分组 + 各分组（当前所在区由构建器排除）
  const zones = useMemo(
    () => [
      { id: null, name: t('list.ungroupedZone') },
      ...groups.map((group) => ({ id: group.id, name: group.name })),
    ],
    [groups, t],
  );

  // 右键上移 / 下移：在列表所在的区（未分组或所属分组）内找邻居槽位
  const handleMoveList = (listId: string, direction: 'up' | 'down') => {
    const zone = sections.ungrouped.some((list) => list.id === listId)
      ? sections.ungrouped
      : (sections.groups.find((section) => section.lists.some((list) => list.id === listId))
          ?.lists ?? []);
    const neighbors = moveNeighborKeys(zone, listId, direction);
    if (!neighbors) return;
    onReorderList(listId, neighbors.previousKey, neighbors.nextKey);
  };

  // 右键「移动到」：追加到目标区末尾（与拖拽落入分组的落点规则一致）
  const handleMoveListToZone = (listId: string, groupId: string | null) => {
    const members =
      groupId === null
        ? sections.ungrouped
        : (sections.groups.find((section) => section.group.id === groupId)?.lists ?? []);
    const previousKey = members.length > 0 ? members[members.length - 1]!.orderKey : null;
    onSetListGroup(listId, groupId, previousKey, null);
  };

  // 组间上移 / 下移
  const handleMoveGroup = (groupId: string, direction: 'up' | 'down') => {
    const neighbors = moveNeighborKeys(
      sections.groups.map((section) => ({ id: section.group.id, orderKey: section.group.orderKey })),
      groupId,
      direction,
    );
    if (!neighbors) return;
    onReorderGroup(groupId, neighbors.previousKey, neighbors.nextKey);
  };

  // 折叠状态只存本机
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => readCollapsedGroupIds());
  const toggleCollapse = (groupId: string) => {
    const next = new Set(collapsedIds);
    if (next.has(groupId)) {
      next.delete(groupId);
    } else {
      next.add(groupId);
    }
    setCollapsedIds(next);
    // 副作用放在 setState 之外：updater 必须保持纯函数（StrictMode 会双调）
    writeCollapsedGroupIds(next);
  };

  // Enter（表单提交）或失焦都算提交；空名字不创建，行直接恢复原状
  const commitList = () => {
    const name = newListName.trim();
    setAddingList(false);
    setNewListName('');
    if (name) onNewList(name);
  };

  const commitGroup = () => {
    const name = newGroupName.trim();
    setAddingGroup(false);
    setNewGroupName('');
    if (name) onNewGroup(name);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) return;
    const activeData = active.data.current as ListDragData | GroupHeaderDragData | undefined;

    // 组拖组：组间重排
    if (activeData?.type === 'group-header') {
      if (over.id === active.id) return;
      const fromIndex = sections.groups.findIndex((s) => s.group.id === active.id);
      const toIndex = sections.groups.findIndex((s) => s.group.id === over.id);
      if (fromIndex < 0 || toIndex < 0) return;
      const reordered = arrayMove(sections.groups, fromIndex, toIndex);
      const previousKey = toIndex > 0 ? reordered[toIndex - 1]!.group.orderKey : null;
      const nextKey =
        toIndex < reordered.length - 1 ? reordered[toIndex + 1]!.group.orderKey : null;
      onReorderGroup(String(active.id), previousKey, nextKey);
      return;
    }

    if (activeData?.type !== 'list') return;
    const listId = String(active.id);
    const overId = String(over.id);
    if (overId === listId) return;
    const overData = over.data.current as ListDragData | GroupDropData | undefined;

    // 落点是分组容器（含折叠组的组头区域）：追加到该组末尾
    if (overData?.type === 'group-drop') {
      const groupId = overData.groupId;
      const members = sections.groups.find((s) => s.group.id === groupId)?.lists ?? [];
      const previousKey = members.length > 0 ? members[members.length - 1]!.orderKey : null;
      onSetListGroup(listId, groupId, previousKey, null);
      return;
    }

    // 落点是另一个列表项：同区重排或跨区移动
    const destGroupId = overData?.type === 'list' ? overData.groupId : null;
    const destZone =
      destGroupId === null
        ? sections.ungrouped
        : (sections.groups.find((s) => s.group.id === destGroupId)?.lists ?? []);
    const overIndex = destZone.findIndex((list) => list.id === overId);
    if (overIndex < 0) return;

    if ((activeData.groupId ?? null) === destGroupId) {
      const fromIndex = destZone.findIndex((list) => list.id === listId);
      if (fromIndex < 0 || fromIndex === overIndex) return;
      const reordered = arrayMove(destZone, fromIndex, overIndex);
      const previousKey = overIndex > 0 ? reordered[overIndex - 1]!.orderKey : null;
      const nextKey = overIndex < reordered.length - 1 ? reordered[overIndex + 1]!.orderKey : null;
      onReorderList(listId, previousKey, nextKey);
      return;
    }

    // 跨区移动：插到落点列表的位置（它让位下移）
    const insertIndex = overIndex;
    const previousKey = insertIndex > 0 ? destZone[insertIndex - 1]!.orderKey : null;
    const nextKey = insertIndex < destZone.length ? destZone[insertIndex]!.orderKey : null;
    onSetListGroup(listId, destGroupId, previousKey, nextKey);
  };

  return (
    <aside className={`sidebar${open ? ' is-open' : ''}`} aria-label={t('sidebar.nav')}>
      <div className="brand">
        <span className="brand-mark" aria-hidden="true">
          <img
            className="brand-mark-img"
            src={
              branding.hasCustomIcon && branding.iconVersion !== null
                ? brandIconUrl(192, branding.iconVersion)
                : '/icons/icon-192.png'
            }
            alt=""
          />
        </span>
        {branding.appName}
      </div>

      <nav className="sidebar-nav">
        {NAV.filter((item) => {
          // 我的一天固定显示；其余四个智能列表的可见性由设置开关 + 自动隐藏决定
          switch (item.view.kind) {
            case 'planned':
              return smartVisible.planned;
            case 'important':
              return smartVisible.important;
            case 'all':
              return smartVisible.all;
            case 'completed':
              return smartVisible.completed;
            default:
              return true;
          }
        }).map((item) => {
          // 「任务」是 list 视图，命中判断必须比对 id，不能只看 kind
          const active =
            item.view.kind === 'list'
              ? view.kind === 'list' && view.id === item.view.id
              : view.kind === item.view.kind;
          // 导航项只有「我的一天」「计划内」「重要」带计数；为 0 时不显示，与列表项口径一致
          const count =
            item.view.kind === 'myday'
              ? mydayCount
              : item.view.kind === 'planned'
                ? plannedCount
                : item.view.kind === 'important'
                  ? importantCount
                  : undefined;
          return (
            <button
              key={item.labelKey}
              type="button"
              className={`sidebar-item${active ? ' is-active' : ''}`}
              aria-current={active ? 'page' : undefined}
              onClick={() => onNavigate(item.view)}
            >
              <Icon name={item.icon} size={18} />
              <span className="list-name">{t(item.labelKey)}</span>
              {count !== undefined && count > 0 ? (
                <span className="list-count">{count}</span>
              ) : null}
            </button>
          );
        })}
        <TasksNavItem
          active={view.kind === 'list' && view.id === TASKS_LIST_ID}
          count={counts[TASKS_LIST_ID] ?? 0}
          onNavigate={onNavigate}
        />
      </nav>

      <div className="divider" />
      <div className="section-label">{t('sidebar.lists')}</div>

      <DndContext
        id="sidebar-lists"
        sensors={sensors}
        collisionDetection={sidebarCollisionDetection}
        onDragStart={() => {
          draggedRef.current = true;
        }}
        onDragEnd={(event) => {
          handleDragEnd(event);
          // click 在 dragend 之后触发；延后一拍再允许点击导航
          setTimeout(() => {
            draggedRef.current = false;
          }, 0);
        }}
        onDragCancel={() => {
          draggedRef.current = false;
        }}
      >
        <SortableContext
          items={sections.ungrouped.map((list) => list.id)}
          strategy={verticalListSortingStrategy}
        >
          <ul className="sidebar-lists">
            {sections.ungrouped.map((list, index) => (
              <SortableListButton
                key={list.id}
                list={list}
                active={view.kind === 'list' && view.id === list.id}
                count={counts[list.id] ?? 0}
                zones={zones}
                isFirst={index === 0}
                isLast={index === sections.ungrouped.length - 1}
                onNavigate={onNavigate}
                onMoveList={(direction) => handleMoveList(list.id, direction)}
                onMoveListToZone={(groupId) => handleMoveListToZone(list.id, groupId)}
                onDuplicateList={() => onDuplicateList(list.id)}
                onPrintList={() => onPrintList(list.id)}
                onDeleteList={() => onDeleteList(list.id)}
                draggedRef={draggedRef}
              />
            ))}
          </ul>
        </SortableContext>

        {sections.groups.length > 0 ? (
          <SortableContext
            items={sections.groups.map((section) => section.group.id)}
            strategy={verticalListSortingStrategy}
          >
            <ul className="sidebar-groups">
              {sections.groups.map((section, index) => (
                <GroupSection
                  key={section.group.id}
                  section={section}
                  collapsed={collapsedIds.has(section.group.id)}
                  view={view}
                  counts={counts}
                  isFirst={index === 0}
                  isLast={index === sections.groups.length - 1}
                  zones={zones}
                  onNavigate={onNavigate}
                  onToggleCollapse={toggleCollapse}
                  onRename={onRenameGroup}
                  onDelete={onDeleteGroup}
                  onMoveGroup={(direction) => handleMoveGroup(section.group.id, direction)}
                  onMoveList={handleMoveList}
                  onMoveListToZone={handleMoveListToZone}
                  onDuplicateList={onDuplicateList}
                  onPrintList={onPrintList}
                  onDeleteList={onDeleteList}
                  draggedRef={draggedRef}
                />
              ))}
            </ul>
          </SortableContext>
        ) : null}
      </DndContext>

      {/* 新建分组：点右侧小按钮后，在「新建列表」上方临时插一行输入，失焦即收起 */}
      {addingGroup ? (
        <form
          className="new-list new-group"
          onSubmit={(event) => {
            event.preventDefault();
            commitGroup();
          }}
        >
          <Icon name="folder" size={16} />
          <input
            value={newGroupName}
            maxLength={LIMITS.groupName}
            onChange={(event) => setNewGroupName(event.target.value)}
            placeholder={t('sidebar.untitledGroup')}
            aria-label={t('sidebar.newGroup')}
            autoFocus
            autoComplete="off"
            onBlur={commitGroup}
            onKeyDown={(event) => {
              // Escape 直接放弃：清空后卸载输入行（卸载不会触发 blur，不会误提交）
              if (event.key === 'Escape') {
                event.preventDefault();
                setAddingGroup(false);
                setNewGroupName('');
              }
            }}
          />
        </form>
      ) : null}

      <div className="new-list-bar">
        {addingList ? (
          <form
            className="new-list"
            onSubmit={(event) => {
              event.preventDefault();
              commitList();
            }}
          >
            <Icon name="plus" size={16} />
            <input
              value={newListName}
              maxLength={LIMITS.listName}
              onChange={(event) => setNewListName(event.target.value)}
              placeholder={t('sidebar.newList')}
              aria-label={t('sidebar.newList')}
              autoFocus
              autoComplete="off"
              onBlur={commitList}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.preventDefault();
                  setAddingList(false);
                  setNewListName('');
                }
              }}
            />
          </form>
        ) : (
          <button type="button" className="new-list-btn" onClick={() => setAddingList(true)}>
            <Icon name="plus" size={16} />
            <span className="new-list-label">{t('sidebar.newList')}</span>
          </button>
        )}
        <button
          type="button"
          className="new-group-btn"
          aria-label={t('sidebar.newGroup')}
          onClick={() => setAddingGroup(true)}
        >
          <Icon name="folderPlus" size={16} />
        </button>
      </div>

      <div className="sidebar-foot">
        <button
          type="button"
          className={`sidebar-item${view.kind === 'settings' ? ' is-active' : ''}`}
          aria-current={view.kind === 'settings' ? 'page' : undefined}
          onClick={() => onNavigate({ kind: 'settings' })}
        >
          <Icon name="settings" size={18} />
          <span className="list-name">{t('nav.settings')}</span>
        </button>
      </div>
    </aside>
  );
}
