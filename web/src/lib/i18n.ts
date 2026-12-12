/**
 * 界面语言：中文 / English。
 *
 * 语言选择只保存在本机（localStorage），不参与同步：同一份数据的展示语言
 * 应该由正在使用这台设备的人决定，没必要跨端覆盖。
 *
 * 默认「跟随系统」：只看浏览器首选语言，zh 开头用中文，其余一律英文。
 * 没有 window（测试 / SSR）时固定中文，跟仓库默认文案保持一致。
 */

export type Lang = 'zh' | 'en';
export type LangMode = 'system' | Lang;

/** 与 index.html 内联脚本里的键保持一致；改这里记得同步改那边。 */
const STORAGE_KEY = 'tada.lang';

export type MessageVars = Record<string, string | number>;

const zh = {
  /* 通用 */
  'common.reload': '重新加载',
  'common.close': '关闭',
  'common.closeMenu': '关闭菜单',
  'common.saved': '已保存',
  'common.delete': '删除',
  'common.cancel': '取消',
  'common.listName': '列表名称',
  'common.unknownList': '未知列表',
  'common.moveUp': '上移',
  'common.moveDown': '下移',

  /* 应用内确认框 */
  'confirm.deleteTitle': '删除任务？',
  'confirm.deleteSubtaskTitle': '删除子任务？',
  'confirm.deleteListTitle': '删除列表？',
  'confirm.deleteGroupTitle': '删除分组？',
  'confirm.completeTitle': '完成父任务？',
  'confirm.completeAll': '一并完成',
  'confirm.unpairTitle': '解除配对？',

  /* 侧栏 / 导航 */
  'nav.myday': '我的一天',
  'nav.today': '今天',
  'nav.planned': '计划内',
  'nav.important': '重要',
  'nav.all': '全部',
  'nav.completed': '已完成',
  'nav.tasks': '任务',
  'nav.settings': '设置',
  'sidebar.nav': '导航',
  'sidebar.lists': '列表',
  'sidebar.newList': '新建列表',
  'sidebar.newGroup': '新建分组',
  'sidebar.untitledGroup': '未命名的组',

  /* 分组 */
  'group.rename': '重命名分组',
  'group.delete': '删除分组',
  'group.deleteConfirm': '「{name}」将被删除，组内列表会回到顶层。',
  'group.empty': '把列表拖到这里',
  'group.toggleCollapse': '折叠或展开分组',
  'group.ungroup': '取消分组列表',

  /* 顶栏 */
  'topbar.openMenu': '打开菜单',
  'topbar.search': '搜索任务',
  'topbar.searchPlaceholder': '搜索任务…',
  'topbar.clearSearch': '清空搜索',

  /* 启动 / 崩溃兜底 */
  'app.sessionExpired': '凭证失效，请重新配对',
  'app.dbOpenFailed': '无法打开本地数据库',
  'app.loading': '正在加载本地数据…',
  'errors.boundaryTitle': '界面遇到了一点问题',
  'errors.boundaryHint':
    '本地数据仍然保存在这台设备上。重新加载通常就能恢复；如果反复出现，请重新加载后到设置导出一份备份再反馈。',

  /* 视图 */
  'myday.count': '{count} 个计划',
  'myday.emptyTitle': '我的一天是空的',
  'myday.emptyHint': '从其他列表把任务加进来，或直接在下面输入新建。每天都是空白的一天，未完成的任务仍留在原列表。',
  'myday.dueToday': '今天截止',

  'today.overdue': '逾期',

  'planned.count': '{count} 个待办',
  'planned.tomorrow': '明天',
  'planned.thisWeek': '本周',
  'planned.later': '以后',
  'planned.emptyTitle': '没有计划中的任务',
  'planned.emptyHint': '给任务设置截止日期，它就会按日期出现在这里。',

  'important.count': '{count} 个重要',
  'important.emptyTitle': '没有重要的任务',
  'important.emptyHint': '点击任务行或详情里的星标，重要的任务就会出现在这里。',

  'all.count': '{count} 个未完成',
  'all.emptyTitle': '没有未完成的任务',
  'all.emptyHint': '所有事情都处理完了，或者还没有开始。',

  'completed.count': '{count} 个',
  'completed.emptyTitle': '还没有已完成的任务',
  'completed.emptyHint': '完成的任务会归档到这里，可以随时恢复。',

  'search.title': '搜索 “{query}”',
  'search.count': '{count} 个结果',
  'search.emptyTitle': '没有匹配的任务',
  'search.emptyHint': '换个关键词试试，标题和备注都会被搜索。',

  'list.missingTitle': '列表不存在',
  'list.missingHint': '它可能已在其他设备上删除。',
  'list.backToMyday': '回到我的一天',
  'list.deleteConfirm': '「{name}」及列表内的任务都会被删除，无法撤销。',
  'list.changeColor': '修改列表颜色',
  'list.delete': '删除列表',
  'list.colorGroup': '列表颜色',
  'list.emptyTitle': '这个列表还没有任务',
  'list.emptyHint': '在上面的输入框写点什么，回车就能创建。',
  'list.moveTo': '将列表移动到…',
  'list.ungroupedZone': '未分组',
  'list.duplicate': '复制列表',
  'list.print': '打印此列表',
  'list.copySuffix': '（副本）',

  'quickAdd.aria': '添加任务',
  'quickAdd.placeholder': '添加任务，回车创建',
  'quickAdd.mydayAria': '添加任务到我的一天',
  'quickAdd.mydayPlaceholder': '添加任务到我的一天，回车创建',

  /* 任务行 / 详情 */
  'task.drag': '拖拽排序',
  'task.markDone': '标记为完成',
  'task.markUndone': '标记为未完成',
  'task.star': '标为重要',
  'task.unstar': '取消重要',
  'task.addToMyDay': '添加到我的一天',
  'task.removeFromMyDay': '从我的一天移除',
  'task.titleLabel': '任务标题',
  'task.parentTooltip': '所属父任务：{name}',
  'task.subtaskProgress': '子任务 {done}/{total} 已完成',
  'task.more': '更多操作',
  'task.rename': '重命名',
  'task.moveTo': '将任务移动到…',
  'task.delete': '删除任务',
  'task.deleteConfirm': '「{title}」将被删除，这项操作无法撤销。',
  'task.dueToday': '今天到期',
  'task.dueTomorrow': '明天到期',
  'task.createList': '根据此任务创建新列表',
  'task.copyTo': '将任务复制到…',
  'task.copyMarkdown': '复制为 Markdown',

  'detail.dialogLabel': '任务详情',
  'detail.parent': '父任务',
  'detail.parentDeleted': '已删除',
  'detail.notes': '备注',
  'detail.notesPlaceholder': '添加备注',
  'detail.write': '写入',
  'detail.preview': '预览',
  'detail.previewEmpty': '没有可预览的内容',
  'detail.markSubtaskDone': '标记子任务为完成',
  'detail.markSubtaskUndone': '标记子任务为未完成',
  'detail.deleteSubtask': '删除子任务',
  'detail.deleteSubtaskConfirmNamed': '「{title}」将被删除，无法撤销。',
  'detail.deleteSubtaskConfirm': '这个子任务将被删除，无法撤销。',
  'detail.deleteTaskConfirm': '这项任务及其子任务都会被删除，无法撤销。',
  'detail.addSubtask': '添加子任务',
  'detail.addSubtaskPlaceholder': '添加子任务，回车创建',
  'detail.dueDate': '截止日期',
  'detail.clearDueDate': '清除截止日期',
  'detail.list': '所属列表',
  'detail.cascadeConfirm': '还有 {count} 个未完成的子任务。要把它们一起标记为完成吗？',
  'detail.createdAt': '创建于 {date}',
  'detail.completedAt': '完成于 {date}',

  /* 同步状态 */
  'sync.unpaired': '仅本机',
  'sync.offline': '离线',
  'sync.syncing': '同步中',
  'sync.synced': '已同步',
  'sync.error': '同步失败',
  'sync.tooltip': '{label}：{error}',

  /* 设置 */
  'settings.appearanceHint': '「跟随系统」随设备自动切换；手动选择只影响这台设备。',
  'settings.themeGroup': '外观模式',
  'settings.styleGroup': '外观风格',
  'settings.styleHint':
    '经典是默认外观；Fluent 参照 Microsoft To Do 的观感。选择只影响这台设备。',
  'style.classic': '经典',
  'style.fluent': 'Fluent',
  'theme.system': '跟随系统',
  'theme.light': '日间',
  'theme.dark': '夜间',

  /* 壁纸（外观页签）：只存本机、不参与同步；内置壁纸由代码绘制，无图片资源 */
  'settings.wallpaper': '壁纸',
  'settings.wallpaperHint': '内置壁纸由代码实时绘制，不占安装体积；壁纸与选择只保存在这台设备。',
  'wallpaper.none': '无',
  'wallpaper.custom': '自定义壁纸',
  'wallpaper.customRemove': '移除自定义壁纸',
  'wallpaper.visibility': '壁纸可见度',
  'wallpaper.visibilityHint': '0% 隐藏壁纸，100% 完全显示壁纸。',
  'wallpaper.blur': '壁纸模糊',
  'wallpaper.blurHint': '仅模糊壁纸，0 为关闭。',
  'wallpaper.reset': '恢复默认',
  'wallpaper.art.dune': '沙丘晨光',
  'wallpaper.art.ridge': '靛蓝山脊',
  'wallpaper.art.cloud': '沧海流云',
  'wallpaper.art.aurora': '极光夜幕',
  'wallpaper.art.quartz': '蔷薇晶石',
  'wallpaper.art.orbit': '静谧星轨',

  'settings.language': '语言',
  'settings.languageHint': '「跟随系统」按浏览器语言自动选择；手动选择只影响这台设备。',
  'settings.languageGroup': '界面语言',
  'settings.langSystem': '跟随系统',

  'settings.myday': '我的一天',
  'myday.autoTodaySetting': '显示「今天截止」的任务',
  'myday.autoTodayHint':
    '开启后，截止日期是今天的任务会自动出现在我的一天；不想看到某条就改它的截止日期。选择只影响这台设备。',
  'myday.autoTodayOn': '开启',
  'myday.autoTodayOff': '关闭',

  /* 设置页签 */
  'settings.tab.general': '常规',
  'settings.tab.smart': '智能列表',
  'settings.tab.appearance': '外观',
  'settings.tab.sync': '同步与数据',

  /* 常规偏好 */
  'prefs.confirmDelete': '在删除前确认',
  'prefs.confirmDeleteHint':
    '删除任务、子任务、列表或分组前先弹出确认框。选择只影响这台设备。',
  'prefs.newTaskAtTop': '在顶部添加新任务',
  'prefs.newTaskAtTopHint':
    '开启后新任务插到列表顶部；关闭后追加到列表末尾。选择只影响这台设备。',
  'prefs.starredToTop': '将带有星标的任务移至顶部',
  'prefs.starredToTopHint':
    '开启后列表视图里星标任务排在最前；拖拽排序仍可在星标组内进行。选择只影响这台设备。',
  'prefs.completionSound': '播放完成提示音',
  'prefs.completionSoundHint': '勾选完成任务时播放一声短提示音。选择只影响这台设备。',
  'prefs.contextMenu': '显示右键单击菜单',
  'prefs.contextMenuHint':
    '关闭后，在任务 / 列表 / 分组上右键改为显示浏览器菜单；「⋯」按钮不受影响。选择只影响这台设备。',
  'prefs.on': '开启',
  'prefs.off': '关闭',

  /* 智能列表 */
  'settings.smartLists': '智能列表',
  'settings.smartHint': '控制侧栏导航区显示哪些智能列表。我的一天与内置「任务」始终显示。',
  'prefs.showSmart': '显示「{name}」',
  'prefs.hideEmpty': '自动隐藏空的智能列表',
  'prefs.hideEmptyHint':
    '没有任务的智能列表会暂时从侧栏消失，出现任务后自动回来。选择只影响这台设备。',

  'settings.localData': '本地数据',
  'settings.persistenceGranted':
    '已申请持久化存储，浏览器会尽量保留本地数据。仍建议定期导出备份。',
  'settings.persistenceDenied':
    '浏览器未授予持久化存储：清理站点数据或空间紧张时可能丢失。请定期导出备份。',
  'settings.persistenceUnsupported':
    '当前浏览器不支持持久化申请。清理站点数据会丢失本地数据，请定期导出备份。',
  'settings.export': '导出备份',
  'settings.backupHint':
    '备份是 JSON 文件，包含列表和任务（含已删除墓碑），不包含配对 token。',
  'settings.exported': '已导出 {file}',

  'settings.deviceName': '设备名',
  'settings.deviceNameHint':
    '配对时登记到中继；连接后修改只影响本机显示，不会更新服务端记录。',

  'settings.relay': '中继',
  'settings.relayConnected': '已连接，多端同步在后台进行。',
  'settings.relayDisconnected': '未连接。数据只保存在这台设备上，连接后可多端同步。',
  'settings.lastSync': '上次同步',
  'settings.pending': '待同步改动',
  'settings.pendingCount': '{count} 条',
  'settings.quarantined': '不合法数据',
  'settings.quarantinedHint':
    '不合法数据 {count} 条，已跳过。数据仍保留在本地，修正后会重新同步。',
  'settings.clearQuarantine': '清除提示',
  'settings.cursor': '同步游标',
  'settings.addDevice': '添加新设备',
  'settings.addDeviceHint': '生成一次性配对码：手机扫码，或把链接发到另一台电脑。',
  'settings.pairingFootnote':
    '配对码由中继一次性签发，10 分钟内有效。不连接也可以正常使用，数据只保存在本机。',
  'settings.syncNow': '立即同步',
  'settings.syncing': '同步中…',
  'settings.reseed': '重新上传本地数据',
  'settings.reseedDone': '已加入 {count} 条',
  'settings.unpair': '解除配对',
  'settings.unpairConfirm':
    '本地数据会保留，之后仍可照常使用；重新配对后才能继续多端同步。',
  'settings.reseedFootnote':
    '「重新上传本地数据」会把本地所有未删除的行重新排队推送，用于换到一台空服务器后补推。解除配对只清除本机的 token；任务数据仍保留在本地与中继上。',

  /* 配对表单 */
  'pairing.code': '配对码',
  'pairing.codePlaceholder': '例如 A1B2C3D4E5',
  'pairing.deviceName': '设备名',
  'pairing.codeRequired': '请输入完整的配对码',
  'pairing.nameRequired': '请填写设备名',
  'pairing.codeInvalid': '配对码无效或已过期',
  'pairing.httpError': '连接失败（HTTP {status}）',
  'pairing.failed': '连接失败，请重试',
  'pairing.connecting': '正在连接…',
  'pairing.connect': '连接中继',
  'pairing.mint': '生成配对二维码',
  'pairing.minting': '生成中…',
  'pairing.qrAlt': '配对二维码',
  'pairing.link': '配对链接',
  'pairing.copyLink': '复制链接',
  'pairing.linkCopied': '已复制',
  'pairing.copyFailed': '复制失败，请手动选择链接复制',
  'pairing.regenerate': '重新生成',
  'pairing.qrExpires': '有效期至 {time}，只能用一次。链接只发给你自己的设备。',
  'pairing.mintFailed': '生成配对码失败，请重试',
  'pairing.mintUnauthorized': '凭证已失效，请先在这台设备重新配对',

  /* 实例品牌 */
  'branding.title': '实例品牌',
  'branding.hint':
    '名称和图标保存在中继上，对所有连接的设备生效；离线设备下次连接后更新。',
  'branding.appName': '应用名称',
  'branding.nameEmpty': '应用名称不能为空',
  'branding.icon': '应用图标',
  'branding.iconHint':
    '选一个内置图标，或上传自己的正方形图片；保存时会转成 512×512 PNG 存到中继。经典对勾可以改底色和图形颜色。',
  'branding.pendingHint': '新图标将在保存后生效',
  'branding.iconPreview': '应用图标预览',
  'branding.preview': '预览',
  'branding.current': '当前',
  'branding.builtinGroup': '内置图标',
  'branding.plate': '底色',
  'branding.plateAria': '经典对勾底色',
  'branding.mark': '图形',
  'branding.markAria': '经典对勾图形颜色',
  'branding.swap': '交换',
  'branding.paletteGroup': '经典对勾配色',
  'branding.contrast': '底色和图形颜色的对比度是 {ratio}:1',
  'branding.contrastLow': '，小尺寸可能看不清。',
  'branding.contrastOk': '。',
  'branding.chooseIcon': '选择应用图标',
  'branding.cancel': '取消选择',
  'branding.restoreDefault': '恢复默认图标',
  'branding.saving': '保存中…',
  'branding.generating': '生成中…',
  'branding.save': '保存',
  'branding.homeScreenHint':
    '已添加到主屏幕的应用需要删除后重新添加，名字和图标才会更新。',
  'branding.errorGenerate': '无法生成图标',
  'branding.errorReadImage': '无法读取图片',
  'branding.errorReadBuiltin': '无法读取内置图标',
  'branding.errorUnauthorized': '凭证失效，请重新配对',
  'branding.errorNetwork': '无法连接服务器',
  'branding.errorInvalid': '名称或图片不符合要求',
  'branding.errorSave': '保存失败',

  'branding.label.signet': '签名火漆',
  'branding.label.seal': '火漆印',
  'branding.label.notebook': '笔记本',
  'branding.label.ribbon': '纸与丝带',
  'branding.label.enamel': '珐琅勾',
  'branding.label.classic': '经典对勾',
  'branding.hint.default': '默认',
  'branding.hint.classic': '可改色',
  'branding.preset.goldInk': '金底墨勾',
  'branding.preset.navyGold': '深蓝金勾',
  'branding.preset.blueGold': '品牌蓝金勾',
  'branding.preset.blueWhite': '品牌蓝白勾',

  /* 颜色名称 */
  'colors.default': '默认',
  'colors.red': '红色',
  'colors.orange': '橙色',
  'colors.yellow': '黄色',
  'colors.green': '绿色',
  'colors.blue': '蓝色',
  'colors.indigo': '靛蓝',
  'colors.purple': '紫色',
  'colors.gray': '灰色',

  /* 日期 */
  'dates.today': '今天',
  'dates.tomorrow': '明天',
  'dates.yesterday': '昨天',
  'dates.neverSynced': '尚未同步',

  /* 错误文案 */
  'errors.timeout': '请求超时，请检查网络后重试',
  'errors.network': '无法连接服务器，请检查网络',
  'errors.dbLocked':
    '本地数据库打开超时：可能被其他 Tada 标签页占用。请关闭其他标签页后重试。',
  'errors.imageTooLarge': '图片不能超过 5 MB',
  'errors.wallpaperTooLarge': '壁纸图片不能超过 20 MB',
  'errors.readImage': '无法读取图片',
  'errors.unsupportedImage': '当前浏览器不支持图片处理',
  'errors.readBuiltin': '无法读取内置图标',
  'errors.builtinTooLarge': '内置图标超过 512 KiB',
  'errors.generateIcon': '无法生成图标',
  'errors.iconTooLarge': '生成的图标超过 512 KiB，请换一张更简单的图片',
} as const;

