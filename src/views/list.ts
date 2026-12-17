import type { AppCtx } from '../app';
import { esc } from '../app';
import type { PageData } from '../reader';
import { parseEvent, parseTime, type CalEvent, type EventTime } from '../lib/event-parser';
import {
  getList, addEvent, setSelected, setAllSelected, updateEvent, removeEvent, clearList,
  type EventEntry, type ListState,
} from '../lib/store';
import { buildIcs } from '../lib/ics';
import { pickAd, dismissAd, trackImpression, trackClick, type AdCreative } from '../lib/ads';

interface State {
  captured: CalEvent | null;
  capturedHost: string;
  showDesc: boolean;
  capturing: boolean;
  error: string;
  list: ListState;
}

const state: State = {
  captured: null,
  capturedHost: '',
  showDesc: false,
  capturing: false,
  error: '',
  list: { events: [], updatedAt: 0 },
};

/** 注入读取器：预打包 reader.js；预览环境走 mock 钩子。 */
async function readPage(): Promise<{ data: PageData | null; error: string }> {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab?.id || !tab.url || !/^https?:\/\//.test(tab.url)) {
    return { data: null, error: 'need-tab' };
  }
  const g = globalThis as unknown as { __MOCK_READ__?: () => unknown };
  if (g.__MOCK_READ__) return { data: g.__MOCK_READ__() as PageData, error: '' };

  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['reader.js'] });
    const result = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => (window as unknown as { __EXTRACT_READER__?: unknown }).__EXTRACT_READER__,
    });
    const data = result?.[0]?.result as PageData | undefined;
    if (!data?.ok) return { data: null, error: data?.error || 'read-failed' };
    return { data, error: '' };
  } catch (err) {
    return { data: null, error: err instanceof Error ? err.message : String(err) };
  }
}

function sourceLabel(src: CalEvent['source'], t: AppCtx['t']): string {
  if (src === 'jsonld') return t('events.source.jsonld');
  if (src === 'og') return t('events.source.og');
  if (src === 'dom') return t('events.source.dom');
  return t('events.source.manual');
}

/** 人类可读时间：2026-12-15 09:30 / 全天 / 未提供。 */
function timeText(t: EventTime | null, ctx: AppCtx): string {
  if (!t) return ctx.t('events.field.unknown');
  if (!t.hasTime) return `${t.year}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')} · ${ctx.t('events.allDay')}`;
  const suffix = t.offsetMinutes == null ? '' : ` (UTC${t.offsetMinutes >= 0 ? '+' : '-'}${String(Math.abs(t.offsetMinutes) / 60).padStart(2, '0')}:${String(Math.abs(t.offsetMinutes) % 60).padStart(2, '0')})`;
  return `${t.year}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')} ${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}${suffix}`;
}

function startTimeValue(e: EventEntry): number {
  if (!e.start) return Number.MAX_SAFE_INTEGER;
  const { year, month, day, hour, minute } = e.start;
  return new Date(year, month - 1, day, hour, minute).getTime();
}

function adHtml(ad: AdCreative | null, t: AppCtx['t']): string {
  if (!ad) return '';
  return `<div class="ad-card" data-ad-id="${esc(ad.id)}">
    <button class="ad-close" type="button" data-act="ad-dismiss" title="×">×</button>
    <div class="ad-sponsor">${esc(ad.sponsor)} · ${esc(t('ad.pro.title'))}</div>
    <div class="ad-body">${esc(t('ad.pro.body'))}</div>
    <a class="ad-cta" href="${esc(ad.url)}" target="_blank" rel="noopener">${esc(t('ad.pro.cta'))} →</a>
  </div>`;
}

