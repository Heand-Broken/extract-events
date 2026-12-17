/** 活动清单的本地持久化。所有数据留在本机 chrome.storage.local。 */
import type { CalEvent } from './event-parser';

export interface EventEntry extends CalEvent {
  id: string;
  selected: boolean;
  note: string;
  addedAt: number;
}

export interface ListState {
  events: EventEntry[];
  updatedAt: number;
}

const KEY = 'events-list';
const EMPTY: ListState = { events: [], updatedAt: 0 };

export async function getList(): Promise<ListState> {
  const got = await chrome.storage.local.get(KEY);
  const raw = got[KEY] as ListState | undefined;
  if (!raw || !Array.isArray(raw.events)) return { ...EMPTY, events: [] };
  return raw;
}

export async function saveList(state: ListState): Promise<void> {
  await chrome.storage.local.set({ [KEY]: { ...state, updatedAt: Date.now() } });
}

function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** URL 归一化去重：去 hash / 常见追踪参数 / 尾斜杠。 */
function normalizeUrl(url: string): string {
  if (!url) return '';
  try {
    const u = new URL(url);
    u.hash = '';
    for (const k of Array.from(u.searchParams.keys())) {
      if (/^(utm_|fbclid|gclid|ref$|source$|tracking$)/i.test(k)) u.searchParams.delete(k);
    }
    u.searchParams.sort();
    return `${u.origin}${u.pathname.replace(/\/$/, '')}${u.search}`;
  } catch {
    return url.replace(/#.*$/, '').replace(/\/$/, '');
  }
}

/** 并入一个活动；按归一化 URL 去重（无 URL 时按 名称+开始时间）。 */
export async function addEvent(event: CalEvent): Promise<{ state: ListState; added: boolean }> {
  const cur = await getList();
  const key = normalizeUrl(event.url) || `${event.name}|${event.start?.raw || ''}`.toLowerCase();
  const dup = cur.events.find((x) => (normalizeUrl(x.url) || `${x.name}|${x.start?.raw || ''}`.toLowerCase()) === key);
  if (dup) return { state: cur, added: false };
  const entry: EventEntry = {
    ...event,
    id: makeId(),
    selected: cur.events.length < 2,
    note: '',
    addedAt: Date.now(),
  };
  const next: ListState = { events: [...cur.events, entry], updatedAt: Date.now() };
  await saveList(next);
  return { state: next, added: true };
}

export async function setSelected(id: string, selected: boolean): Promise<ListState> {
  const cur = await getList();
  const next = { ...cur, events: cur.events.map((x) => (x.id === id ? { ...x, selected } : x)) };
  await saveList(next);
  return next;
}

export async function setAllSelected(selected: boolean): Promise<ListState> {
  const cur = await getList();
  const next = { ...cur, events: cur.events.map((x) => ({ ...x, selected })) };
  await saveList(next);
  return next;
}

export async function updateEvent(id: string, patch: Partial<CalEvent> & { note?: string }): Promise<ListState> {
  const cur = await getList();
  const next = { ...cur, events: cur.events.map((x) => (x.id === id ? { ...x, ...patch } : x)) };
  await saveList(next);
  return next;
}

export async function removeEvent(id: string): Promise<ListState> {
  const cur = await getList();
  const next = { ...cur, events: cur.events.filter((x) => x.id !== id) };
  await saveList(next);
  return next;
}

export async function clearList(): Promise<void> {
  await saveList({ events: [], updatedAt: 0 });
}