export type MessageKey = keyof typeof zh;

const en: Record<MessageKey, string> = {
  /* 通用 */
  'common.reload': 'Reload',
  'common.close': 'Close',
  'common.closeMenu': 'Close menu',
  'common.saved': 'Saved',
  'common.delete': 'Delete',
  'common.cancel': 'Cancel',
  'common.listName': 'List name',
  'common.unknownList': 'Unknown list',
  'common.moveUp': 'Move up',
  'common.moveDown': 'Move down',

  /* 应用内确认框 */
  'confirm.deleteTitle': 'Delete task?',
  'confirm.deleteSubtaskTitle': 'Delete subtask?',
  'confirm.deleteListTitle': 'Delete list?',
  'confirm.deleteGroupTitle': 'Delete group?',
  'confirm.completeTitle': 'Complete parent task?',
  'confirm.completeAll': 'Complete all',
  'confirm.unpairTitle': 'Unpair?',

  /* 侧栏 / 导航 */
  'nav.myday': 'My Day',
  'nav.today': 'Today',
  'nav.planned': 'Planned',
  'nav.important': 'Important',
  'nav.all': 'All',
  'nav.completed': 'Completed',
  'nav.tasks': 'Tasks',
  'nav.settings': 'Settings',
  'sidebar.nav': 'Navigation',
  'sidebar.lists': 'Lists',
  'sidebar.newList': 'New list',
  'sidebar.newGroup': 'New group',
  'sidebar.untitledGroup': 'Untitled group',

  /* 分组 */
  'group.rename': 'Rename group',
  'group.delete': 'Delete group',
  'group.deleteConfirm': '“{name}” will be deleted. Its lists will move back to the top level.',
  'group.empty': 'Drop lists here',
  'group.toggleCollapse': 'Collapse or expand group',
  'group.ungroup': 'Ungroup lists',

  /* 顶栏 */
  'topbar.openMenu': 'Open menu',
  'topbar.search': 'Search tasks',
  'topbar.searchPlaceholder': 'Search tasks…',
  'topbar.clearSearch': 'Clear search',

  /* 启动 / 崩溃兜底 */
  'app.sessionExpired': 'Session expired, pair this device again',
  'app.dbOpenFailed': 'Could not open the local database',
  'app.loading': 'Loading local data…',
  'errors.boundaryTitle': 'Something went wrong',
  'errors.boundaryHint':
    'Your local data is still on this device. Reloading usually fixes it; if it keeps happening, reload, export a backup from Settings, and report it.',

  /* 视图 */
  'myday.count': '{count} planned',
  'myday.emptyTitle': 'My Day is empty',
  'myday.emptyHint':
    'Add tasks from any list, or type below to create one. My Day starts fresh every day; unfinished tasks stay in their lists.',
  'myday.dueToday': 'Due today',

  'today.overdue': 'Overdue',

  'planned.count': '{count} to-dos',
  'planned.tomorrow': 'Tomorrow',
  'planned.thisWeek': 'This week',
  'planned.later': 'Later',
  'planned.emptyTitle': 'No planned tasks',
  'planned.emptyHint': 'Give a task a due date and it will show up here, grouped by date.',

  'important.count': '{count} starred',
  'important.emptyTitle': 'No important tasks',
  'important.emptyHint':
    'Tap the star on a task row or in its details and important tasks will show up here.',

  'all.count': '{count} open',
  'all.emptyTitle': 'Nothing left to do',
  'all.emptyHint': 'Everything is done, or nothing has been added yet.',

  'completed.count': '{count} done',
  'completed.emptyTitle': 'No completed tasks yet',
  'completed.emptyHint': 'Completed tasks are archived here and can be restored anytime.',

  'search.title': 'Search “{query}”',
  'search.count': '{count} found',
  'search.emptyTitle': 'No matching tasks',
  'search.emptyHint': 'Try another keyword. Titles and notes are both searched.',

  'list.missingTitle': 'List not found',
  'list.missingHint': 'It may have been deleted on another device.',
  'list.backToMyday': 'Back to My Day',
  'list.deleteConfirm': '“{name}” and its tasks will be deleted. This cannot be undone.',
  'list.changeColor': 'Change list color',
  'list.delete': 'Delete list',
  'list.colorGroup': 'List colors',
  'list.emptyTitle': 'This list is empty',
  'list.emptyHint': 'Type above and press Enter to add a task.',
  'list.moveTo': 'Move list to…',
  'list.ungroupedZone': 'No group',
  'list.duplicate': 'Duplicate list',
  'list.print': 'Print list',
  'list.copySuffix': ' (copy)',

  'quickAdd.aria': 'Add a task',
  'quickAdd.placeholder': 'Add a task, press Enter',
  'quickAdd.mydayAria': 'Add a task to My Day',
  'quickAdd.mydayPlaceholder': 'Add to My Day, press Enter',

  /* 任务行 / 详情 */
  'task.drag': 'Drag to reorder',
  'task.markDone': 'Mark as done',
  'task.markUndone': 'Mark as not done',
  'task.star': 'Mark as important',
  'task.unstar': 'Mark as not important',
  'task.addToMyDay': 'Add to My Day',
  'task.removeFromMyDay': 'Remove from My Day',
  'task.titleLabel': 'Task title',
  'task.parentTooltip': 'Parent task: {name}',
  'task.subtaskProgress': 'Subtasks {done}/{total} done',
  'task.more': 'More actions',
  'task.rename': 'Rename',
  'task.moveTo': 'Move task to…',
  'task.delete': 'Delete task',
  'task.deleteConfirm': '“{title}” will be deleted. This cannot be undone.',
  'task.dueToday': 'Due today',
  'task.dueTomorrow': 'Due tomorrow',
  'task.createList': 'Create list from task',
  'task.copyTo': 'Copy task to…',
  'task.copyMarkdown': 'Copy as Markdown',

  'detail.dialogLabel': 'Task details',
  'detail.parent': 'Parent task',
  'detail.parentDeleted': 'Deleted',
  'detail.notes': 'Notes',
  'detail.notesPlaceholder': 'Add notes',
  'detail.write': 'Write',
  'detail.preview': 'Preview',
  'detail.previewEmpty': 'Nothing to preview',
  'detail.markSubtaskDone': 'Mark subtask as done',
  'detail.markSubtaskUndone': 'Mark subtask as not done',
  'detail.deleteSubtask': 'Delete subtask',
  'detail.deleteSubtaskConfirmNamed': '“{title}” will be deleted. This cannot be undone.',
  'detail.deleteSubtaskConfirm': 'This subtask will be deleted. This cannot be undone.',
  'detail.deleteTaskConfirm': 'This task and its subtasks will be deleted. This cannot be undone.',
  'detail.addSubtask': 'Add a subtask',
  'detail.addSubtaskPlaceholder': 'Add a subtask, press Enter',
  'detail.dueDate': 'Due date',
  'detail.clearDueDate': 'Clear due date',
  'detail.list': 'List',
  'detail.cascadeConfirm': 'There are still {count} unfinished subtasks. Mark them done too?',
  'detail.createdAt': 'Created {date}',
  'detail.completedAt': 'Completed {date}',

  /* 同步状态 */
  'sync.unpaired': 'Local only',
  'sync.offline': 'Offline',
  'sync.syncing': 'Syncing',
  'sync.synced': 'Synced',
  'sync.error': 'Sync failed',
  'sync.tooltip': '{label}: {error}',

  /* 设置 */
  'settings.appearanceHint':
    'System follows the device; a manual choice only affects this device.',
  'settings.themeGroup': 'Theme mode',
  'settings.styleGroup': 'Visual style',
  'settings.styleHint':
    'Classic is the default look; Fluent follows the look of Microsoft To Do. The choice only affects this device.',
  'style.classic': 'Classic',
  'style.fluent': 'Fluent',
  'theme.system': 'System',
  'theme.light': 'Light',
  'theme.dark': 'Dark',

  /* Wallpaper (appearance tab): local only, never synced; built-ins are drawn by code */
  'settings.wallpaper': 'Wallpaper',
  'settings.wallpaperHint':
    'Built-in wallpapers are drawn live by code, so they add no download size. The wallpaper and your choice stay on this device.',
  'wallpaper.none': 'None',
  'wallpaper.custom': 'Custom wallpaper',
  'wallpaper.customRemove': 'Remove custom wallpaper',
  'wallpaper.visibility': 'Wallpaper visibility',
  'wallpaper.visibilityHint': '0% hides the wallpaper, 100% shows it fully.',
  'wallpaper.blur': 'Wallpaper blur',
  'wallpaper.blurHint': 'Blurs the wallpaper only; 0 disables it.',
  'wallpaper.reset': 'Reset to defaults',
  'wallpaper.art.dune': 'Dune Dawn',
  'wallpaper.art.ridge': 'Indigo Ridges',
  'wallpaper.art.cloud': 'Cloud Sea',
  'wallpaper.art.aurora': 'Aurora Night',
  'wallpaper.art.quartz': 'Rose Quartz',
  'wallpaper.art.orbit': 'Star Trails',

  'settings.language': 'Language',
  'settings.languageHint':
    'System follows the browser language; a manual choice only affects this device.',

  'settings.myday': 'My Day',
  'myday.autoTodaySetting': 'Show tasks due today',
  'myday.autoTodayHint':
    'When on, tasks due today appear in My Day automatically. To hide one, change its due date. This only affects this device.',
  'myday.autoTodayOn': 'On',
  'myday.autoTodayOff': 'Off',

  /* 设置页签 */
  'settings.tab.general': 'General',
  'settings.tab.smart': 'Smart Lists',
  'settings.tab.appearance': 'Appearance',
  'settings.tab.sync': 'Sync & Data',

  /* 常规偏好 */
  'prefs.confirmDelete': 'Confirm before deleting',
  'prefs.confirmDeleteHint':
    'Show a confirmation before deleting tasks, subtasks, lists, or groups. This only affects this device.',
  'prefs.newTaskAtTop': 'Add new tasks to top',
  'prefs.newTaskAtTopHint':
    'New tasks go to the top of the list; turn off to append them to the bottom. This only affects this device.',
  'prefs.starredToTop': 'Move starred tasks to top',
  'prefs.starredToTopHint':
    'Starred tasks float to the top in list views; drag to reorder still works within each group. This only affects this device.',
  'prefs.completionSound': 'Play completion sound',
  'prefs.completionSoundHint':
    'Play a short chime when a task is completed. This only affects this device.',
  'prefs.contextMenu': 'Show right-click menu',
  'prefs.contextMenuHint':
    'When off, right-clicking a task, list, or group opens the browser menu instead; the "⋯" button is not affected. This only affects this device.',
  'prefs.on': 'On',
  'prefs.off': 'Off',

  /* 智能列表 */
  'settings.smartLists': 'Smart lists',
  'settings.smartHint':
    'Choose which smart lists appear in the sidebar. My Day and the built-in Tasks list are always shown.',
  'prefs.showSmart': 'Show "{name}"',
  'prefs.hideEmpty': 'Hide empty smart lists automatically',
  'prefs.hideEmptyHint':
    'Smart lists with no tasks temporarily disappear from the sidebar and come back when they have tasks. This only affects this device.',
  'settings.languageGroup': 'Interface language',
  'settings.langSystem': 'System',

  'settings.localData': 'Local data',
  'settings.persistenceGranted':
    'Persistent storage is granted, so the browser will try to keep local data. Still export a backup regularly.',
  'settings.persistenceDenied':
    'The browser denied persistent storage; local data may be lost when site data is cleared or space runs out. Export backups regularly.',
  'settings.persistenceUnsupported':
    'This browser does not support persistent storage. Clearing site data will delete local data, so export backups regularly.',
  'settings.export': 'Export backup',
  'settings.backupHint':
    'The backup is a JSON file with lists and tasks (including deleted tombstones), without the pairing token.',
  'settings.exported': 'Exported {file}',

  'settings.deviceName': 'Device name',
  'settings.deviceNameHint':
    'Registered with the relay when pairing; changing it later only affects this device and does not update the server record.',

  'settings.relay': 'Relay',
  'settings.relayConnected': 'Connected. Multi-device sync runs in the background.',
  'settings.relayDisconnected':
    'Not connected. Data stays on this device; connect to sync across devices.',
  'settings.lastSync': 'Last sync',
  'settings.pending': 'Pending changes',
  'settings.pendingCount': '{count}',
  'settings.quarantined': 'Invalid data',
  'settings.quarantinedHint':
    'Invalid records: {count}. They were skipped but stay on this device, and sync again once fixed.',
  'settings.clearQuarantine': 'Dismiss',
  'settings.cursor': 'Sync cursor',
  'settings.addDevice': 'Add a device',
  'settings.addDeviceHint':
    'Create a one-time pairing code: scan it with your phone or send the link to your other computer.',
  'settings.pairingFootnote':
    'The relay issues a one-time pairing code valid for 10 minutes. The app works fine without a relay, with data kept on this device only.',
  'settings.syncNow': 'Sync now',
  'settings.syncing': 'Syncing…',
  'settings.reseed': 'Re-upload local data',
  'settings.reseedDone': 'Queued {count}',
  'settings.unpair': 'Unpair',
  'settings.unpairConfirm':
    'Local data stays and the app keeps working; pair again to resume multi-device sync.',
  'settings.reseedFootnote':
    'Re-upload queues every non-deleted local row for push, useful after switching to an empty relay. Unpair only clears the token on this device; task data stays both locally and on the relay.',

  /* 配对表单 */
  'pairing.code': 'Pairing code',
  'pairing.codePlaceholder': 'e.g. A1B2C3D4E5',
  'pairing.deviceName': 'Device name',
  'pairing.codeRequired': 'Enter the full pairing code',
  'pairing.nameRequired': 'Enter a device name',
  'pairing.codeInvalid': 'The pairing code is invalid or expired',
  'pairing.httpError': 'Connection failed (HTTP {status})',
  'pairing.failed': 'Connection failed, try again',
  'pairing.connecting': 'Connecting…',
  'pairing.connect': 'Connect relay',
  'pairing.mint': 'Generate pairing QR code',
  'pairing.minting': 'Generating…',
  'pairing.qrAlt': 'Pairing QR code',
  'pairing.link': 'Pairing link',
  'pairing.copyLink': 'Copy link',
  'pairing.linkCopied': 'Copied',
  'pairing.copyFailed': 'Copy failed; select the link and copy it manually',
  'pairing.regenerate': 'Regenerate',
  'pairing.qrExpires': 'Valid until {time}, one-time use. Only send the link to your own devices.',
  'pairing.mintFailed': 'Could not create a pairing code, try again',
  'pairing.mintUnauthorized': 'Your session has expired; pair this device again first',

  /* 实例品牌 */
  'branding.title': 'Instance branding',
  'branding.hint':
    'The name and icon are stored on the relay and apply to every connected device; offline devices update on their next connection.',
  'branding.appName': 'App name',
  'branding.nameEmpty': 'The app name cannot be empty',
  'branding.icon': 'App icon',
  'branding.iconHint':
    'Pick a built-in icon or upload your own square image; it is converted to a 512×512 PNG and stored on the relay. The classic check lets you change its background and mark colors.',
  'branding.pendingHint': 'The new icon takes effect after saving',
  'branding.iconPreview': 'App icon preview',
  'branding.preview': 'Preview',
  'branding.current': 'Current',
  'branding.builtinGroup': 'Built-in icons',
  'branding.plate': 'Background',
  'branding.plateAria': 'Classic check background color',
  'branding.mark': 'Mark',
  'branding.markAria': 'Classic check mark color',
  'branding.swap': 'Swap',
  'branding.paletteGroup': 'Classic check palettes',
  'branding.contrast': 'Background and mark contrast is {ratio}:1',
  'branding.contrastLow': ', which may be hard to read at small sizes.',
  'branding.contrastOk': '.',
  'branding.chooseIcon': 'Choose an app icon',
  'branding.cancel': 'Clear selection',
  'branding.restoreDefault': 'Restore default icon',
  'branding.saving': 'Saving…',
  'branding.generating': 'Generating…',
  'branding.save': 'Save',
  'branding.homeScreenHint':
    'Apps already added to the home screen must be removed and added again to pick up a new name or icon.',
  'branding.errorGenerate': 'Could not generate the icon',
  'branding.errorReadImage': 'Could not read the image',
  'branding.errorReadBuiltin': 'Could not read the built-in icon',
  'branding.errorUnauthorized': 'Session expired, pair this device again',
  'branding.errorNetwork': 'Could not reach the server',
  'branding.errorInvalid': 'The name or image does not meet the requirements',
  'branding.errorSave': 'Save failed',

  'branding.label.signet': 'Wax signet',
  'branding.label.seal': 'Wax seal',
  'branding.label.notebook': 'Notebook',
  'branding.label.ribbon': 'Paper and ribbon',
  'branding.label.enamel': 'Enamel check',
  'branding.label.classic': 'Classic check',
  'branding.hint.default': 'Default',
  'branding.hint.classic': 'Recolorable',
  'branding.preset.goldInk': 'Gold plate, ink mark',
  'branding.preset.navyGold': 'Navy plate, gold mark',
  'branding.preset.blueGold': 'Brand blue plate, gold mark',
  'branding.preset.blueWhite': 'Brand blue plate, white mark',

  /* 颜色名称 */
  'colors.default': 'Default',
  'colors.red': 'Red',
  'colors.orange': 'Orange',
  'colors.yellow': 'Yellow',
  'colors.green': 'Green',
  'colors.blue': 'Blue',
  'colors.indigo': 'Indigo',
  'colors.purple': 'Purple',
  'colors.gray': 'Gray',

  /* 日期 */
  'dates.today': 'Today',
  'dates.tomorrow': 'Tomorrow',
  'dates.yesterday': 'Yesterday',
  'dates.neverSynced': 'Not synced yet',

  /* 错误文案 */
  'errors.timeout': 'Request timed out. Check your connection and try again.',
  'errors.network': 'Could not reach the server. Check your connection.',
  'errors.dbLocked':
    'Opening the local database timed out, possibly because another Tada tab is using it. Close other tabs and try again.',
  'errors.imageTooLarge': 'The image must be under 5 MB',
  'errors.wallpaperTooLarge': 'The wallpaper image must be under 20 MB',
  'errors.readImage': 'Could not read the image',
  'errors.unsupportedImage': 'This browser cannot process images',
  'errors.readBuiltin': 'Could not read the built-in icon',
  'errors.builtinTooLarge': 'The built-in icon exceeds 512 KiB',
  'errors.generateIcon': 'Could not generate the icon',
  'errors.iconTooLarge': 'The generated icon exceeds 512 KiB. Try a simpler image.',
};