function capturedCardHtml(ctx: AppCtx): string {
  const t = ctx.t;
  const e = state.captured;
  if (!e) return '';
  const rows = [
    ['events.field.start', timeText(e.start, ctx)],
    ['events.field.end', timeText(e.end, ctx)],
    ['events.field.location', e.location],
    ['events.field.organizer', e.organizer],
  ].map(([k, v]) => `<div class="job-fact"><span class="job-fact-k">${esc(t(k as Parameters<typeof t>[0]))}</span><span class="job-fact-v">${esc(v || t('events.field.unknown'))}</span></div>`).join('');
  const inList = state.list.events.some((x) => x.url === e.url && x.name === e.name);
  return `<div class="job-card">
    <div class="job-head">
      <div class="job-title">${esc(e.name)}</div>
      <div class="job-meta">${esc(state.capturedHost)} · ${esc(sourceLabel(e.source, t))}</div>
    </div>
    <div class="job-facts">${rows}</div>
    ${e.description ? `<button class="steps-toggle" type="button" data-act="toggle-desc">${esc(t(state.showDesc ? 'events.hideDesc' : 'events.showDesc'))}</button>${state.showDesc ? `<div class="job-desc">${esc(e.description)}</div>` : ''}` : ''}
    <button class="add-btn" type="button" data-act="add" ${inList ? 'disabled' : ''}>${esc(inList ? t('events.added') : t('events.addToList'))}</button>
  </div>`;
}

let editingId: string | null = null;

function eventRowHtml(e: EventEntry, ctx: AppCtx): string {
  const t = ctx.t;
  return `<div class="job-row ${e.selected ? 'is-selected' : ''}" data-id="${esc(e.id)}">
    <button class="g-check" type="button" data-act="check" title="${esc(t('list.selectAll'))}">${e.selected ? '✓' : ''}</button>
    <div class="job-row-body">
      <div class="job-row-title">${esc(e.name)}</div>
      <div class="job-row-sub">${esc(timeText(e.start, ctx))}${e.location ? ' · ' + esc(e.location) : ''}</div>
    </div>
    <button class="job-edit" type="button" data-act="edit" title="${esc(t('list.edit'))}">✎</button>
    <button class="g-remove" type="button" data-act="remove" title="${esc(t('list.remove'))}">×</button>
  </div>`;
}

function editRowHtml(e: EventEntry, ctx: AppCtx): string {
  const t = ctx.t;
  const labels: Record<string, string> = {
    name: t('events.field.name'), location: t('events.field.location'),
    organizer: t('events.field.organizer'), note: t('list.edit'),
  };
  const startVal = e.start?.raw || '';
  const endVal = e.end?.raw || '';
  return `<div class="job-row is-editing" data-id="${esc(e.id)}">
    <div class="edit-grid">
      <label class="edit-field"><span>${esc(labels.name)}</span><input type="text" data-field="name" value="${esc(e.name)}" /></label>
      <label class="edit-field"><span>${esc(t('events.field.start'))}</span><input type="text" data-field="startRaw" value="${esc(startVal)}" /></label>
      <label class="edit-field"><span>${esc(t('events.field.end'))}</span><input type="text" data-field="endRaw" value="${esc(endVal)}" /></label>
      <label class="edit-field"><span>${esc(labels.location)}</span><input type="text" data-field="location" value="${esc(e.location)}" /></label>
      <label class="edit-field"><span>${esc(labels.organizer)}</span><input type="text" data-field="organizer" value="${esc(e.organizer)}" /></label>
      <label class="edit-field"><span>${esc(labels.note)}</span><input type="text" data-field="note" value="${esc(e.note)}" /></label>
    </div>
    <div class="edit-actions">
      <button class="primary-btn" type="button" data-act="save">${esc(t('list.save'))}</button>
      <button class="ghost-btn" type="button" data-act="cancel">${esc(t('list.cancel'))}</button>
    </div>
  </div>`;
}

function listBodyHtml(ctx: AppCtx): string {
  const t = ctx.t;
  const selected = state.list.events.filter((x) => x.selected);
  if (!state.list.events.length) {
    return `<div class="idle"><div class="idle-title">${esc(t('list.empty'))}</div><div class="idle-hint">${esc(t('list.emptyHint'))}</div></div>`;
  }
  const sorted = [...state.list.events].sort((a, b) => startTimeValue(a) - startTimeValue(b));
  const rows = sorted.map((e) => (editingId === e.id ? editRowHtml(e, ctx) : eventRowHtml(e, ctx))).join('');
  return `<div class="list-head">
      <div class="list-title">${esc(t('list.title'))}</div>
      <div class="list-sub">${esc(t('list.fromEvents', { n: state.list.events.length }))}</div>
    </div>
    <div class="job-list">${rows}</div>
    <div class="list-actions">
      <div class="action-row">
        <button class="ghost-btn" type="button" data-act="select-all">${esc(t('list.selectAll'))}</button>
        <button class="ghost-btn" type="button" data-act="deselect-all">${esc(t('list.deselectAll'))}</button>
        <button class="ghost-btn danger" type="button" data-act="clear">${esc(t('list.clear'))}</button>
      </div>
      <div class="action-row">
        <button class="primary-btn" type="button" data-act="export" ${selected.length < 1 ? 'disabled' : ''}>${esc(t('list.export', { n: selected.length }))}</button>
      </div>
      <div class="action-row">
        <button class="ghost-btn" type="button" data-act="copy-ics">${esc(t('list.copyIcs'))}</button>
        <button class="ghost-btn" type="button" data-act="download-all">${esc(t('list.allEvents'))}</button>
      </div>
      ${ctx.settings.manualEntry ? `<div class="manual-row">
        <input id="manual-input" type="text" placeholder="${esc(t('list.manualPlaceholder'))}" />
        <button class="ghost-btn" type="button" data-act="manual-add">${esc(t('list.manualAdd'))}</button>
      </div>` : ''}
    </div>`;
}

