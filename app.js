(() => {
  'use strict';

  const D = window.CV_DATA;
  const TABS = ['home', 'research', 'publications', 'talks', 'honors', 'service'];
  const LIMIT = 8;

  const SEC_LABELS = {
    home: ['Home', '首頁'],
    research: ['Research', '研究'],
    publications: ['Publications', '著作'],
    talks: ['Talks', '演講'],
    honors: ['Honors', '榮譽'],
    service: ['Service', '服務'],
  };

  const state = {
    tab: 'home',
    q: '',
    lang: 'en',
    theme: 'light',
    explicitTheme: false,
    cat: false,
    pType: 'all',
    pLang: 'all',
    seg: 'conf',
    moreConf: false,
    moreTalk: false,
    moreHon: false,
    printAll: false,
    mobileSearchOpen: false,
  };

  let mediaQuery = null;
  let searchIndex = [];
  let mainEl = null;
  let searchInputEl = null;
  let searchClearEl = null;
  let searchKbdEl = null;
  let searchDrawerEl = null;
  let mobileSearchToggleEl = null;
  let chapterNavEl = null;
  let chapterNavWrapEl = null;
  let catFollowerEl = null;
  let lastSearching = false;

  /* Safe DOM builder */
  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') {
          node.className = v;
        } else if (k === 'dataset') {
          for (const [dk, dv] of Object.entries(v)) {
            if (dv !== undefined && dv !== null) node.dataset[dk] = String(dv);
          }
        } else if (k.startsWith('on') && typeof v === 'function') {
          node.addEventListener(k.slice(2).toLowerCase(), v);
        } else if (v === true) {
          node.setAttribute(k, '');
        } else {
          node.setAttribute(k, String(v));
        }
      }
    }
    const append = (child) => {
      if (child === null || child === undefined || child === false) return;
      if (Array.isArray(child)) {
        child.forEach(append);
      } else if (child instanceof Node) {
        node.appendChild(child);
      } else {
        node.appendChild(document.createTextNode(String(child)));
      }
    };
    children.forEach(append);
    return node;
  }

  function bi(en, zh, extraClass) {
    const spanEn = el('span', { dataset: { l: 'en' } }, en);
    const spanZh = el('span', { dataset: { l: 'zh' } }, zh);
    if (extraClass) {
      return el('span', { class: extraClass }, spanEn, spanZh);
    }
    const frag = document.createDocumentFragment();
    frag.append(spanEn, spanZh);
    return frag;
  }

  function linesWithBreaks(text) {
    const parts = String(text).split('\n');
    const frag = document.createDocumentFragment();
    parts.forEach((line, i) => {
      if (i > 0) frag.appendChild(el('br'));
      frag.appendChild(document.createTextNode(line));
    });
    return frag;
  }

  function sectionHeader(enTitle, zhTitle, opts = {}) {
    const children = [
      el('span', { class: 'section-ornament', 'aria-hidden': 'true' }, '❖'),
      el(
        'h2',
        { class: 'section-heading' },
        bi(enTitle, zhTitle),
        opts.count !== undefined ? el('span', { class: 'section-count' }, ` ${opts.count}`) : null
      ),
      el('div', { class: 'section-rule', 'aria-hidden': 'true' }),
    ];
    if (opts.action) {
      children.push(
        el(
          'button',
          { type: 'button', class: 'section-action', onClick: opts.action.onClick },
          bi(opts.action.en, opts.action.zh)
        )
      );
    }
    return el('div', { class: 'section-header' }, ...children);
  }

  function pageHeader(num, enTitle, zhTitle) {
    return el(
      'header',
      null,
      el('div', { class: 'chapter-eyebrow' }, `❖ ${num}`),
      el('h1', { class: 'page-title' }, bi(enTitle, zhTitle))
    );
  }

  /* Build full-coverage CV search index */
  function buildSearchIndex() {
    const list = [];
    const add = (tab, title, meta, targetId, prepare, extraHay = '') => {
      list.push({
        tab,
        title,
        meta,
        targetId,
        prepare: prepare || null,
        hay: `${title} ${meta} ${extraHay}`.toLowerCase(),
      });
    };

    D.INTERESTS.forEach((interest, i) => {
      add('home', interest, 'Research interest', `interest-${i}`);
    });

    D.PUBS.forEach((p) => {
      const meta = [p.vi + p.vr, p.year, p.idx, p.note].filter(Boolean).join(' · ');
      add('publications', p.title, meta, `pub-${p.id}`, () => {
        state.pType = 'all';
        state.pLang = 'all';
      });
    });

    D.CONF.forEach((c, i) => {
      add('talks', c.title, `${c.d} · ${c.venue}`, `conf-${i}`, () => {
        state.seg = 'conf';
        if (i >= LIMIT) state.moreConf = true;
      });
    });

    D.TALKS.forEach((t, i) => {
      add('talks', t.title, `${t.d} · ${t.venue}`, `talk-${i}`, () => {
        state.seg = 'talk';
        if (i >= LIMIT) state.moreTalk = true;
      });
    });

    D.HONORS.forEach((h, i) => {
      const title = h.en + (h.zh ? `（${h.zh}）` : '');
      add('honors', title, h.y, `honor-${i}`, () => {
        if (i >= LIMIT) state.moreHon = true;
      });
    });

    D.PROJECTS.forEach((x, i) => {
      add('research', x.title, `${x.years} · ${x.zh} · ${x.no}`, `project-${i}`, null, x.agency);
    });

    D.EMPLOYMENT.forEach((e, i) => {
      add('research', `${e.role}, ${e.org}`, e.d, `emp-${i}`);
    });

    D.EDUCATION.forEach((e, i) => {
      const extra = e.diss ? `${D.DISSERTATION.title} ${D.DISSERTATION.advisors}` : '';
      add('research', `${e.deg}, ${e.org}`, e.d, `edu-${i}`, null, extra);
    });

    D.BOARDS.forEach((b, i) => {
      add('service', b.raw, b.d || 'Board membership', `board-${i}`, null, b.t);
    });

    D.COMMITTEES.forEach((c, i) => {
      add('service', c.t, c.d || (c.standing ? 'Standing · 常任' : ''), `committee-${i}`);
    });

    D.EDITORIAL.forEach((ed, i) => {
      add('service', ed.t, ed.d, `editorial-${i}`);
    });

    D.REVIEWER.forEach((r, i) => {
      add('service', r.en, r.zh, `reviewer-${i}`);
    });

    D.MEMBERSHIPS.forEach((m, i) => {
      add('service', m, 'Professional membership', `membership-${i}`);
    });

    return list;
  }

  /* Navigation & Routing */
  function readHashTab() {
    const raw = (window.location.hash || '').replace(/^#/, '').trim();
    return TABS.includes(raw) ? raw : 'home';
  }

  function writeHash(tab, push) {
    const next = tab === 'home' ? window.location.pathname + window.location.search : `#${tab}`;
    if (window.location.hash === (tab === 'home' ? '' : `#${tab}`)) return;
    try {
      if (push) {
        window.history.pushState({ tab }, '', next);
      } else {
        window.history.replaceState({ tab }, '', next);
      }
    } catch (e) {}
  }

  function clearSearchState() {
    state.q = '';
    state.mobileSearchOpen = false;
    if (searchInputEl) searchInputEl.value = '';
    syncSearchChrome();
  }

  function go(tab, opts = {}) {
    if (!TABS.includes(tab)) tab = 'home';
    const prevTab = state.tab;
    if (opts.prepare) opts.prepare();
    if (!opts.keepSearch) clearSearchState();
    state.tab = tab;
    if (opts.updateHistory !== false) {
      writeHash(tab, prevTab !== tab && opts.push !== false);
    }
    render();
    scrollActiveNavIntoView(true);

    if (opts.targetId) {
      window.requestAnimationFrame(() => {
        const target = document.getElementById(opts.targetId);
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
          pulseHighlight(target);
        }
      });
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }

  function pulseHighlight(node) {
    node.classList.remove('is-highlighted');
    void node.offsetWidth;
    node.classList.add('is-highlighted');
  }

  function scrollActiveNavIntoView(smooth) {
    if (!chapterNavEl || window.innerWidth >= 1040) return;
    window.requestAnimationFrame(() => {
      const active = chapterNavEl.querySelector('[aria-selected="true"]');
      if (active) {
        active.scrollIntoView({
          inline: 'center',
          block: 'nearest',
          behavior: smooth ? 'smooth' : 'instant',
        });
      }
      updateNavOverflowMasks();
    });
  }

  function updateNavOverflowMasks() {
    if (!chapterNavEl || !chapterNavWrapEl) return;
    if (window.innerWidth >= 1040) {
      chapterNavWrapEl.classList.remove('has-overflow-left', 'has-overflow-right');
      return;
    }
    const maxScroll = chapterNavEl.scrollWidth - chapterNavEl.clientWidth;
    if (maxScroll <= 2) {
      chapterNavWrapEl.classList.remove('has-overflow-left', 'has-overflow-right');
      return;
    }
    chapterNavWrapEl.classList.toggle('has-overflow-left', chapterNavEl.scrollLeft > 4);
    chapterNavWrapEl.classList.toggle('has-overflow-right', chapterNavEl.scrollLeft < maxScroll - 4);
  }

  /* Highlight matched query substrings safely without innerHTML */
  function highlightText(text, qLower) {
    const frag = document.createDocumentFragment();
    const low = text.toLowerCase();
    let pos = 0;
    let idx;
    while ((idx = low.indexOf(qLower, pos)) !== -1) {
      if (idx > pos) frag.appendChild(document.createTextNode(text.slice(pos, idx)));
      frag.appendChild(el('mark', { class: 'search-hit' }, text.slice(idx, idx + qLower.length)));
      pos = idx + qLower.length;
    }
    if (pos < text.length) frag.appendChild(document.createTextNode(text.slice(pos)));
    return frag;
  }

  /* Render Sections */
  function renderSearchView(qRaw) {
    const q = qRaw.trim().toLowerCase();
    const hits = searchIndex.filter((item) => item.hay.includes(q)).slice(0, 80);

    const rows = hits.map((item) =>
      el(
        'button',
        {
          type: 'button',
          class: 'ledger-row',
          onClick: () =>
            go(item.tab, {
              targetId: item.targetId,
              prepare: item.prepare,
            }),
        },
        el('div', { class: 'ledger-date uppercase' }, bi(SEC_LABELS[item.tab][0], SEC_LABELS[item.tab][1])),
        el(
          'div',
          { class: 'ledger-body' },
          el('div', { class: 'ledger-title' }, highlightText(item.title, q)),
          item.meta ? el('div', { class: 'ledger-sub' }, highlightText(item.meta, q)) : null
        )
      )
    );

    return el(
      'section',
      { class: 'page-section', dataset: { screenLabel: 'Search' } },
      el('div', { class: 'chapter-eyebrow' }, '❖ ', bi('Search the CV', '全文搜尋')),
      el('h1', { class: 'page-title' }, `“${qRaw.trim()}”`),
      el(
        'div',
        { class: 'search-summary' },
        el(
          'span',
          null,
          `${hits.length} `,
          bi(hits.length === 1 ? 'match' : 'matches', '筆結果')
        ),
        el('span', { 'aria-hidden': 'true' }, '·'),
        el(
          'button',
          {
            type: 'button',
            class: 'inline-link-btn',
            onClick: () => {
              clearSearchState();
              render();
              scrollActiveNavIntoView(false);
            },
          },
          bi('clear', '清除')
        )
      ),
      hits.length > 0
        ? el('div', { class: 'ledger-list' }, ...rows)
        : el(
            'p',
            { class: 'empty-state' },
            bi(
              'Nothing in the CV matches that. Try a name, a journal, or a year.',
              '查無相符項目，請嘗試人名、期刊或年份。'
            )
          )
    );
  }

  function renderHome() {
    const P = D.PROFILE;
    const zh = state.lang === 'zh';
    const currentProject = D.PROJECTS.find((x) => x.current) || D.PROJECTS[0];

    const portraitBtn = el(
      'button',
      {
        type: 'button',
        id: 'portrait-flip-btn',
        class: 'portrait-btn',
        'aria-label': zh ? '翻轉肖像' : 'Flip portrait',
        'aria-pressed': String(state.cat),
        title: zh ? '翻轉肖像' : 'Flip portrait',
        onClick: (e) => {
          state.cat = !state.cat;
          if (state.cat && catFollowerEl && e && typeof e.clientX === 'number' && (e.clientX || e.clientY)) {
            catFollowerEl.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
          } else if (!state.cat && catFollowerEl) {
            catFollowerEl.style.transform = 'translate3d(-999px, -999px, 0)';
          }
          syncThemeAndLang();
          const inner = portraitBtn.querySelector('.portrait-inner');
          const dots = portraitBtn.parentElement.querySelectorAll('.portrait-dot');
          const cap = portraitBtn.parentElement.querySelector('.portrait-cap-text');
          if (inner) inner.classList.toggle('is-flipped', state.cat);
          portraitBtn.setAttribute('aria-pressed', String(state.cat));
          if (dots.length === 2) {
            dots[0].classList.toggle('is-active', !state.cat);
            dots[1].classList.toggle('is-active', state.cat);
          }
          if (cap) {
            cap.textContent = state.cat
              ? state.lang === 'zh'
                ? '點擊返回'
                : 'Click to return'
              : state.lang === 'zh'
              ? '點擊肖像'
              : 'Click the portrait';
          }
        },
      },
      el('div', { class: 'portrait-frame', 'aria-hidden': 'true' }),
      el(
        'div',
        { class: state.cat ? 'portrait-inner is-flipped' : 'portrait-inner' },
        el(
          'div',
          { class: 'portrait-face portrait-front' },
          el('img', { src: P.portraitSrc, alt: 'Chien-heng Wu' })
        ),
        el(
          'div',
          { class: 'portrait-face portrait-back' },
          el('img', { src: P.catSrc, alt: 'Xiaohua the cat watercolor illustration' })
        )
      )
    );

    const featuredCards = D.FEATURED.map((id) => D.PUBS.find((p) => p.id === id))
      .filter(Boolean)
      .map((p) => {
        const inner = [
          el(
            'div',
            { class: 'card-top' },
            el('span', null, p.year),
            p.idx ? el('span', { class: 'card-idx' }, p.idx) : null
          ),
          el('div', { class: 'card-title' }, p.title),
          el('div', { class: 'card-meta' }, p.vi ? el('em', null, p.vi) : null, p.vr),
          el(
            'div',
            { class: 'card-cta' },
            p.url ? bi('Read PDF ↗', '閱讀全文 ↗') : bi('View entry →', '查看書目 →')
          ),
        ];

        if (p.url) {
          return el(
            'a',
            {
              class: 'folio-card',
              href: p.url,
              target: '_blank',
              rel: 'noopener noreferrer',
            },
            ...inner
          );
        }
        return el(
          'button',
          {
            type: 'button',
            class: 'folio-card',
            onClick: () =>
              go('publications', {
                targetId: `pub-${p.id}`,
                prepare: () => {
                  state.pType = 'all';
                  state.pLang = 'all';
                },
              }),
          },
          ...inner
        );
      });

    const orgCards = D.UPCOMING_ORGANIZING.map((ev) =>
      el(
        'div',
        { class: 'folio-card' },
        el(
          'div',
          { class: 'card-top' },
          el('span', null, ev.year),
          el('span', { class: 'card-tag' }, bi(ev.roleEn, ev.roleZh))
        ),
        el('div', { class: ev.cjkTitle ? 'card-title cjk' : 'card-title' }, ev.title),
        ev.themeWord
          ? el(
              'div',
              { class: 'card-theme-row' },
              el('span', { class: 'card-theme-label' }, bi('Theme', '主題')),
              el('span', { class: 'card-theme-word' }, ev.themeWord)
            )
          : null,
        el('div', { class: 'card-meta' }, bi(ev.subEn, ev.subZh))
      )
    );

    return el(
      'section',
      { class: 'page-section', dataset: { screenLabel: 'Home' } },
      el(
        'div',
        { class: 'hero-grid' },
        el(
          'div',
          { class: 'portrait-col' },
          portraitBtn,
          el(
            'div',
            { class: 'portrait-caption', 'data-noprint': true },
            el('span', { class: state.cat ? 'portrait-dot' : 'portrait-dot is-active' }),
            el('span', { class: state.cat ? 'portrait-dot is-active' : 'portrait-dot' }),
            el(
              'span',
              { class: 'portrait-cap-text' },
              state.cat
                ? zh
                  ? '點擊返回'
                  : 'Click to return'
                : zh
                ? '點擊肖像'
                : 'Click the portrait'
            )
          )
        ),
        el(
          'div',
          { class: 'hero-copy' },
          el('div', { class: 'hero-role' }, bi(P.roleEn, P.roleZh)),
          el('h1', { class: 'hero-name-en' }, P.nameEn),
          el('div', { class: 'hero-name-zh' }, P.nameZh),
          el('p', { class: 'hero-bio' }, bi(P.bioEn, P.bioZh)),
          el(
            'div',
            { class: 'hero-links' },
            el('a', { class: 'hero-pill primary', href: `mailto:${P.email}` }, P.email),
            el(
              'a',
              {
                class: 'hero-pill',
                href: P.orcid,
                target: '_blank',
                rel: 'noopener noreferrer',
              },
              'ORCID ↗'
            ),
            el(
              'a',
              {
                class: 'hero-pill',
                href: P.nthuScholars,
                target: '_blank',
                rel: 'noopener noreferrer',
              },
              bi('NTHU Scholars', '清華學人'),
              ' ↗'
            )
          )
        )
      ),
      el(
        'div',
        { class: 'meta-grid' },
        el(
          'div',
          null,
          el('div', { class: 'meta-label' }, bi('Department', '系所')),
          el('div', { class: 'meta-value' }, bi(linesWithBreaks(P.departmentEn), linesWithBreaks(P.departmentZh)))
        ),
        el(
          'div',
          null,
          el('div', { class: 'meta-label' }, bi('Address', '地址')),
          el('div', { class: 'meta-value' }, bi(linesWithBreaks(P.addressEn), linesWithBreaks(P.addressZh)))
        ),
        el(
          'div',
          null,
          el('div', { class: 'meta-label' }, bi('Office', '辦公室電話')),
          el('div', { class: 'meta-value' }, linesWithBreaks(P.office))
        )
      ),
      el(
        'div',
        { class: 'interests-block' },
        el('div', { class: 'meta-label' }, bi('Research interests', '研究興趣')),
        el(
          'div',
          { class: 'interest-list' },
          ...D.INTERESTS.map((term, i) =>
            el(
              'button',
              {
                type: 'button',
                id: `interest-${i}`,
                class: 'interest-chip',
                onClick: () => runSearchFromLink(term),
              },
              term
            )
          )
        )
      ),
      el(
        'div',
        { class: 'section-block' },
        sectionHeader('Current research', '執行中研究計畫'),
        el(
          'div',
          { class: 'spotlight-card' },
          el(
            'div',
            { class: 'spotlight-meta' },
            el('span', null, `NSTC · ${currentProject.years}`),
            el('span', { class: 'spotlight-no' }, currentProject.no)
          ),
          el('h3', { class: 'spotlight-title' }, currentProject.title),
          el('div', { class: 'spotlight-zh' }, currentProject.zh),
          el(
            'div',
            { class: 'spotlight-foot' },
            el(
              'button',
              {
                type: 'button',
                class: 'section-action',
                onClick: () => go('research'),
              },
              bi('All projects →', '所有計畫 →')
            )
          )
        )
      ),
      el(
        'div',
        { class: 'section-block' },
        sectionHeader("Upcoming events I'm organizing", '近期籌備活動'),
        el('div', { class: 'card-grid-2' }, ...orgCards)
      ),
      el(
        'div',
        { class: 'section-block' },
        sectionHeader('Selected publications (past five years)', '近五年代表著作', {
          action: {
            en: 'All →',
            zh: '全部 →',
            onClick: () => go('publications'),
          },
        }),
        el('div', { class: 'card-grid-3' }, ...featuredCards)
      )
    );
  }

  function renderResearch() {
    return el(
      'section',
      { class: 'page-section', dataset: { screenLabel: 'Research' } },
      pageHeader('02', 'Research', '研究'),
      el(
        'div',
        { class: 'section-block first-block' },
        sectionHeader('Research projects', '研究計畫', { count: D.PROJECTS.length }),
        el(
          'div',
          { class: 'ledger-list' },
          ...D.PROJECTS.map((x, i) =>
            el(
              'article',
              { id: `project-${i}`, class: 'ledger-row' },
              el(
                'div',
                { class: 'ledger-date date-stack' },
                el('span', null, x.years),
                x.current ? el('span', { class: 'status-badge' }, bi('Current', '執行中')) : null
              ),
              el(
                'div',
                { class: 'ledger-body' },
                el('div', { class: 'ledger-title' }, x.title),
                el('div', { class: 'ledger-sub cjk' }, x.zh),
                el(
                  'div',
                  { class: 'ledger-tags' },
                  el('span', null, x.agency),
                  el('span', null, x.no)
                )
              )
            )
          )
        )
      ),
      el(
        'div',
        { class: 'section-block split-grid-2' },
        el(
          'div',
          null,
          sectionHeader('Academic employment', '學術經歷', { count: D.EMPLOYMENT.length }),
          el(
            'div',
            null,
            ...D.EMPLOYMENT.map((e, i) =>
              el(
                'div',
                { id: `emp-${i}`, class: 'compact-item' },
                el('div', { class: 'compact-date' }, e.d),
                el('div', { class: 'compact-title' }, e.role),
                el('div', { class: 'compact-sub' }, e.org)
              )
            )
          )
        ),
        el(
          'div',
          null,
          sectionHeader('Education', '學歷', { count: D.EDUCATION.length }),
          el(
            'div',
            null,
            ...D.EDUCATION.map((e, i) =>
              el(
                'div',
                { id: `edu-${i}`, class: 'compact-item' },
                el('div', { class: 'compact-date' }, e.d),
                el('div', { class: 'compact-title' }, e.deg),
                el('div', { class: 'compact-sub italic' }, e.org),
                e.diss
                  ? el(
                      'div',
                      { class: 'ledger-note' },
                      bi('Dissertation', '博士論文'),
                      ': ',
                      el('em', null, D.DISSERTATION.title),
                      el('br'),
                      bi('Advisors', '指導教授'),
                      `: ${D.DISSERTATION.advisors}`
                    )
                  : null
              )
            )
          )
        )
      )
    );
  }

  function renderPublications() {
    const all = state.printAll;
    const pubs = D.PUBS.filter(
      (p) =>
        (all || state.pType === 'all' || p.type === state.pType) &&
        (all || state.pLang === 'all' || p.lang === state.pLang)
    );

    const countType = (t) => D.PUBS.filter((p) => t === 'all' || p.type === t).length;
    const typeDefs = [
      ['all', 'All', '全部'],
      ['journal', 'Journal articles', '期刊論文'],
      ['chapter', 'Book chapters', '專書篇章'],
      ['translation', 'Translations', '翻譯'],
    ];
    const langDefs = [
      ['all', 'Any language', '所有語言'],
      ['en', 'English', '英文'],
      ['zh', '中文', '中文'],
    ];

    const filterBar = el(
      'div',
      { class: 'filter-bar', 'data-noprint': true },
      el(
        'div',
        { class: 'chip-group', role: 'group', 'aria-label': 'Filter by publication type' },
        ...typeDefs.map(([k, en, zh]) =>
          el(
            'button',
            {
              type: 'button',
              id: `pub-type-${k}`,
              class: 'filter-chip',
              'aria-pressed': String(state.pType === k),
              onClick: () => {
                state.pType = k;
                render();
              },
            },
            bi(en, zh),
            el('span', { class: 'chip-n' }, String(countType(k)))
          )
        )
      ),
      el(
        'div',
        { class: 'chip-group', role: 'group', 'aria-label': 'Filter by language' },
        ...langDefs.map(([k, en, zh]) =>
          el(
            'button',
            {
              type: 'button',
              id: `pub-lang-${k}`,
              class: 'filter-chip',
              'aria-pressed': String(state.pLang === k),
              onClick: () => {
                state.pLang = k;
                render();
              },
            },
            bi(en, zh)
          )
        )
      )
    );

    const rows = pubs.map((p) => {
      const makeExtTitle = (text) => {
        const frag = document.createDocumentFragment();
        const trimmed = String(text);
        const match = /^(.*?)(\S{1,24})$/s.exec(trimmed);
        if (match) {
          if (match[1]) frag.appendChild(document.createTextNode(match[1]));
          frag.appendChild(
            el('span', { class: 'nowrap-tail' }, match[2], el('span', { class: 'ext-arrow', 'aria-hidden': 'true' }, '↗'))
          );
        } else {
          frag.appendChild(
            el('span', { class: 'nowrap-tail' }, trimmed, el('span', { class: 'ext-arrow', 'aria-hidden': 'true' }, '↗'))
          );
        }
        return frag;
      };

      const titleNode = p.url
        ? el(
            'a',
            {
              class: 'ledger-title',
              href: p.url,
              target: '_blank',
              rel: 'noopener noreferrer',
            },
            makeExtTitle(p.title)
          )
        : el('div', { class: 'ledger-title' }, p.title);

      const hasVenue = Boolean(p.vi || p.vr);
      const venueNode = hasVenue
        ? el('div', { class: 'ledger-sub' }, p.vi ? el('em', null, p.vi) : null, p.vr)
        : null;

      return el(
        'article',
        { id: `pub-${p.id}`, class: 'ledger-row' },
        el(
          'div',
          { class: 'ledger-date' },
          p.status
            ? el('span', { class: 'status-badge' }, bi(D.STATUS[p.status][0], D.STATUS[p.status][1]))
            : p.year
        ),
        el(
          'div',
          { class: 'ledger-body' },
          titleNode,
          venueNode,
          p.note ? el('div', { class: 'ledger-note' }, p.note) : null,
          el(
            'div',
            { class: 'ledger-tags' },
            el('span', null, bi(D.TYPE[p.type][0], D.TYPE[p.type][1])),
            p.idx ? el('span', { class: 'idx-tag' }, p.idx) : null
          )
        )
      );
    });

    return el(
      'section',
      { class: 'page-section', dataset: { screenLabel: 'Publications' } },
      pageHeader('03', 'Publications', '著作'),
      el(
        'div',
        { class: 'section-block first-block' },
        filterBar,
        pubs.length > 0
          ? el('div', { class: 'ledger-list' }, ...rows)
          : el(
              'p',
              { class: 'empty-state' },
              bi('No publications match these filters.', '沒有符合篩選條件的著作。')
            ),
        el('div', { class: 'result-footer-count' }, `${pubs.length} / ${D.PUBS.length}`)
      )
    );
  }

  function renderTalkRow(t, id, linkTitle) {
    return el(
      'div',
      { id, class: 'ledger-row' },
      el('div', { class: 'ledger-date' }, t.d),
      el(
        'div',
        { class: 'ledger-body' },
        linkTitle && t.url
          ? (() => {
              const frag = document.createDocumentFragment();
              const match = /^(.*?)(\S{1,24})$/s.exec(String(t.title));
              if (match) {
                if (match[1]) frag.appendChild(document.createTextNode(match[1]));
                frag.appendChild(
                  el('span', { class: 'nowrap-tail' }, match[2], el('span', { class: 'ext-arrow', 'aria-hidden': 'true' }, '↗'))
                );
              } else {
                frag.appendChild(el('span', { class: 'nowrap-tail' }, String(t.title), el('span', { class: 'ext-arrow', 'aria-hidden': 'true' }, '↗')));
              }
              return el(
                'a',
                {
                  class: 'ledger-title',
                  href: t.url,
                  target: '_blank',
                  rel: 'noopener noreferrer',
                },
                frag
              );
            })()
          : el('div', { class: 'ledger-title' }, t.title),
        !linkTitle && t.url
          ? el(
              'a',
              {
                class: 'ledger-sub-link',
                href: t.url,
                target: '_blank',
                rel: 'noopener noreferrer',
              },
              `${t.venue} ↗`
            )
          : el('div', { class: 'ledger-sub' }, t.venue)
      )
    );
  }

  function renderTalks() {
    const all = state.printAll;
    const today = new Date().toISOString().slice(0, 10);
    const upcoming = [...D.CONF, ...D.TALKS].filter((t) => t.iso > today);

    const moreText = (open, n) =>
      open ? bi('Show fewer ↑', '收合 ↑') : bi(`Show all ${n} ↓`, `顯示全部 ${n} 筆 ↓`);

    const showConf = all || state.seg === 'conf';
    const showTalk = all || state.seg === 'talk';

    const confSlice = all || state.moreConf ? D.CONF : D.CONF.slice(0, LIMIT);
    const talkSlice = all || state.moreTalk ? D.TALKS : D.TALKS.slice(0, LIMIT);

    return el(
      'section',
      { class: 'page-section', dataset: { screenLabel: 'Talks' } },
      pageHeader('04', 'Talks & presentations', '演講與發表'),
      el(
        'div',
        { class: 'section-block first-block' },
        upcoming.length > 0
          ? el(
              'div',
              { class: 'upcoming-box' },
              el('div', { class: 'upcoming-label' }, bi('Upcoming', '近期活動')),
              ...upcoming.map((t, i) => renderTalkRow(t, `upcoming-${i}`, false))
            )
          : null,
        el(
          'div',
          { class: 'seg-control', role: 'group', 'aria-label': 'Talk category', 'data-noprint': true },
          el(
            'button',
            {
              type: 'button',
              id: 'seg-conf-btn',
              class: 'seg-btn',
              'aria-pressed': String(state.seg === 'conf'),
              onClick: () => {
                state.seg = 'conf';
                render();
              },
            },
            bi('Conference presentations', '研討會發表'),
            el('span', { class: 'chip-n' }, String(D.CONF.length))
          ),
          el(
            'button',
            {
              type: 'button',
              id: 'seg-talk-btn',
              class: 'seg-btn',
              'aria-pressed': String(state.seg === 'talk'),
              onClick: () => {
                state.seg = 'talk';
                render();
              },
            },
            bi('Invited talks & lectures', '受邀演講'),
            el('span', { class: 'chip-n' }, String(D.TALKS.length))
          )
        ),
        showConf
          ? el(
              'div',
              null,
              el('h2', { class: 'print-only-heading' }, 'Conference presentations'),
              el('div', { class: 'ledger-list' }, ...confSlice.map((t, i) => renderTalkRow(t, `conf-${i}`, false))),
              !all && D.CONF.length > LIMIT
                ? el(
                    'button',
                    {
                      type: 'button',
                      id: 'toggle-conf-btn',
                      class: 'expand-btn',
                      'data-noprint': true,
                      onClick: () => {
                        state.moreConf = !state.moreConf;
                        render();
                      },
                    },
                    moreText(state.moreConf, D.CONF.length)
                  )
                : null
            )
          : null,
        showTalk
          ? el(
              'div',
              null,
              el(
                'h2',
                { class: 'print-only-heading' },
                'Invited talks, lectures and other academic activities'
              ),
              el('div', { class: 'ledger-list' }, ...talkSlice.map((t, i) => renderTalkRow(t, `talk-${i}`, true))),
              !all && D.TALKS.length > LIMIT
                ? el(
                    'button',
                    {
                      type: 'button',
                      id: 'toggle-talk-btn',
                      class: 'expand-btn',
                      'data-noprint': true,
                      onClick: () => {
                        state.moreTalk = !state.moreTalk;
                        render();
                      },
                    },
                    moreText(state.moreTalk, D.TALKS.length)
                  )
                : null
            )
          : null
      )
    );
  }

  function renderHonors() {
    const all = state.printAll;
    const list = all || state.moreHon ? D.HONORS : D.HONORS.slice(0, LIMIT);
    return el(
      'section',
      { class: 'page-section', dataset: { screenLabel: 'Honors' } },
      pageHeader('05', 'Honors & grants', '榮譽與獎助'),
      el(
        'div',
        { class: 'section-block first-block' },
        el(
          'div',
          { class: 'ledger-list' },
          ...list.map((h, i) =>
            el(
              'div',
              { id: `honor-${i}`, class: 'ledger-row' },
              el('div', { class: 'ledger-date' }, h.y),
              el(
                'div',
                { class: 'ledger-body' },
                el('div', { class: 'ledger-title' }, h.en),
                h.zh ? el('div', { class: 'ledger-sub cjk' }, h.zh) : null
              )
            )
          )
        ),
        !all && D.HONORS.length > LIMIT
          ? el(
              'button',
              {
                type: 'button',
                id: 'toggle-honors-btn',
                class: 'expand-btn',
                'data-noprint': true,
                onClick: () => {
                  state.moreHon = !state.moreHon;
                  render();
                },
              },
              state.moreHon
                ? bi('Show fewer ↑', '收合 ↑')
                : bi(`Show all ${D.HONORS.length} ↓`, `顯示全部 ${D.HONORS.length} 筆 ↓`)
            )
          : null
      )
    );
  }

  function renderService() {
    const jumpTo = (targetId) => {
      const target = document.getElementById(targetId);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    const indexStrip = el(
      'div',
      { class: 'service-index-strip', role: 'navigation', 'aria-label': 'Service subsections', 'data-noprint': true },
      el(
        'button',
        { type: 'button', class: 'index-pill', onClick: () => jumpTo('service-boards') },
        bi('Boards', '編輯與理事'),
        el('span', { class: 'index-pill-count' }, String(D.BOARDS.length))
      ),
      el(
        'button',
        { type: 'button', class: 'index-pill', onClick: () => jumpTo('service-committees') },
        bi('Committees', '籌備與審查'),
        el('span', { class: 'index-pill-count' }, String(D.COMMITTEES.length))
      ),
      el(
        'button',
        { type: 'button', class: 'index-pill', onClick: () => jumpTo('service-reviewer') },
        bi('Peer review', '期刊審稿'),
        el('span', { class: 'index-pill-count' }, String(D.REVIEWER.length))
      ),
      el(
        'button',
        { type: 'button', class: 'index-pill', onClick: () => jumpTo('service-editorial') },
        bi('Editorial', '編輯'),
        el('span', { class: 'index-pill-count' }, String(D.EDITORIAL.length))
      ),
      el(
        'button',
        { type: 'button', class: 'index-pill', onClick: () => jumpTo('service-memberships') },
        bi('Memberships', '學會會員'),
        el('span', { class: 'index-pill-count' }, String(D.MEMBERSHIPS.length))
      )
    );

    const datedCommittees = D.COMMITTEES.map((c, idx) => ({ ...c, idx })).filter((c) => !c.standing);
    const standingCommittees = D.COMMITTEES.map((c, idx) => ({ ...c, idx })).filter((c) => c.standing);

    const boardCards = D.BOARDS.map((b, i) =>
      el(
        'article',
        { id: `board-${i}`, class: 'board-card' },
        el('div', { class: 'board-card-title' }, b.t),
        b.badge || b.d
          ? el(
              'div',
              { class: 'board-card-meta' },
              b.badge ? el('span', { class: 'status-badge teal' }, b.badge) : null,
              b.d ? el('span', { class: 'board-term' }, b.d) : null
            )
          : null
      )
    );

    const committeeRows = [
      ...datedCommittees.map((c) =>
        el(
          'div',
          { id: `committee-${c.idx}`, class: 'service-ledger-row' },
          el('div', { class: 'service-date' }, c.d),
          el('div', { class: 'service-text' }, c.t)
        )
      ),
    ];

    const standingBlock =
      standingCommittees.length > 0
        ? el(
            'div',
            null,
            el(
              'div',
              { class: 'standing-divider' },
              bi('Standing review & advisory roles', '常任審查與命題')
            ),
            el(
              'div',
              { class: 'service-ledger' },
              ...standingCommittees.map((c) =>
                el(
                  'div',
                  { id: `committee-${c.idx}`, class: 'service-ledger-row' },
                  el(
                    'div',
                    null,
                    el('span', { class: 'status-badge subtle' }, bi('Standing', '常任'))
                  ),
                  el('div', { class: 'service-text' }, c.t)
                )
              )
            )
          )
        : null;

    const reviewerItems = D.REVIEWER.map((r, i) =>
      el(
        'div',
        { id: `reviewer-${i}`, class: 'reviewer-item' },
        el('span', { class: 'reviewer-num' }, String(i + 1).padStart(2, '0')),
        el(
          'div',
          { class: 'reviewer-body' },
          el('div', { class: 'reviewer-en' }, r.en),
          r.zh ? el('div', { class: 'reviewer-zh' }, r.zh) : null
        )
      )
    );

    return el(
      'section',
      { class: 'page-section', dataset: { screenLabel: 'Service' } },
      pageHeader('06', 'Professional service', '專業服務'),
      indexStrip,
      el(
        'div',
        { id: 'service-boards', class: 'service-subsection first' },
        sectionHeader('Board membership', '編輯委員與理事', { count: D.BOARDS.length }),
        el('div', { class: 'board-grid' }, ...boardCards)
      ),
      el(
        'div',
        { id: 'service-committees', class: 'service-subsection' },
        sectionHeader('Committees & organizing', '籌備與審查', { count: D.COMMITTEES.length }),
        el('div', { class: 'service-ledger' }, ...committeeRows),
        standingBlock
      ),
      el(
        'div',
        { id: 'service-reviewer', class: 'service-subsection' },
        sectionHeader('External reviewer', '期刊審稿', { count: D.REVIEWER.length }),
        el('div', { class: 'reviewer-grid' }, ...reviewerItems)
      ),
      el(
        'div',
        { class: 'service-subsection split-grid-2' },
        el(
          'div',
          { id: 'service-editorial' },
          sectionHeader('Editorial', '編輯', { count: D.EDITORIAL.length }),
          el(
            'div',
            { class: 'service-ledger' },
            ...D.EDITORIAL.map((ed, i) =>
              el(
                'div',
                { id: `editorial-${i}`, class: 'service-ledger-row' },
                el('div', { class: 'service-date' }, ed.d),
                el('div', { class: 'service-text' }, ed.t)
              )
            )
          )
        ),
        el(
          'div',
          { id: 'service-memberships' },
          sectionHeader('Professional membership', '學會會員', { count: D.MEMBERSHIPS.length }),
          el(
            'div',
            { class: 'membership-list' },
            ...D.MEMBERSHIPS.map((m, i) =>
              el(
                'div',
                { id: `membership-${i}`, class: 'membership-item' },
                el('span', { class: 'membership-bullet', 'aria-hidden': 'true' }, '❖'),
                el('span', null, m)
              )
            )
          )
        )
      )
    );
  }

  /* Sync global state attributes and navigation state */
  function syncThemeAndLang() {
    const root = document.documentElement;
    root.dataset.lang = state.lang;
    root.lang = state.lang === 'zh' ? 'zh-Hant' : 'en';
    if (!state.printAll) {
      root.dataset.theme = state.theme;
    } else {
      root.dataset.theme = 'light';
    }
    if (state.cat) {
      root.dataset.cat = '';
    } else {
      delete root.dataset.cat;
    }
    if (searchInputEl) {
      searchInputEl.placeholder = state.lang === 'zh' ? '搜尋履歷…' : 'Search CV…';
    }
  }

  function syncSearchChrome() {
    const hasQ = state.q.trim().length > 0;
    if (searchClearEl) searchClearEl.hidden = !hasQ;
    if (searchKbdEl) searchKbdEl.hidden = hasQ;
    if (searchDrawerEl) {
      const open = state.mobileSearchOpen || hasQ;
      searchDrawerEl.classList.toggle('is-open', open);
      if (mobileSearchToggleEl) {
        mobileSearchToggleEl.setAttribute('aria-expanded', String(open));
      }
    }
  }

  function syncNavSelection() {
    const searching = Boolean(state.q.trim()) && !state.printAll;
    document.querySelectorAll('[data-tab]').forEach((btn) => {
      const isActive = !searching && btn.dataset.tab === state.tab;
      btn.setAttribute('aria-selected', String(isActive));
    });
  }

  function populateNavCounts() {
    const counts = {
      research: D.PROJECTS.length + D.EMPLOYMENT.length + D.EDUCATION.length,
      publications: D.PUBS.length,
      talks: D.CONF.length + D.TALKS.length,
      honors: D.HONORS.length,
      service:
        D.BOARDS.length +
        D.COMMITTEES.length +
        D.EDITORIAL.length +
        D.REVIEWER.length +
        D.MEMBERSHIPS.length,
    };
    document.querySelectorAll('[data-count]').forEach((node) => {
      const key = node.dataset.count;
      if (counts[key] !== undefined) node.textContent = String(counts[key]);
    });
  }

  function runSearchFromLink(term) {
    state.q = term;
    state.mobileSearchOpen = true;
    if (searchInputEl) searchInputEl.value = term;
    syncSearchChrome();
    render();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function render() {
    if (!mainEl) return;
    syncThemeAndLang();
    syncSearchChrome();
    syncNavSelection();

    const frag = document.createDocumentFragment();
    const qRaw = state.q;
    const searching = Boolean(qRaw.trim()) && !state.printAll;

    if (state.printAll) {
      frag.append(
        renderHome(),
        renderResearch(),
        renderPublications(),
        renderTalks(),
        renderHonors(),
        renderService()
      );
    } else if (searching) {
      frag.appendChild(renderSearchView(qRaw));
    } else {
      switch (state.tab) {
        case 'research':
          frag.appendChild(renderResearch());
          break;
        case 'publications':
          frag.appendChild(renderPublications());
          break;
        case 'talks':
          frag.appendChild(renderTalks());
          break;
        case 'honors':
          frag.appendChild(renderHonors());
          break;
        case 'service':
          frag.appendChild(renderService());
          break;
        case 'home':
        default:
          frag.appendChild(renderHome());
          break;
      }
    }

    mainEl.replaceChildren(frag);
  }

  /* Bind events and boot */
  function init() {
    mainEl = document.getElementById('main-content');
    searchInputEl = document.getElementById('cv-search-input');
    searchClearEl = document.getElementById('search-clear-btn');
    searchKbdEl = document.getElementById('search-kbd');
    searchDrawerEl = document.getElementById('search-drawer');
    mobileSearchToggleEl = document.getElementById('mobile-search-toggle');
    chapterNavEl = document.getElementById('chapter-nav');
    chapterNavWrapEl = document.getElementById('chapter-nav-wrap');
    catFollowerEl = document.getElementById('cat-follower');

    searchIndex = buildSearchIndex();
    populateNavCounts();

    // Load persisted preferences
    try {
      const savedLang = localStorage.getItem('chw.lang');
      if (savedLang === 'zh' || savedLang === 'en') state.lang = savedLang;
      const savedTheme = localStorage.getItem('chw.theme');
      if (savedTheme === 'dark' || savedTheme === 'light') {
        state.theme = savedTheme;
        state.explicitTheme = true;
      }
    } catch (e) {}

    mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    if (!state.explicitTheme) {
      state.theme = mediaQuery.matches ? 'dark' : 'light';
    }
    const onMqChange = (e) => {
      if (!state.explicitTheme) {
        state.theme = e.matches ? 'dark' : 'light';
        syncThemeAndLang();
      }
    };
    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', onMqChange);
    }

    // Read initial route
    state.tab = readHashTab();

    // Brand button
    const brandBtn = document.getElementById('brand-home-btn');
    if (brandBtn) brandBtn.addEventListener('click', () => go('home'));

    // Chapter tabs
    document.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => go(btn.dataset.tab));
    });

    // Language & Theme toggles (desktop + mobile)
    document.querySelectorAll('[data-action="toggle-lang"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.lang = state.lang === 'zh' ? 'en' : 'zh';
        try {
          localStorage.setItem('chw.lang', state.lang);
        } catch (e) {}
        render();
        scrollActiveNavIntoView(false);
      });
    });

    document.querySelectorAll('[data-action="toggle-theme"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.theme = state.theme === 'dark' ? 'light' : 'dark';
        state.explicitTheme = true;
        try {
          localStorage.setItem('chw.theme', state.theme);
        } catch (e) {}
        syncThemeAndLang();
      });
    });

    // Print button
    const printBtn = document.getElementById('print-btn');
    if (printBtn) {
      printBtn.addEventListener('click', () => {
        state.printAll = true;
        render();
        window.setTimeout(() => window.print(), 80);
      });
    }

    window.addEventListener('beforeprint', () => {
      if (!state.printAll) {
        state.printAll = true;
        render();
      }
    });
    window.addEventListener('afterprint', () => {
      state.printAll = false;
      render();
      scrollActiveNavIntoView(false);
    });

    // Search input & drawer
    if (searchInputEl) {
      searchInputEl.addEventListener('input', (e) => {
        const nextQ = e.target.value;
        const nowSearching = Boolean(nextQ.trim());
        state.q = nextQ;
        render();
        if (nowSearching && !lastSearching) {
          window.scrollTo({ top: 0, behavior: 'instant' });
        }
        lastSearching = nowSearching;
      });
      searchInputEl.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          if (state.q) {
            clearSearchState();
            lastSearching = false;
            render();
            scrollActiveNavIntoView(false);
          } else if (state.mobileSearchOpen) {
            state.mobileSearchOpen = false;
            syncSearchChrome();
            searchInputEl.blur();
          }
        }
      });
    }

    if (searchClearEl) {
      searchClearEl.addEventListener('click', () => {
        clearSearchState();
        lastSearching = false;
        render();
        if (searchInputEl && window.innerWidth >= 1040) searchInputEl.focus();
        scrollActiveNavIntoView(false);
      });
    }

    if (mobileSearchToggleEl) {
      mobileSearchToggleEl.addEventListener('click', () => {
        state.mobileSearchOpen = !state.mobileSearchOpen;
        syncSearchChrome();
        if (state.mobileSearchOpen && searchInputEl) {
          window.requestAnimationFrame(() => searchInputEl.focus());
        }
      });
    }

    // Keyboard shortcut '/' to search
    window.addEventListener('keydown', (e) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (document.activeElement && document.activeElement.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (document.activeElement && document.activeElement.isContentEditable)) {
        return;
      }
      e.preventDefault();
      if (window.innerWidth < 1040) {
        state.mobileSearchOpen = true;
        syncSearchChrome();
      }
      if (searchInputEl) searchInputEl.focus();
    });

    // Hash / history navigation
    window.addEventListener('hashchange', () => {
      const nextTab = readHashTab();
      go(nextTab, { updateHistory: false });
    });

    window.addEventListener('popstate', () => {
      const nextTab = readHashTab();
      go(nextTab, { updateHistory: false });
    });

    // Nav scroll & resize fade masks
    if (chapterNavEl) {
      chapterNavEl.addEventListener('scroll', updateNavOverflowMasks, { passive: true });
    }
    window.addEventListener('resize', updateNavOverflowMasks, { passive: true });

    // Cat paw cursor follower (only active visually on fine pointers via CSS)
    window.addEventListener(
      'mousemove',
      (e) => {
        if (state.cat && catFollowerEl) {
          catFollowerEl.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
        }
      },
      { passive: true }
    );

    // Initial render
    render();
    scrollActiveNavIntoView(false);
    window.requestAnimationFrame(updateNavOverflowMasks);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