/** 两种语言的完整词表；导出给测试做占位符一致性检查。 */
export const MESSAGES: Readonly<Record<Lang, Readonly<Record<MessageKey, string>>>> = {
  zh,
  en,
};

/* ------------------------------------------------------------------ *
 * 持久化：模式只存本机
 * ------------------------------------------------------------------ */

type ReadableStorage = Pick<Storage, 'getItem'>;
type WritableStorage = Pick<Storage, 'setItem'>;

function defaultStorage(): (ReadableStorage & WritableStorage) | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    // 部分浏览器的隐私模式会直接在访问 localStorage 时抛错
    return null;
  }
}

function isLangMode(value: unknown): value is LangMode {
  return value === 'system' || value === 'zh' || value === 'en';
}

/** 读取本机保存的模式；没有、读不到或值不合法时回退到跟随系统。 */
export function readStoredLangMode(
  storage: ReadableStorage | null = defaultStorage(),
): LangMode {
  try {
    const value = storage?.getItem(STORAGE_KEY);
    return isLangMode(value) ? value : 'system';
  } catch {
    return 'system';
  }
}

/** 记住选择；写失败（隐私模式、配额满）不影响本次生效。 */
export function writeStoredLangMode(
  mode: LangMode,
  storage: WritableStorage | null = defaultStorage(),
): void {
  try {
    storage?.setItem(STORAGE_KEY, mode);
  } catch {
    // 忽略：选择记不住只是下次回到默认，不应该打断当前操作
  }
}