function selectedEvents(): EventEntry[] {
  return state.list.events.filter((x) => x.selected).sort((a, b) => startTimeValue(a) - startTimeValue(b));
}

async function download(text: string, filename: string): Promise<void> {
  const blob = new Blob([text], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  await chrome.downloads.download({ url, filename, conflictAction: 'uniquify' });
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function mountList(root: HTMLElement, ctx: AppCtx): Promise<void> {
  const t = ctx.t;
  state.list = await getList();
  editingId = null;

  root.innerHTML = `
    <div class="grocery-toolbar">
      <button class="scan-btn" id="read-btn" type="button">${esc(t('events.capture'))}</button>
      <div class="tool-badges">
        <span class="tool-badge">${esc(t('events.badge.structured'))}</span>
        <span class="tool-badge">${esc(t('events.badge.local'))}</span>
      </div>
    </div>
    <div class="grocery-scroll" id="grocery-scroll">
      <div id="job-slot"></div>
      <div id="list-slot"></div>
      <div id="ad-slot"></div>
    </div>
  `;

  const jobSlot = root.querySelector<HTMLElement>('#job-slot')!;
  const listSlot = root.querySelector<HTMLElement>('#list-slot')!;
  const adSlot = root.querySelector<HTMLElement>('#ad-slot')!;
  const readBtn = root.querySelector<HTMLButtonElement>('#read-btn')!;
  const scroll = root.querySelector<HTMLElement>('#grocery-scroll')!;

  function renderCaptured() { jobSlot.innerHTML = state.captured ? capturedCardHtml(ctx) : ''; }
  function renderList() { listSlot.innerHTML = listBodyHtml(ctx); }

  async function loadAd() {
    const ad = await pickAd('list-footer', ctx.settings.showAds);
    adSlot.innerHTML = adHtml(ad, t);
    if (ad) trackImpression(ad.id).catch(() => {});
  }
  await loadAd();
  renderCaptured();
  renderList();

  readBtn.addEventListener('click', async () => {
    if (state.capturing) return;
    state.capturing = true;
    readBtn.disabled = true;
    readBtn.textContent = t('events.capturing');
    const { data, error } = await readPage();
    readBtn.disabled = false;
    readBtn.textContent = t('events.recapture');
    state.capturing = false;
    if (!data) {
      state.error = error;
      state.captured = null;
      jobSlot.innerHTML = `<div class="no-job"><div class="idle-title">${esc(t('events.noEvent'))}</div><div class="idle-hint">${esc(t('events.noEventHint'))}</div></div>`;
      return;
    }
    const event = parseEvent(
      data.jsonLd, data.microdataHtml, data.og, data.domCandidates, data.title, data.url,
    );
    state.capturedHost = data.host;
    if (!event) {
      state.captured = null;
      jobSlot.innerHTML = `<div class="no-job"><div class="idle-title">${esc(t('events.noEvent'))}</div><div class="idle-hint">${esc(t('events.noEventHint'))}</div></div>`;
      return;
    }
    state.captured = event;
    state.showDesc = false;
    renderCaptured();
    scroll.scrollTop = 0;
  });

  scroll.addEventListener('click', async (e) => {
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!target) return;
    const act = target.dataset.act;

    if (act === 'toggle-desc') {
      state.showDesc = !state.showDesc;
      renderCaptured();
      return;
    }
    if (act === 'add') {
      if (!state.captured) return;
      const { state: next, added } = await addEvent(state.captured);
      state.list = next;
      renderList();
      renderCaptured();
      ctx.toast(t(added ? 'events.added' : 'list.dupHint'));
      return;
    }
    if (act === 'check') {
      const id = target.closest<HTMLElement>('[data-id]')?.dataset.id;
      if (!id) return;
      const ev = state.list.events.find((x) => x.id === id);
      if (!ev) return;
      state.list = await setSelected(id, !ev.selected);
      renderList();
      return;
    }
    if (act === 'select-all' || act === 'deselect-all') {
      state.list = await setAllSelected(act === 'select-all');
      renderList();
      return;
    }
    if (act === 'remove') {
      const id = target.closest<HTMLElement>('[data-id]')?.dataset.id;
      if (!id) return;
      state.list = await removeEvent(id);
      renderList();
      return;
    }
    if (act === 'edit') {
      editingId = target.closest<HTMLElement>('[data-id]')?.dataset.id || null;
      renderList();
      return;
    }
    if (act === 'cancel') {
      editingId = null;
      renderList();
      return;
    }
    if (act === 'save') {
      const row = target.closest<HTMLElement>('[data-id]');
      const id = row?.dataset.id;
      if (!id) return;
      const vals: Record<string, string> = {};
      row?.querySelectorAll<HTMLInputElement>('input[data-field]').forEach((inp) => {
        vals[inp.dataset.field || ''] = inp.value;
      });
      const ev = state.list.events.find((x) => x.id === id);
      const patch: Record<string, unknown> = {
        name: vals.name, location: vals.location, organizer: vals.organizer, note: vals.note,
      };
      // 编辑后的时间字段用原解析器重新解析
      if (ev) {
        patch.start = vals.startRaw ? parseTime(vals.startRaw) : null;
        patch.end = vals.endRaw ? parseTime(vals.endRaw) : null;
      }
      state.list = await updateEvent(id, patch as Parameters<typeof updateEvent>[1]);
      editingId = null;
      renderList();
      return;
    }
    if (act === 'clear') {
      if (!window.confirm(t('list.clearConfirm'))) return;
      await clearList();
      state.list = { events: [], updatedAt: 0 };
      editingId = null;
      renderList();
      return;
    }
    if (act === 'manual-add') {
      const input = root.querySelector<HTMLInputElement>('#manual-input');
      const raw = input?.value.trim() || '';
      if (!raw) return;
      const parts = raw.split(/\s*[—–|｜]\s*/).map((s) => s.trim()).filter(Boolean);
      const manual: CalEvent = {
        name: parts[0] || raw,
        start: parseTime(parts[1] || '') || null,
        end: null,
        location: parts[2] || '',
        organizer: '',
        description: '',
        url: '',
        source: 'manual',
      };
      const { state: next, added } = await addEvent(manual);
      state.list = next;
      input!.value = '';
      renderList();
      ctx.toast(t(added ? 'events.added' : 'list.dupHint'));
      return;
    }
    if (act === 'export' || act === 'copy-ics' || act === 'download-all') {
      const events = act === 'download-all' ? state.list.events : selectedEvents();
      if (!events.length) {
        ctx.toast(t('list.exportEmpty'));
        return;
      }
      const sorted = [...events].sort((a, b) => startTimeValue(a) - startTimeValue(b));
      const ics = buildIcs(sorted);
      if (act === 'copy-ics') {
        try {
          await navigator.clipboard.writeText(ics);
        } catch {
          const ta = document.createElement('textarea');
          ta.value = ics;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
        }
        ctx.toast(t('list.copied'));
      } else {
        await download(ics, 'Extract Events/events.ics');
        ctx.toast(t('list.downloaded'));
      }
      return;
    }
    if (act === 'ad-dismiss') {
      const card = target.closest<HTMLElement>('[data-ad-id]');
      if (card?.dataset.adId) {
        await dismissAd(card.dataset.adId);
        card.remove();
        const ad = await pickAd('list-footer', ctx.settings.showAds);
        if (ad) trackClick(ad.id).catch(() => {});
      }
      return;
    }
    if (act === 'ad-cta') {
      const card = target.closest<HTMLElement>('[data-ad-id]');
      if (card?.dataset.adId) trackClick(card.dataset.adId).catch(() => {});
    }
  });

  (ctx as unknown as { _rerun?: () => void })._rerun = () => { renderList(); };
}
