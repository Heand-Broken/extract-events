/**
 * 注入到当前标签页的只读读取器。只读页面里已有的结构化数据原文与元信息，
 * 不 fetch、不上传、不改动页面 DOM。真正的解析在侧边栏侧完成。
 * 执行后把原文挂到 window.__EXTRACT_READER__，由侧边栏读取。
 */

export interface PageData {
  ok: boolean;
  error?: string;
  jsonLd: string[];
  microdataHtml: string;
  og: Record<string, string>;
  domCandidates: string[];
  host: string;
  title: string;
  url: string;
  at: number;
}

const OG_KEYS = [
  'og:title',
  'og:description',
  'og:site_name',
  'og:url',
  'article:published_time',
];

/** 取活动相关容器的 outerHTML 片段，作为 JSON-LD 缺失时的启发式回退材料。 */
function collectDomCandidates(): string[] {
  const keywords = ['event', 'agenda', 'schedule', 'conference', 'meetup', '活动', '日程', '会议', '报名'];
  const picked: { html: string; el: Element }[] = [];
  let all: Element[];
  try {
    all = Array.from(document.querySelectorAll('[class],[id]'));
  } catch {
    return [];
  }
  for (const el of all) {
    const marker = `${el.className || ''} ${el.id || ''}`.toLowerCase();
    if (!keywords.some((k) => marker.includes(k))) continue;
    const text = (el.textContent || '').trim();
    if (text.length < 40 || text.length > 20000) continue;
    if (picked.some((p) => p.el.contains(el) || el.contains(p.el))) continue;
    picked.push({ html: el.outerHTML.slice(0, 40000), el });
    if (picked.length >= 8) break;
  }
  return picked.map((p) => p.html);
}

function read(): PageData {
  const jsonLd: string[] = [];
  for (const s of Array.from(document.querySelectorAll<HTMLScriptElement>('script[type="application/ld+json"]'))) {
    const text = (s.textContent || '').trim();
    if (text) jsonLd.push(text.slice(0, 200000));
  }

  const og: Record<string, string> = {};
  for (const key of OG_KEYS) {
    const meta = document.querySelector<HTMLMetaElement>(`meta[property="${key}"], meta[name="${key}"]`);
    const v = meta?.getAttribute('content')?.trim();
    if (v) og[key] = v.slice(0, 2000);
  }

  // 微数据回退：只取带 itemtype=Event 的子树 HTML，缩小体积
  let microdataHtml = '';
  const node = document.querySelector('[itemtype*="schema.org/Event"]');
  if (node) microdataHtml = node.outerHTML.slice(0, 200000);

  return {
    ok: true,
    jsonLd,
    microdataHtml,
    og,
    domCandidates: collectDomCandidates(),
    host: location.hostname,
    title: document.title,
    url: location.href,
    at: Date.now(),
  };
}

try {
  (window as unknown as { __EXTRACT_READER__: PageData }).__EXTRACT_READER__ = read();
} catch (err) {
  (window as unknown as { __EXTRACT_READER__: PageData }).__EXTRACT_READER__ = {
    ok: false,
    error: err instanceof Error ? err.message : String(err),
    jsonLd: [],
    microdataHtml: '',
    og: {},
    domCandidates: [],
    host: location.hostname,
    title: document.title,
    url: location.href,
    at: Date.now(),
  };
}
