(function () {
  const q = new URLSearchParams(location.search);
  const theme = q.get('theme') || 'light';
  const lang = q.get('lang') || 'en';
  const view = q.get('view') || 'list';

  chrome.storage.local.set({ settings: {
    theme, showAds: q.get('ads') !== '0', locale: lang, manualEntry: true,
  }});

  // 两份真实的 Event JSON-LD（schema.org 标准），模拟从活动页读到的结构化数据
  const eventA = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: 'Web Summit 2026',
    startDate: '2026-12-15T09:00:00+08:00',
    endDate: '2026-12-17T18:00:00+08:00',
    location: {
      '@type': 'Place', name: 'Berlin Expo Center',
      address: { '@type': 'PostalAddress', addressLocality: 'Berlin', addressCountry: 'DE' },
    },
    organizer: { '@type': 'Organization', name: 'Web Summit Org' },
    description: 'The largest technology conference in Europe, bringing together founders, investors and builders.',
    url: 'https://events.example.com/web-summit-2026',
  };
  const eventB = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: 'Design Systems Meetup',
    startDate: '2027-01-08T19:30',
    location: { '@type': 'Place', name: 'Remote / Online' },
    organizer: { '@type': 'Organization', name: 'Design Guild' },
    description: 'Monthly meetup on design tokens, component libraries and accessibility.',
    url: 'https://events.example.org/design-systems-meetup?id=7&utm_source=feed',
  };

  let toggle = 0;
  window.__MOCK_READ__ = () => {
    const isA = toggle++ % 2 === 0;
    return {
      ok: true,
      jsonLd: [JSON.stringify(isA ? eventA : eventB)],
      microdataHtml: '',
      og: {},
      domCandidates: [],
      host: isA ? 'events.example.com' : 'events.example.org',
      title: isA ? 'Web Summit 2026' : 'Design Systems Meetup',
      url: isA ? eventA.url : eventB.url,
      at: Date.now(),
    };
  };

  const waitFor = (fn, cb, tries = 100) => {
    let n = 0;
    const timer = setInterval(() => {
      const hit = fn();
      if (hit) { clearInterval(timer); cb(hit); }
      else if (++n > tries) { clearInterval(timer); document.body.dataset.ready = 'timeout'; }
    }, 100);
  };

  // 抓取一个活动并入清单，完成后回调
  function captureAndAdd(cb) {
    const readBtn = document.querySelector('#read-btn');
    if (!readBtn) return cb();
    readBtn.click();
    waitFor(() => document.querySelector('.add-btn:not([disabled])'), () => {
      document.querySelector('.add-btn').click();
      cb();
    }, 30);
  }

  waitFor(() => document.querySelector('.tab[data-view]'), () => {
    document.documentElement.dataset.theme = theme;
    if (view === 'settings') {
      const btn = document.querySelector('.tab[data-view="settings"]');
      if (btn) btn.click();
      document.body.dataset.ready = '1';
      return;
    }
    if (view === 'export') {
      waitFor(() => document.querySelector('#read-btn'), () => {
        captureAndAdd(() => {
          waitFor(() => document.querySelectorAll('.job-row').length >= 1, () => {
            captureAndAdd(() => {
              waitFor(() => document.querySelectorAll('.job-row').length >= 2, () => {
                const selAll = document.querySelector('[data-act="select-all"]');
                if (selAll) selAll.click();
                waitFor(() => document.querySelector('[data-act="export"]:not([disabled])'), () => {
                  // 拦截 clipboard 以暴露 ICS 内容供校验
                  const icsHolder = { value: '' };
                  window.__PREVIEW_ICS_HOLDER__ = icsHolder;
                  Object.defineProperty(navigator, 'clipboard', {
                    configurable: true,
                    value: { writeText: async (txt) => { icsHolder.value = txt; return true; } },
                  });
                  document.querySelector('[data-act="copy-ics"]').click();
                  waitFor(() => Boolean(icsHolder.value), () => {
                    window.__PREVIEW_ICS__ = icsHolder.value;
                    document.body.dataset.ready = '1';
                  }, 30);
                }, 30);
              }, 30);
            });
          }, 30);
        });
      }, 40);
      return;
    }
    // 默认：抓取 + 加入清单
    const readBtn = document.querySelector('#read-btn');
    if (readBtn) readBtn.click();
    waitFor(() => document.querySelector('.job-card'), () => {
      const addBtn = document.querySelector('.add-btn');
      if (addBtn) addBtn.click();
      waitFor(() => document.querySelectorAll('.job-row').length >= 1, () => {
        document.body.dataset.ready = '1';
      }, 40);
    }, 40);
  });
})();
