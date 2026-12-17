export type Lang = 'zh' | 'en';

const DICT = {
  'app.name': { zh: '拾程 Extract', en: 'Extract Events' },
  'nav.list': { zh: '活动', en: 'Events' },
  'nav.settings': { zh: '设置', en: 'Settings' },

  'events.capture': { zh: '从当前页抓取活动', en: 'Capture event from this page' },
  'events.capturing': { zh: '抓取中…', en: 'Capturing…' },
  'events.recapture': { zh: '重新抓取', en: 'Capture again' },
  'events.badge.structured': { zh: '结构化数据解析', en: 'Structured data' },
  'events.badge.local': { zh: '无需账号', en: 'No account' },
  'events.idle': { zh: '把看到的活动，存成一份日历', en: 'Turn event pages into one calendar' },
  'events.idleHint': { zh: '打开活动网页，点上面的按钮。只读取页面里的结构化数据，导出标准 .ics 日历文件。', en: 'Open an event page and hit the button above. Reads only structured data and exports a standard .ics calendar.' },
  'events.foundHead': { zh: '识别到的活动', en: 'Event found' },
  'events.addToList': { zh: '加入活动清单', en: 'Add to event list' },
  'events.added': { zh: '已加入清单', en: 'Added to list' },
  'events.field.name': { zh: '活动', en: 'Event' },
  'events.field.start': { zh: '开始', en: 'Starts' },
  'events.field.end': { zh: '结束', en: 'Ends' },
  'events.field.location': { zh: '地点', en: 'Location' },
  'events.field.organizer': { zh: '主办', en: 'Organizer' },
  'events.field.unknown': { zh: '未提供', en: 'Not provided' },
  'events.allDay': { zh: '全天', en: 'All day' },
  'events.noEvent': { zh: '这个页面没有可识别的活动', en: 'No event found on this page' },
  'events.noEventHint': { zh: 'Eventbrite、Meetup、会议官网通常带有 Event 结构化数据。其他站点可用「手动添加」补齐。', en: 'Eventbrite, Meetup and conference sites usually include Event structured data. For other sites, use "Add manually".' },
  'events.source.jsonld': { zh: '结构化数据', en: 'Structured data' },
  'events.source.og': { zh: '页面元信息', en: 'Page metadata' },
  'events.source.dom': { zh: '启发式识别', en: 'Heuristic' },
  'events.source.manual': { zh: '手动添加', en: 'Manual' },
  'events.desc': { zh: '活动简介', en: 'Description' },
  'events.showDesc': { zh: '查看简介', en: 'Show description' },
  'events.hideDesc': { zh: '收起简介', en: 'Hide description' },
  'events.open': { zh: '打开原页', en: 'Open original' },

  'list.title': { zh: '活动清单', en: 'Event list' },
  'list.fromEvents': { zh: '{n} 个活动', en: '{n} events' },
  'list.empty': { zh: '清单还是空的', en: 'Your event list is empty' },
  'list.emptyHint': { zh: '抓取一个活动，或手动添加。可从多个页面累积，重复链接会自动去重。', en: 'Capture an event or add one manually. Accumulate across sites — duplicate URLs are merged.' },
  'list.selectAll': { zh: '全选', en: 'Select all' },
  'list.deselectAll': { zh: '全不选', en: 'Deselect all' },
  'list.export': { zh: '导出选中日历 ({n})', en: 'Export calendar ({n})' },
  'list.copyIcs': { zh: '复制 ICS', en: 'Copy ICS' },
  'list.downloadIcs': { zh: '下载 .ics', en: 'Download .ics' },
  'list.allEvents': { zh: '导出全部活动', en: 'Export all events' },
  'list.clear': { zh: '清空', en: 'Clear' },
  'list.clearConfirm': { zh: '确定清空整个活动清单？此操作不可撤销。', en: 'Clear the whole event list? This cannot be undone.' },
  'list.copied': { zh: 'ICS 已复制', en: 'ICS copied' },
  'list.downloaded': { zh: '日历已下载', en: 'Calendar downloaded' },
  'list.manual': { zh: '手动添加活动', en: 'Add event manually' },
  'list.manualPlaceholder': { zh: '活动名 — 2026-12-15 09:00 — 地点', en: 'Event name — 2026-12-15 09:00 — Location' },
  'list.manualAdd': { zh: '添加', en: 'Add' },
  'list.manualOff': { zh: '手动输入已在设置里关闭', en: 'Manual entry is off in Settings' },
  'list.remove': { zh: '移除', en: 'Remove' },
  'list.edit': { zh: '编辑', en: 'Edit' },
  'list.save': { zh: '保存', en: 'Save' },
  'list.cancel': { zh: '取消', en: 'Cancel' },
  'list.exportEmpty': { zh: '至少选中一个活动才能导出', en: 'Select at least one event to export' },
  'list.dupHint': { zh: '重复活动已自动去重', en: 'Duplicate events merged automatically' },

  'settings.appearance': { zh: '外观', en: 'Appearance' },
  'settings.theme': { zh: '主题', en: 'Theme' },
  'settings.theme.auto': { zh: '跟随系统', en: 'Follow system' },
  'settings.theme.light': { zh: '浅色', en: 'Light' },
  'settings.theme.sepia': { zh: '米黄', en: 'Sepia' },
  'settings.theme.dark': { zh: '深色', en: 'Dark' },
  'settings.language': { zh: '语言', en: 'Language' },
  'settings.behavior': { zh: '行为', en: 'Behavior' },
  'settings.manual': { zh: '允许手动添加活动', en: 'Allow manual event entry' },
  'settings.manual.hint': { zh: '在没有结构化数据的网页上，可手动把活动加进清单。', en: 'Add events by hand on pages without structured data.' },
  'settings.ads': { zh: '广告与赞助', en: 'Ads & sponsorship' },
  'settings.ads.show': { zh: '显示赞助内容', en: 'Show sponsored content' },
  'settings.ads.hint': { zh: '关掉之后功能完全不变。赞助位只出现在扩展界面内。', en: 'Turning this off changes nothing else. Sponsored slots appear only inside the extension.' },
  'settings.about': { zh: '关于', en: 'About' },
  'settings.about.body': { zh: '拾程在你自己的浏览器里完成全部解析与导出。没有服务器，没有账号，没有统计；活动只存在本机。', en: 'Extract Events does every parse and export inside your own browser. No server, no account, no tracking; your events stay on this device.' },
  'settings.shortcut': { zh: '快捷键', en: 'Shortcut' },

  'ad.pro.title': { zh: 'Extract Pro 计划中', en: 'Extract Pro is planned' },
  'ad.pro.body': { zh: '整站批量抓取、日历订阅同步、智能去重。尚未开放购买。', en: 'Site-wide batches, calendar sync, smart dedup. Not for sale yet.' },
  'ad.pro.cta': { zh: '查看方案', en: 'See the plan' },
  'empty.title': { zh: '这里还空着', en: 'Nothing here yet' },
} as const;

export type TKey = keyof typeof DICT;

export function detectLang(pref: string): Lang {
  if (pref === 'zh' || pref === 'en') return pref;
  return navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en';
}

export function translator(lang: Lang) {
  return (key: TKey): string => DICT[key]?.[lang] ?? key;
}