/* ------------------------------------------------------------------ *
 * 语言解析
 * ------------------------------------------------------------------ */

/**
 * 浏览器首选语言。只有明确以 zh 开头才用中文，其余（包括读不到）按英文处理；
 * 没有 window 时固定中文，保证测试和 SSR 的默认文案稳定。
 */
export function detectSystemLang(): Lang {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'zh';
  const tag = navigator.languages?.[0] ?? navigator.language;
  if (!tag) return 'zh';
  return /^zh\b/i.test(tag) ? 'zh' : 'en';
}

export function resolveLang(mode: LangMode): Lang {
  return mode === 'system' ? detectSystemLang() : mode;
}

/** 把语言同步到 <html lang>，屏幕阅读器和搜索引擎都靠它。 */
export interface LangRoot {
  lang: string;
}

export function applyLangToDocument(
  lang: Lang = getLang(),
  root: LangRoot | null = typeof document === 'undefined' ? null : document.documentElement,
): void {
  if (!root) return;
  root.lang = lang === 'zh' ? 'zh-CN' : 'en';
}

/* ------------------------------------------------------------------ *
 * 当前状态与订阅
 * ------------------------------------------------------------------ */

let currentMode: LangMode = readStoredLangMode();
let currentLang: Lang = resolveLang(currentMode);
const listeners = new Set<() => void>();

export function getLang(): Lang {
  return currentLang;
}

export function getLangMode(): LangMode {
  return currentMode;
}

export function subscribeLang(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 保存到本机并立即生效；实际语言没变时不触发重渲染。 */
export function setLangMode(mode: LangMode): void {
  writeStoredLangMode(mode);
  currentMode = mode;
  const next = resolveLang(mode);
  const changed = next !== currentLang;
  currentLang = next;
  applyLangToDocument(next);
  if (changed) {
    for (const listener of listeners) listener();
  }
}

/* ------------------------------------------------------------------ *
 * 翻译
 * ------------------------------------------------------------------ */

function interpolate(template: string, vars?: MessageVars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => {
    if (!Object.prototype.hasOwnProperty.call(vars, name)) return whole;
    return String(vars[name]);
  });
}

export function translate(lang: Lang, key: MessageKey, vars?: MessageVars): string {
  return interpolate(MESSAGES[lang][key], vars);
}

/** 非组件代码（错误构造、confirm）使用的便捷入口：始终按当前语言翻译。 */
export function t(key: MessageKey, vars?: MessageVars): string {
  return translate(currentLang, key, vars);
}
