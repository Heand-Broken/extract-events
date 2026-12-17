/**
 * Event 解析器。把网页里千奇百怪的 schema.org/Event 变体
 * 归一化成一个稳定的 CalEvent 结构。零依赖、纯函数。
 */

export interface EventTime {
  raw: string;
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  hasTime: boolean;
  /** 明确的时区偏移（分钟，东为正）；null 表示浮动时间（按页面当地时间解释）。 */
  offsetMinutes: number | null;
}

export interface CalEvent {
  name: string;
  start: EventTime | null;
  end: EventTime | null;
  location: string;
  organizer: string;
  description: string;
  url: string;
  source: 'jsonld' | 'og' | 'dom' | 'manual';
}

type Obj = Record<string, unknown>;

/** 递归找出所有 @type 含 Event 的对象，覆盖 @graph / @type 数组 / 顶层数组。 */
function findEvents(node: unknown, out: Obj[] = []): Obj[] {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const x of node) findEvents(x, out);
    return out;
  }
  const o = node as Obj;
  const t = o['@type'];
  const types = Array.isArray(t) ? t.map(String) : typeof t === 'string' ? [t] : [];
  if (types.some((x) => /event/i.test(x))) out.push(o);
  for (const key of ['@graph', 'mainEntity', 'item', 'hasPart', 'subEvent']) {
    if (o[key]) findEvents(o[key], out);
  }
  return out;
}

function asText(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'string') return v.replace(/\s+/g, ' ').trim();
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) return v.map(asText).filter(Boolean).join(', ');
  if (typeof v === 'object') {
    const o = v as Obj;
    if (o['@value'] != null) return asText(o['@value']);
    if (o.value != null) return asText(o.value);
    if (o.name != null) return asText(o.name);
    if (o.text != null) return asText(o.text);
  }
  return '';
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

/** 解析时间字符串。支持 ISO8601（含时区）、常见英文/中文格式、纯日期（全天）。 */
export function parseTime(input: unknown): EventTime | null {
  const raw = asText(input);
  if (!raw) return null;
  const s = raw.trim();

  // ISO8601：2026-12-15T09:30:00+08:00 / ...Z / ...T09:30 / 2026-12-15
  const iso = s.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?(Z|[+-]\d{2}:?\d{2})?/,
  );
  if (iso) {
    let offsetMinutes: number | null = null;
    if (iso[7]) {
      if (iso[7] === 'Z') offsetMinutes = 0;
      else {
        const m = iso[7].match(/([+-])(\d{2}):?(\d{2})/);
        if (m) offsetMinutes = (m[1] === '+' ? 1 : -1) * (Number(m[2]) * 60 + Number(m[3]));
      }
    }
    return {
      raw: s,
      year: Number(iso[1]), month: Number(iso[2]), day: Number(iso[3]),
      hour: Number(iso[4] || 0), minute: Number(iso[5] || 0), second: Number(iso[6] || 0),
      hasTime: Boolean(iso[4]),
      offsetMinutes,
    };
  }

  // 中文：2026年12月15日 09:30
  const zh = s.match(/(\d{4})年(\d{1,2})月(\d{1,2})日(?:[^\d]*(\d{1,2}):(\d{2}))?/);
  if (zh) {
    return {
      raw: s, year: Number(zh[1]), month: Number(zh[2]), day: Number(zh[3]),
      hour: Number(zh[4] || 0), minute: Number(zh[5] || 0), second: 0,
      hasTime: Boolean(zh[4]), offsetMinutes: null,
    };
  }

  // 斜杠：2026/12/15 09:30
  const slash = s.match(/(\d{4})\/(\d{1,2})\/(\d{1,2})(?:[^\d]*(\d{1,2}):(\d{2}))?/);
  if (slash) {
    return {
      raw: s, year: Number(slash[1]), month: Number(slash[2]), day: Number(slash[3]),
      hour: Number(slash[4] || 0), minute: Number(slash[5] || 0), second: 0,
      hasTime: Boolean(slash[4]), offsetMinutes: null,
    };
  }

  // 英文：December 15, 2026 9:00 AM / 15 December 2026 09:00
  const en = s.match(
    /([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})(?:[^\d]*(\d{1,2}):(\d{2})\s*(AM|PM)?)?/i,
  );
  if (en && MONTHS[en[1].slice(0, 3).toLowerCase()]) {
    let hour = Number(en[4] || 0);
    const ampm = en[6]?.toUpperCase();
    if (ampm === 'PM' && hour < 12) hour += 12;
    if (ampm === 'AM' && hour === 12) hour = 0;
    return {
      raw: s, year: Number(en[3]), month: MONTHS[en[1].slice(0, 3).toLowerCase()], day: Number(en[2]),
      hour, minute: Number(en[5] || 0), second: 0, hasTime: Boolean(en[4]), offsetMinutes: null,
    };
  }

  return null;
}

