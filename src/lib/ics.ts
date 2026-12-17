/** ICS（RFC 5545）日历生成。零依赖、纯函数。 */
import type { CalEvent, EventTime } from './event-parser';

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** 把 EventTime 转成 ICS 的 DATE-TIME 或 DATE 值。 */
function icsTime(t: EventTime): { value: string; allDay: boolean; utc: boolean } {
  if (!t.hasTime) {
    return { value: `${t.year}${pad(t.month)}${pad(t.day)}`, allDay: true, utc: false };
  }
  const local = `${t.year}${pad(t.month)}${pad(t.day)}T${pad(t.hour)}${pad(t.minute)}${pad(t.second)}`;
  if (t.offsetMinutes == null) {
    // 浮动时间：不带 Z，按导入方本地时区解释
    return { value: local, allDay: false, utc: false };
  }
  // 有明确偏移：换算成 UTC 并加 Z
  const asUtc = Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second) - t.offsetMinutes * 60000;
  const d = new Date(asUtc);
  return {
    value: `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`,
    allDay: false,
    utc: true,
  };
}

/** RFC 5545 文本转义：反斜杠、分号、逗号、换行。 */
function esc(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/** 生成 UID：优先用活动 URL，否则用名称+开始时间做稳定哈希。 */
function uid(ev: CalEvent, index: number): string {
  const basis = ev.url || `${ev.name}|${ev.start?.raw || ''}|${index}`;
  let h = 2166136261;
  for (let i = 0; i < basis.length; i++) {
    h ^= basis.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const hash = (h >>> 0).toString(36);
  const host = (() => {
    try { return new URL(ev.url).hostname; } catch { return 'local'; }
  })();
  return `${hash}@${host}`;
}

/** 按 UTF-8 字节数折行（RFC 5545 每行 ≤75 octets，续行以单个空格开头）。 */
function fold(line: string): string {
  const encoder = new TextEncoder();
  const bytes = encoder.encode(line);
  if (bytes.length <= 75) return line;
  const chunks: string[] = [];
  let current = '';
  let currentBytes = 0;
  const limitFirst = 74;
  const limitCont = 73; // 续行首字符是空格，占 1 octet
  let limit = limitFirst;
  for (const ch of line) {
    const chBytes = encoder.encode(ch).length;
    if (currentBytes + chBytes > limit) {
      chunks.push(current);
      current = '';
      currentBytes = 0;
      limit = limitCont;
    }
    current += ch;
    currentBytes += chBytes;
  }
  if (current) chunks.push(current);
  return chunks.join('\r\n ');
}

function eventBlock(ev: CalEvent, index: number): string {
  const lines: string[] = ['BEGIN:VEVENT'];
  lines.push(`UID:${uid(ev, index)}`);
  lines.push(`DTSTAMP:${stamp()}`);
  if (!ev.start) {
    // 无时间的活动用创建当天做全天占位，避免产出非法 ICS
    const d = new Date();
    lines.push(`DTSTART;VALUE=DATE:${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`);
  } else {
    const start = icsTime(ev.start);
    lines.push(`DTSTART${start.allDay ? ';VALUE=DATE' : ''}:${start.value}`);
    if (ev.end) {
      const end = icsTime(ev.end);
      // 全天事件的 DTEND 是排他日期，保持 DATE 类型
      lines.push(`DTEND${end.allDay ? ';VALUE=DATE' : ''}:${end.value}`);
    }
  }
  lines.push(`SUMMARY:${esc(ev.name)}`);
  if (ev.location) lines.push(`LOCATION:${esc(ev.location)}`);
  if (ev.description) lines.push(`DESCRIPTION:${esc(ev.description)}`);
  if (ev.url) lines.push(`URL:${esc(ev.url)}`);
  if (ev.organizer) lines.push(`ORGANIZER;CN=${esc(ev.organizer)}:mailto:noreply@local.invalid`);
  lines.push('END:VEVENT');
  return lines.map(fold).join('\r\n');
}

function stamp(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

/** 生成一个包含多个活动的日历文件。 */
export function buildIcs(events: CalEvent[], calName = 'Extract Events'): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Extract Events//Local Calendar Export//EN',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${esc(calName)}`,
    'METHOD:PUBLISH',
  ];
  events.forEach((ev, i) => lines.push(eventBlock(ev, i)));
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