function locationOf(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'string') return v.trim();
  if (Array.isArray(v)) return v.map(locationOf).filter(Boolean).join(' · ');
  if (typeof v === 'object') {
    const o = v as Obj;
    if (o.name != null && asText(o.name)) return asText(o.name);
    const addr = o.address;
    if (addr) {
      if (typeof addr === 'string') return addr.trim();
      if (typeof addr === 'object') {
        const a = addr as Obj;
        const parts = [asText(a.streetAddress), asText(a.addressLocality), asText(a.addressRegion), asText(a.addressCountry)].filter(Boolean);
        if (parts.length) return parts.join(', ');
      }
    }
    return asText(o['@id']) || '';
  }
  return '';
}

function organizerOf(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'string') return v.trim();
  if (Array.isArray(v)) return v.map(organizerOf).filter(Boolean).join(', ');
  if (typeof v === 'object') return asText((v as Obj).name) || asText((v as Obj)['@id']);
  return '';
}

function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function normalize(raw: Obj, source: CalEvent['source'], fallbackUrl: string): CalEvent {
  return {
    name: asText(raw.name) || asText(raw.headline) || 'Untitled event',
    start: parseTime(raw.startDate),
    end: parseTime(raw.endDate),
    location: locationOf(raw.location),
    organizer: organizerOf(raw.organizer),
    description: stripHtml(asText(raw.description) || '').slice(0, 20000),
    url: asText(raw.url) || fallbackUrl,
    source,
  };
}

function fromJsonLdText(text: string, fallbackUrl: string): CalEvent | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  const events = findEvents(data);
  if (!events.length) return null;
  const e = normalize(events[0], 'jsonld', fallbackUrl);
  return e.name !== 'Untitled event' && e.start ? e : null;
}

/** 微数据回退：用 DOMParser 从片段里读 itemprop。 */
function fromMicrodata(html: string, fallbackUrl: string): CalEvent | null {
  if (!html) return null;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const root = doc.querySelector('[itemtype*="schema.org/Event"]');
  if (!root) return null;
  const prop = (name: string) =>
    Array.from(root.querySelectorAll(`[itemprop~="${name}"]`))
      .map((el) => (el.getAttribute('content') || el.textContent || '').trim())
      .filter(Boolean);
  const start = parseTime(prop('startDate')[0] || '');
  if (!start) return null;
  return {
    name: prop('name')[0] || 'Untitled event',
    start,
    end: parseTime(prop('endDate')[0] || ''),
    location: prop('location')[0] || '',
    organizer: prop('organizer')[0] || '',
    description: stripHtml(prop('description')[0] || '').slice(0, 20000),
    url: prop('url')[0] || fallbackUrl,
    source: 'jsonld',
  };
}

/** OpenGraph / 页面元信息回退。 */
function fromOg(og: Record<string, string>, pageTitle: string, pageUrl: string): CalEvent | null {
  const title = og['og:title'] || pageTitle || '';
  if (!title) return null;
  const start = parseTime(og['article:published_time'] || '');
  return {
    name: title,
    start,
    end: null,
    location: og['og:site_name'] || '',
    organizer: '',
    description: stripHtml(og['og:description'] || '').slice(0, 20000),
    url: og['og:url'] || pageUrl,
    source: 'og',
  };
}

/** DOM 启发式回退：从候选容器里找标题与时间。 */
function fromDom(candidates: string[], pageTitle: string, pageUrl: string): CalEvent | null {
  for (const html of candidates) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const titleEl = doc.querySelector('h1, h2, [class*="title" i], [itemprop="name"]');
    const title = (titleEl?.textContent || '').trim();
    if (!title || title.length > 200) continue;
    const text = (doc.body?.textContent || '').replace(/\s+/g, ' ').trim();
    // 找第一处像时间的片段
    let start: EventTime | null = null;
    const brute = [
      /\d{4}[-/年]\d{1,2}[-/月]\d{1,2}日?(?:\s+\d{1,2}:\d{2})?/,
      /[A-Za-z]+\s+\d{1,2},?\s+\d{4}(?:\s+\d{1,2}:\d{2}\s*(?:AM|PM)?)?/i,
    ];
    for (const re of brute) {
      const m = text.match(re);
      if (m) { start = parseTime(m[0]); if (start) break; }
    }
    if (!start) continue;
    return {
      name: title,
      start,
      end: null,
      location: '',
      organizer: '',
      description: stripHtml(doc.body?.innerHTML || '').slice(0, 20000),
      url: pageUrl,
      source: 'dom',
    };
  }
  if (pageTitle) return fromOg({ 'og:title': pageTitle }, pageTitle, pageUrl);
  return null;
}

/** 主入口：JSON-LD → 微数据 → OpenGraph → DOM 启发式。 */
export function parseEvent(
  jsonLd: string[],
  microdataHtml: string,
  og: Record<string, string>,
  domCandidates: string[],
  pageTitle: string,
  pageUrl: string,
): CalEvent | null {
  for (const text of jsonLd) {
    const e = fromJsonLdText(text, pageUrl);
    if (e) return e;
  }
  const md = fromMicrodata(microdataHtml, pageUrl);
  if (md) return md;
  const ogEvent = fromOg(og, pageTitle, pageUrl);
  if (ogEvent) return ogEvent;
  return fromDom(domCandidates, pageTitle, pageUrl);
}
