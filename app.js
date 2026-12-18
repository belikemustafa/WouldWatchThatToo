/* ==========================================================================
   WOULD WATCH THAT — Mobile-First Interactive Application Controller
   Large Filter Sheets, AND/OR Toggles, Tap-Again Deselect, Swipe Hero & Auth
   ========================================================================== */

(() => {
  const CFG = window.WWT_CONFIG;
  const API = window.WWT_API;

  const SVG_LAUREL = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M7 4C3.5 7 3.5 14 8 19M17 4c3.5 3 3.5 10-1 15M8 19h8"/></svg>`;
  const SVG_LB_DOTS = `<svg viewBox="0 0 30 10" width="18" height="7" aria-hidden="true"><circle cx="5" cy="5" r="3.6" fill="#ff8000"/><circle cx="15" cy="5" r="3.6" fill="#00e054"/><circle cx="25" cy="5" r="3.6" fill="#40bcf4"/></svg>`;

  const state = {
    view: 'home',
    heroItems: [],
    heroIndex: 0,
    heroTimer: null,
    discoverPage: 1,
    discoverTotalPages: 1,
    discoverMode: 'filter',
    discoverSeq: 0,
    activeAbortController: null,
    currentResults: [],
    lastQuery: '',
    watchlistFilter: 'all',
    activeUser: localStorage.getItem(CFG.STORAGE_KEYS.ACTIVE_USER) || null,
    authMode: 'login',
    filters: createDefaultFilters()
  };

  function createDefaultFilters() {
    return {
      format: 'movie',
      genres: [],
      genreLogic: 'AND',
      minImdb: 0,
      minLetterboxd: 0,
      language: '',
      cast: [],
      castLogic: 'AND',
      directors: [],
      directorLogic: 'OR',
      studios: [],
      studioLogic: 'OR',
      era: 'all',
      yearFrom: '',
      yearTo: '',
      awards: 'all',
      maxRuntime: 240,
      providers: [],
      moods: [],
      moodLogic: 'OR',
      tier: 'all',
      certification: 'all',
      watchRegion: 'US',
      sort: 'popularity.desc'
    };
  }

  const $ = (id) => document.getElementById(id);

  const NON_TEXT_INPUT_TYPES = new Set([
    'checkbox', 'radio', 'range', 'button', 'submit', 'reset', 'file', 'color', 'hidden', 'image'
  ]);

  function isTextInput(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.isContentEditable) return true;
    const tag = el.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag === 'INPUT') {
      const type = (el.getAttribute('type') || 'text').toLowerCase();
      return !NON_TEXT_INPUT_TYPES.has(type);
    }
    return false;
  }

  function isTextInputActive() {
    return isTextInput(document.activeElement);
  }

  function safeFocus(el) {
    if (!el || typeof el.focus !== 'function') return;
    try {
      el.focus({ preventScroll: true });
    } catch {
      el.focus();
    }
  }

  function blurIfInside(container) {
    if (!container) return;
    const active = document.activeElement;
    if (active && container.contains(active) && typeof active.blur === 'function') {
      active.blur();
    }
  }

  function scrollWindowInstant(top) {
    const html = document.documentElement;
    const prev = html.style.scrollBehavior;
    html.style.scrollBehavior = 'auto';
    window.scrollTo(0, Math.max(0, top));
    html.style.scrollBehavior = prev;
  }

  function syncBodyOverlayLock() {
    const anyModal =
      !$('detailModal')?.classList.contains('hidden') ||
      !$('trailerModal')?.classList.contains('hidden') ||
      !$('authModal')?.classList.contains('hidden') ||
      !$('settingsDrawer')?.classList.contains('hidden');
    document.body.classList.toggle('modal-open', anyModal);
  }

  let kbSavedScrollY = null;
  let kbRestoreTimer = null;

  function cancelPendingScrollRestore() {
    clearTimeout(kbRestoreTimer);
    kbRestoreTimer = null;
    kbSavedScrollY = null;
  }

  function initMobileKeyboardStability() {
    const root = document.documentElement;
    let stableWidth = window.innerWidth;
    let stableHeight = window.innerHeight;

    const lockStableVh = () => {
      stableWidth = window.innerWidth;
      stableHeight = window.innerHeight;
      root.style.setProperty('--stable-vh', `${stableHeight * 0.01}px`);
    };

    const setKeyboardInset = (px) => {
      root.style.setProperty('--kb-inset', `${Math.max(0, Math.round(px))}px`);
    };

    lockStableVh();

    const onViewportWidthChange = () => {
      const currentWidth = window.innerWidth;
      if (Math.abs(currentWidth - stableWidth) > 1) {
        lockStableVh();
        if (!isTextInputActive()) setKeyboardInset(0);
      }
    };

    window.addEventListener('resize', onViewportWidthChange, { passive: true });
    window.addEventListener(
      'orientationchange',
      () => {
        setTimeout(() => {
          if (!isTextInputActive()) {
            lockStableVh();
            setKeyboardInset(0);
          }
        }, 250);
      },
      { passive: true }
    );

    const isMobileTouch = () =>
      isMobileViewport() || window.matchMedia('(pointer: coarse)').matches;

    const isInsideFixedOverlay = (el) =>
      Boolean(
        (isMobileViewport() && el?.closest('.filter-panel')) ||
          el?.closest('.modal-dialog') ||
          el?.closest('.settings-panel') ||
          (document.body.classList.contains('mobile-search-open') && el?.closest('.search-bar-section'))
      );

    document.addEventListener(
      'focusin',
      (e) => {
        if (!isTextInput(e.target) || !isMobileTouch()) return;
        clearTimeout(kbRestoreTimer);
        kbRestoreTimer = null;
        if (kbSavedScrollY === null) {
          kbSavedScrollY = window.scrollY;
        }
        document.body.classList.add('keyboard-open');

        if (isInsideFixedOverlay(e.target)) {
          const anchorY = kbSavedScrollY;
          const pinBackground = () => {
            if (kbSavedScrollY !== null && Math.abs(window.scrollY - anchorY) > 2) {
              scrollWindowInstant(anchorY);
            }
          };
          requestAnimationFrame(pinBackground);
          setTimeout(pinBackground, 80);
          setTimeout(pinBackground, 200);
        }
      },
      true
    );

    document.addEventListener(
      'focusout',
      (e) => {
        if (!isTextInput(e.target) || !isMobileTouch()) return;
        clearTimeout(kbRestoreTimer);
        kbRestoreTimer = setTimeout(() => {
          if (isTextInputActive()) return;
          document.body.classList.remove('keyboard-open');
          setKeyboardInset(0);
          if (kbSavedScrollY !== null) {
            const targetY = kbSavedScrollY;
            kbSavedScrollY = null;
            if (Math.abs(window.scrollY - targetY) > 2 || window.scrollX !== 0) {
              scrollWindowInstant(targetY);
            }
          }
        }, 120);
      },
      true
    );

    if (window.visualViewport) {
      const vv = window.visualViewport;
      const syncVisualViewport = () => {
        if (!isMobileTouch() || !isTextInputActive()) {
          setKeyboardInset(0);
          return;
        }
        const inset = stableHeight - vv.height - vv.offsetTop;
        setKeyboardInset(inset > 80 ? inset : 0);

        if (kbSavedScrollY !== null && isInsideFixedOverlay(document.activeElement)) {
          if (Math.abs(window.scrollY - kbSavedScrollY) > 2) {
            scrollWindowInstant(kbSavedScrollY);
          }
        }
      };

      vv.addEventListener('resize', syncVisualViewport, { passive: true });
      vv.addEventListener('scroll', syncVisualViewport, { passive: true });
    }
  }

  const RESERVED_USER_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  const TMDB_IMAGE_URL_RE = /^https:\/\/image\.tmdb\.org\/t\/p\/[A-Za-z0-9_/.%-]+$/;

  function sanitizeTmdbImageUrl(raw) {
    const val = String(raw || '').trim();
    return TMDB_IMAGE_URL_RE.test(val) ? val : '';
  }

  function sanitizeTmdbSrcSet(raw) {
    const val = String(raw || '').trim();
    if (!val) return '';
    return val
      .split(',')
      .map((entry) => entry.trim().split(/\s+/))
      .filter((parts) => parts.length === 2 && TMDB_IMAGE_URL_RE.test(parts[0]) && /^\d+[wx]$/.test(parts[1]))
      .map((parts) => `${parts[0]} ${parts[1]}`)
      .join(', ');
  }

  function readUsers() {
    const dict = Object.create(null);
    try {
      const parsed = JSON.parse(localStorage.getItem(CFG.STORAGE_KEYS.USERS) || '{}');
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return dict;
      for (const key of Object.keys(parsed)) {
        if (RESERVED_USER_KEYS.has(key)) continue;
        const val = parsed[key];
        if (val && typeof val === 'object' && !Array.isArray(val)) {
          dict[key] = val;
        }
      }
    } catch {
      return dict;
    }
    return dict;
  }

  /* ---------- Init ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    initMobileKeyboardStability();
    applySavedAppearance();
    renderSettingsControls();
    renderFilterControls();
    bindGlobalEvents();
    updateAuthUI();
    updateWatchlistBadge();

    if (!API.hasTmdbKey()) {
      $('apiSetupBanner').classList.remove('hidden');
      $('heroTrack').innerHTML = `
        <div class="hero-skeleton">
          <div style="text-align:center; padding: 2rem;">
            <p class="eyebrow">WOULD WATCH THAT</p>
            <h2 style="font-family: var(--font-display); margin: 0.4rem 0 1rem;">Connect Your TMDB API Key</h2>
            <button class="btn-accent" id="heroSetupKeyBtn">Open Studio Settings</button>
          </div>
        </div>`;
      $('heroSetupKeyBtn')?.addEventListener('click', openSettings);
    } else {
      loadHomeContent();
    }
  });

  /* ---------- Appearance ---------- */
  function applySavedAppearance() {
    const savedTheme = localStorage.getItem(CFG.STORAGE_KEYS.THEME);
    const savedAccent = localStorage.getItem(CFG.STORAGE_KEYS.ACCENT);
    const theme = CFG.THEMES.some((t) => t.id === savedTheme) ? savedTheme : 'abyssal-carbon';
    const accent = CFG.ACCENTS.some((a) => a.id === savedAccent) ? savedAccent : 'royal-gold';
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.setAttribute('data-accent', accent);
  }

  function renderSettingsControls() {
    const curTheme = document.documentElement.getAttribute('data-theme');
    const curAccent = document.documentElement.getAttribute('data-accent');

    $('themeSelectorGrid').innerHTML = CFG.THEMES.map(
      (t) => `
      <button type="button" class="swatch-btn ${t.id === curTheme ? 'active' : ''}" data-set-theme="${t.id}">
        <span class="swatch-dot" style="background:${t.swatch}"></span>
        <span>${t.name}</span>
      </button>`
    ).join('');

    $('accentSelectorGrid').innerHTML = CFG.ACCENTS.map(
      (a) => `
      <button type="button" class="swatch-btn ${a.id === curAccent ? 'active' : ''}" data-set-accent="${a.id}">
        <span class="swatch-dot" style="background:${a.swatch}"></span>
        <span>${a.name}</span>
      </button>`
    ).join('');

    $('tmdbKeyInput').value = localStorage.getItem(CFG.STORAGE_KEYS.TMDB_KEY) || '';
    $('geminiKeyInput').value = localStorage.getItem(CFG.STORAGE_KEYS.GEMINI_KEY) || '';
  }

  function openSettings() {
    closeMobileSearch();
    renderSettingsControls();
    $('settingsDrawer').classList.remove('hidden');
    syncBodyOverlayLock();
  }

  function closeSettings() {
    blurIfInside($('settingsDrawer'));
    $('settingsDrawer').classList.add('hidden');
    syncBodyOverlayLock();
  }

  /* ---------- Mobile Search Overlay (Hidden on phone until Search is pressed) ---------- */
  function isMobileViewport() {
    return window.matchMedia('(max-width: 768px)').matches;
  }

  function openMobileSearch() {
    closeAllPopovers();
    document.body.classList.add('mobile-search-open');
    $('mobileSearchBackdrop')?.classList.remove('hidden');
    document.querySelectorAll('.dock-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.mobileNav === 'search');
    });
    const input = $('conciergeInput');
    if (input) {
      safeFocus(input);
    }
  }

  function closeMobileSearch() {
    if (!document.body.classList.contains('mobile-search-open')) return;
    blurIfInside($('searchBarSection'));
    document.body.classList.remove('mobile-search-open');
    $('mobileSearchBackdrop')?.classList.add('hidden');
    document.querySelectorAll('.dock-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.mobileNav === state.view);
    });
  }

  /* ---------- Navigation (Desktop + Mobile Dock) ---------- */
  function switchView(viewName, { skipAutoDiscover = false } = {}) {
    state.view = viewName;
    cancelPendingScrollRestore();
    closeAllPopovers();
    closeMobileSearch();
    document.querySelectorAll('.view-section').forEach((el) => el.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === viewName));
    document.querySelectorAll('.dock-btn').forEach((b) => b.classList.toggle('active', b.dataset.mobileNav === viewName));
    $(`${viewName}View`)?.classList.add('active');

    if (viewName === 'discover' && !skipAutoDiscover && !state.currentResults.length && API.hasTmdbKey()) {
      runDiscover(1, false);
    }
    if (viewName === 'watchlist') renderWatchlistView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ---------- Popover / Mobile Bottom Sheet Controls ---------- */
  function closeAllPopovers(exceptBox = null) {
    let anyOpen = false;
    document.querySelectorAll('.filter-popover').forEach((box) => {
      if (box === exceptBox) {
        anyOpen = true;
        return;
      }
      const closingPanel = box.querySelector('.filter-panel');
      blurIfInside(closingPanel);
      box.classList.remove('open');
      closingPanel?.classList.add('hidden');
      box.querySelector('.filter-trigger')?.setAttribute('aria-expanded', 'false');
    });

    const isMobile = isMobileViewport();
    $('sheetBackdrop').classList.toggle('hidden', !(anyOpen && isMobile));
    document.body.classList.toggle('sheet-open', anyOpen && isMobile);
  }

  /* ---------- Home: Swipeable Hero & Whole-Tile Collections ---------- */
  function createSkeletonCards(count = 6) {
    return Array.from({ length: count }, () => `<div class="skeleton-card shimmer"></div>`).join('');
  }

  function syncShelfArrows(row) {
    if (!row) return;
    const block = row.closest('.collection-block');
    if (!block) return;
    const prevBtn = block.querySelector('[data-shelf-scroll="-1"]');
    const nextBtn = block.querySelector('[data-shelf-scroll="1"]');
    const maxScroll = Math.max(0, row.scrollWidth - row.clientWidth);
    if (prevBtn) prevBtn.disabled = row.scrollLeft <= 4;
    if (nextBtn) nextBtn.disabled = maxScroll <= 4 || row.scrollLeft >= maxScroll - 4;
  }

  async function loadHomeContent() {
    const container = $('collectionsContainer');
    container.innerHTML = CFG.COLLECTIONS.map(
      (col) => `
      <div class="collection-block" id="col-${col.id}">
        <div class="collection-head">
          <div>
            <p class="eyebrow">${col.eyebrow}</p>
            <h2 class="collection-title">${col.title}</h2>
          </div>
          <div class="shelf-nav-group">
            <button type="button" class="shelf-arrow" data-shelf-scroll="-1" data-shelf-target="col-row-${col.id}" aria-label="Previous ${escapeHtml(col.title)} page" disabled>
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>
            </button>
            <button type="button" class="shelf-arrow" data-shelf-scroll="1" data-shelf-target="col-row-${col.id}" aria-label="Next ${escapeHtml(col.title)} page">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
            </button>
          </div>
        </div>
        <div class="collection-row" id="col-row-${col.id}">${createSkeletonCards(6)}</div>
      </div>`
    ).join('');

    try {
      state.heroItems = await API.fetchHeroSpotlight();
      state.heroIndex = 0;
      renderHeroSlide();
      startHeroAutoRotate();
    } catch (err) {
      $('heroTrack').innerHTML = `
        <div class="hero-skeleton" style="padding:1.5rem;text-align:center;">
          <div>
            <p style="margin:0 0 0.5rem;color:var(--text-primary);">Could not reach TMDB (${escapeHtml(err.message)}).</p>
            <p class="helper-note">If your network blocks api.themoviedb.org, try 1.1.1.1 DNS or another connection.</p>
          </div>
        </div>`;
    }

    CFG.COLLECTIONS.forEach((col, colIdx) => {
      API.fetchCollection(col)
        .then((items) => {
          const row = $(`col-row-${col.id}`);
          if (!row) return;
          row.innerHTML = items.length
            ? items.map((item, idx) => createCardHTML(item, { eager: colIdx === 0 && idx < 6, index: idx })).join('')
            : `<div class="empty-state" style="min-width:260px;">No titles available for ${escapeHtml(col.title)}.</div>`;
          attachPosterListeners(row);
          syncShelfArrows(row);
          row.addEventListener('scroll', () => syncShelfArrows(row), { passive: true });
        })
        .catch(() => {
          const row = $(`col-row-${col.id}`);
          if (row) row.innerHTML = `<div class="empty-state" style="min-width:260px;">Unable to reach TMDB for ${escapeHtml(col.title)}.</div>`;
        });
    });
  }

  function preloadNextHeroBackdrop() {
    if (state.heroItems.length < 2) return;
    const nextItem = state.heroItems[(state.heroIndex + 1) % state.heroItems.length];
    const safeUrl = sanitizeTmdbImageUrl(nextItem?.backdropUrl);
    if (safeUrl) {
      const img = new Image();
      img.decoding = 'async';
      img.src = safeUrl;
    }
  }

  function renderHeroSlide() {
    if (!state.heroItems.length) return;
    const item = state.heroItems[state.heroIndex];
    const saved = isInWatchlist(item.media_type, item.id);
    const safeBackdrop = sanitizeTmdbImageUrl(item.backdropUrl);
    const safeMediaType = escapeHtml(item.media_type);
    const safeId = escapeHtml(item.id);

    $('heroTrack').innerHTML = `
      <div class="hero-slide">
        ${safeBackdrop ? `<div class="hero-backdrop-art" style="background-image:url('${escapeHtml(safeBackdrop)}')"></div>` : ''}
        <div class="hero-content">
          <div class="hero-badges">
            <span class="award-badge">${item.media_type === 'tv' ? 'SERIES' : 'FEATURE FILM'} · ${escapeHtml(item.displayYear)}</span>
            ${item.hasImdb ? `<span class="rating-pill rating-imdb">IMDb ${escapeHtml(item.imdbScore)}</span>` : ''}
            ${item.hasLetterboxd ? `<span class="rating-pill rating-lb">${SVG_LB_DOTS} ${escapeHtml(item.letterboxdScore)}★</span>` : ''}
            ${item.awardBadge ? `<span class="award-badge">${SVG_LAUREL} ${escapeHtml(item.awardBadge)}</span>` : ''}
          </div>
          <h1 class="hero-title">${escapeHtml(item.displayTitle)}</h1>
          <p class="hero-overview">${escapeHtml(item.overview || 'Explore cast, verified ratings, and trailers.')}</p>
          <div class="hero-cta-row">
            <button class="btn-accent" data-action="hero-trailer" data-type="${safeMediaType}" data-id="${safeId}">▶ Trailer</button>
            <button class="btn-outline" data-action="open-detail" data-type="${safeMediaType}" data-id="${safeId}">Dossier</button>
            <button class="btn-outline" data-action="toggle-watchlist" data-type="${safeMediaType}" data-id="${safeId}">
              ${saved ? '✓ Saved' : '+ Watchlist'}
            </button>
          </div>
        </div>
      </div>`;

    $('heroDots').innerHTML = state.heroItems
      .map((_, i) => `<button class="hero-dot ${i === state.heroIndex ? 'active' : ''}" data-hero-dot="${i}" aria-label="Slide ${i + 1}"></button>`)
      .join('');

    const bar = $('heroProgressBar');
    bar.classList.remove('running');
    void bar.offsetWidth;
    bar.classList.add('running');
    preloadNextHeroBackdrop();
  }

  function stepHero(delta) {
    if (!state.heroItems.length) return;
    state.heroIndex = (state.heroIndex + delta + state.heroItems.length) % state.heroItems.length;
    renderHeroSlide();
    startHeroAutoRotate();
  }

  function startHeroAutoRotate() {
    clearInterval(state.heroTimer);
    state.heroTimer = setInterval(() => {
      if (state.view !== 'home' || !state.heroItems.length) return;
      state.heroIndex = (state.heroIndex + 1) % state.heroItems.length;
      renderHeroSlide();
    }, 7500);
  }

  /* ---------- Filter Controls, Quick Presets & Tap-Again Deselect ---------- */
  function renderFilterControls() {
    $('genrePills').innerHTML = CFG.GENRES.map(
      (g) => `<button type="button" class="chip" data-genre="${g.id}">${escapeHtml(g.name)}</button>`
    ).join('');

    $('languageSelect').innerHTML = CFG.LANGUAGES.map(
      (l) => `<option value="${l.code}">${escapeHtml(l.name)}</option>`
    ).join('');

    $('castPresets').innerHTML = CFG.CAST_PRESETS.map(
      (p) => `<button type="button" class="chip" data-cast-preset="${p.id}" data-person-name="${escapeHtml(p.name)}">${escapeHtml(p.name)}</button>`
    ).join('');

    $('directorPresets').innerHTML = CFG.DIRECTOR_PRESETS.map(
      (p) => `<button type="button" class="chip" data-director-preset="${p.id}" data-person-name="${escapeHtml(p.name)}">${escapeHtml(p.name)}</button>`
    ).join('');

    $('studioPresets').innerHTML = CFG.STUDIO_PRESETS.map(
      (s) => `<button type="button" class="chip" data-studio-preset="${s.id}" data-studio-name="${escapeHtml(s.name)}" data-network="${Boolean(s.isNetwork)}">${escapeHtml(s.name)}</button>`
    ).join('');

    $('eraPresets').innerHTML = CFG.ERAS.map(
      (e) => `<button type="button" class="chip ${e.id === 'all' ? 'active' : ''}" data-era="${e.id}">${escapeHtml(e.label)}</button>`
    ).join('');

    $('awardsPills').innerHTML = CFG.AWARDS_PRESETS.map(
      (a) => `<button type="button" class="chip ${a.id === 'all' ? 'active' : ''}" data-award="${a.id}">${escapeHtml(a.label)}</button>`
    ).join('');

    $('streamingPills').innerHTML = CFG.STREAMING_PROVIDERS.map(
      (p) => `<button type="button" class="chip" data-provider="${p.id}">${escapeHtml(p.name)}</button>`
    ).join('');

    $('moodPills').innerHTML = CFG.MOODS.map(
      (m) => `<button type="button" class="chip" data-mood="${escapeHtml(m.id)}">${escapeHtml(m.name)}</button>`
    ).join('');

    $('tierPills').innerHTML = CFG.DISCOVERY_TIERS.map(
      (t) => `<button type="button" class="chip ${t.id === 'all' ? 'active' : ''}" data-tier="${escapeHtml(t.id)}">${escapeHtml(t.label)}</button>`
    ).join('');

    $('certPills').innerHTML = CFG.CERTIFICATIONS.map(
      (c) => `<button type="button" class="chip ${c.id === 'all' ? 'active' : ''}" data-cert="${escapeHtml(c.id)}">${escapeHtml(c.label)}</button>`
    ).join('');

    $('regionSelect').innerHTML = CFG.WATCH_REGIONS.map(
      (r) => `<option value="${r.code}">${escapeHtml(r.name)} (${r.code})</option>`
    ).join('');

    syncFilterBadges();
  }

  // Unified toggle for Cast, Directors, Studios (tap once to select, tap again to deselect)
  function toggleEntityFilter(type, entity) {
    const list =
      type === 'cast' ? state.filters.cast : type === 'director' ? state.filters.directors : state.filters.studios;
    const idx = list.findIndex((item) => Number(item.id) === Number(entity.id));
    let added = false;

    if (idx >= 0) {
      list.splice(idx, 1);
    } else {
      list.push(entity);
      added = true;
    }

    syncEntityUI(type);
    syncFilterBadges();
    return added;
  }

  function syncEntityUI(type) {
    if (type === 'cast') {
      renderSelectedTags('selectedCastTags', state.filters.cast, 'cast');
      $('castPresets').querySelectorAll('[data-cast-preset]').forEach((btn) => {
        const active = state.filters.cast.some((p) => Number(p.id) === Number(btn.dataset.castPreset));
        btn.classList.toggle('active', active);
        btn.textContent = `${active ? '✓ ' : ''}${btn.dataset.personName}`;
      });
    } else if (type === 'director') {
      renderSelectedTags('selectedDirectorTags', state.filters.directors, 'director');
      $('directorPresets').querySelectorAll('[data-director-preset]').forEach((btn) => {
        const active = state.filters.directors.some((p) => Number(p.id) === Number(btn.dataset.directorPreset));
        btn.classList.toggle('active', active);
        btn.textContent = `${active ? '✓ ' : ''}${btn.dataset.personName}`;
      });
    } else if (type === 'studio') {
      renderSelectedTags('selectedStudioTags', state.filters.studios, 'studio');
      $('studioPresets').querySelectorAll('[data-studio-preset]').forEach((btn) => {
        const active = state.filters.studios.some((s) => Number(s.id) === Number(btn.dataset.studioPreset));
        btn.classList.toggle('active', active);
        btn.textContent = `${active ? '✓ ' : ''}${btn.dataset.studioName}`;
      });
    }
  }

  function renderSelectedTags(containerId, items, type) {
    $(containerId).innerHTML = items
      .map(
        (item) => `
      <button type="button" class="tag-removable" data-remove-tag="${type}" data-tag-id="${item.id}" title="Tap to deselect ${escapeHtml(item.name)}">
        <span>✓ ${escapeHtml(item.name)}</span>
        <span aria-hidden="true">×</span>
      </button>`
      )
      .join('');
  }

  const FORMAT_LABELS = {
    movie: 'Movies',
    tv: 'TV Series',
    miniseries: 'Miniseries',
    anime: 'Anime',
    documentary: 'Documentary'
  };

  function syncFilterBadges() {
    const f = state.filters;
    const fmtLabel = Object.hasOwn(FORMAT_LABELS, f.format) ? FORMAT_LABELS[f.format] : 'Movies';
    const langLabel = f.language ? f.language.toUpperCase() : 'Any';
    $('badge-format').textContent = `${fmtLabel} · ${langLabel}`;

    const gNames = f.genres.map((id) => CFG.GENRES.find((g) => g.id === id)?.name).filter(Boolean);
    $('badge-genre').textContent = gNames.length
      ? `${gNames.slice(0, 2).join(f.genreLogic === 'OR' ? ' / ' : ' + ')}${gNames.length > 2 ? ` +${gNames.length - 2}` : ''}`
      : 'Any';

    $('badge-imdb').textContent = f.minImdb > 0 ? `${f.minImdb.toFixed(1)}+ / 10` : 'Any';
    $('badge-letterboxd').textContent = f.minLetterboxd > 0 ? `${f.minLetterboxd.toFixed(1)}★+` : 'Any';

    $('badge-cast').textContent = f.cast.length
      ? f.cast.map((c) => c.name.split(' ').slice(-1)[0]).join(f.castLogic === 'OR' ? ' / ' : ' & ')
      : 'Any';

    $('badge-director').textContent = f.directors.length
      ? f.directors.map((d) => d.name.split(' ').slice(-1)[0]).join(f.directorLogic === 'OR' ? ' / ' : ' & ')
      : 'Any';

    $('badge-studio').textContent = f.studios.length
      ? f.studios.map((s) => s.name).join(f.studioLogic === 'OR' ? ' / ' : ' & ')
      : 'Any';

    $('badge-era').textContent = f.yearFrom || f.yearTo ? `${f.yearFrom || '…'}–${f.yearTo || '…'}` : 'All Eras';
    $('badge-awards').textContent = CFG.AWARDS_PRESETS.find((a) => a.id === f.awards)?.label || 'All Titles';

    const rtParts = [];
    if (f.maxRuntime < 240) rtParts.push(`≤${f.maxRuntime}m`);
    if (f.providers.length) rtParts.push(`${f.providers.length} stream`);
    $('badge-runtime').textContent = rtParts.length ? rtParts.join(' · ') : 'Any';

    const mNames = f.moods.map((id) => CFG.MOODS.find((m) => m.id === id)?.name).filter(Boolean);
    $('badge-mood').textContent = mNames.length
      ? `${mNames.slice(0, 2).join(f.moodLogic === 'OR' ? ' / ' : ' + ')}${mNames.length > 2 ? ` +${mNames.length - 2}` : ''}`
      : 'Any';

    const audParts = [];
    if (f.tier !== 'all') audParts.push(CFG.DISCOVERY_TIERS.find((t) => t.id === f.tier)?.label || f.tier);
    if (f.certification !== 'all') audParts.push(f.certification);
    audParts.push(f.watchRegion || 'US');
    $('badge-audience').textContent = audParts.length === 1 ? `All · ${f.watchRegion || 'US'}` : audParts.join(' · ');

    setPopoverActive('format', f.format !== 'movie' || Boolean(f.language));
    setPopoverActive('genre', f.genres.length > 0);
    setPopoverActive('imdb', f.minImdb > 0);
    setPopoverActive('letterboxd', f.minLetterboxd > 0);
    setPopoverActive('cast', f.cast.length > 0);
    setPopoverActive('director', f.directors.length > 0);
    setPopoverActive('studio', f.studios.length > 0);
    setPopoverActive('era', Boolean(f.yearFrom || f.yearTo));
    setPopoverActive('awards', f.awards !== 'all');
    setPopoverActive('runtime', f.maxRuntime < 240 || f.providers.length > 0);
    setPopoverActive('mood', f.moods.length > 0);
    setPopoverActive('audience', f.tier !== 'all' || f.certification !== 'all' || (f.watchRegion && f.watchRegion !== 'US'));

    renderActiveFilterStrip();
  }

  function setPopoverActive(boxKey, isActive) {
    document.querySelector(`[data-filter-box="${boxKey}"]`)?.classList.toggle('has-value', isActive);
  }

  function renderActiveFilterStrip() {
    const f = state.filters;
    const chips = [];
    if (f.format !== 'movie') chips.push({ type: 'format', id: '', label: Object.hasOwn(FORMAT_LABELS, f.format) ? FORMAT_LABELS[f.format] : f.format });
    if (f.language) chips.push({ type: 'language', id: '', label: `Lang: ${f.language.toUpperCase()}` });
    if (f.minImdb > 0) chips.push({ type: 'imdb', id: '', label: `IMDb ≥ ${f.minImdb.toFixed(1)}` });
    if (f.minLetterboxd > 0) chips.push({ type: 'letterboxd', id: '', label: `Letterboxd ≥ ${f.minLetterboxd.toFixed(1)}★` });
    f.genres.forEach((id) => {
      const g = CFG.GENRES.find((x) => x.id === id);
      if (g) chips.push({ type: 'genre', id, label: g.name });
    });
    f.moods.forEach((id) => {
      const m = CFG.MOODS.find((x) => x.id === id);
      if (m) chips.push({ type: 'mood', id, label: m.name });
    });
    f.cast.forEach((p) => chips.push({ type: 'cast', id: p.id, label: p.name }));
    f.directors.forEach((p) => chips.push({ type: 'director', id: p.id, label: `Dir: ${p.name}` }));
    f.studios.forEach((s) => chips.push({ type: 'studio', id: s.id, label: s.name }));
    if (f.yearFrom || f.yearTo) chips.push({ type: 'era', id: '', label: `${f.yearFrom || '…'}–${f.yearTo || '…'}` });
    if (f.awards !== 'all') chips.push({ type: 'awards', id: '', label: CFG.AWARDS_PRESETS.find((a) => a.id === f.awards)?.label || f.awards });
    if (f.maxRuntime < 240) chips.push({ type: 'runtime', id: '', label: `Under ${f.maxRuntime}m` });
    f.providers.forEach((id) => {
      const p = CFG.STREAMING_PROVIDERS.find((x) => x.id === id);
      if (p) chips.push({ type: 'provider', id, label: p.name });
    });
    if (f.tier !== 'all') chips.push({ type: 'tier', id: '', label: CFG.DISCOVERY_TIERS.find((t) => t.id === f.tier)?.label || f.tier });
    if (f.certification !== 'all') chips.push({ type: 'cert', id: '', label: `Rated ${f.certification}` });
    if (f.watchRegion && f.watchRegion !== 'US') chips.push({ type: 'region', id: '', label: `Region: ${f.watchRegion}` });

    const strip = $('activeFiltersStrip');
    if (!chips.length) {
      strip.classList.add('hidden');
      strip.innerHTML = '';
      return;
    }
    strip.classList.remove('hidden');
    strip.innerHTML = chips
      .map(
        (c) => `
      <button type="button" class="tag-removable" data-strip-remove="${c.type}" data-strip-id="${escapeHtml(c.id)}">
        <span>${escapeHtml(c.label)}</span>
        <span aria-hidden="true">×</span>
      </button>`
      )
      .join('');
  }

  /* ---------- Discovery, Search & Universal Sorter ---------- */
  function syncSorterUI(sortVal) {
    state.filters.sort = sortVal;
    $('sortSelect').value = sortVal;
    document.querySelectorAll('.sort-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.sortVal === sortVal);
    });
  }

  function renderDiscoverGrid(items, append = false, metaPrefix = '') {
    const grid = $('discoverGrid');
    const isRatingSort = ['imdb.desc', 'imdb.asc', 'letterboxd.desc', 'letterboxd.asc'].includes(state.filters.sort);
    const keepUnrated = state.discoverMode !== 'filter';

    if (!append) state.currentResults = items;
    else {
      const seen = new Set(state.currentResults.map((x) => `${x.media_type}_${x.id}`));
      items.forEach((it) => {
        const key = `${it.media_type}_${it.id}`;
        if (!seen.has(key)) {
          seen.add(key);
          state.currentResults.push(it);
        }
      });
    }

    const displayList = API.sortAndSanitize(state.currentResults, state.filters.sort, keepUnrated);
    const ratedNote = isRatingSort && !keepUnrated ? ' · unrated titles hidden' : '';
    $('resultsMeta').textContent = `${metaPrefix}${displayList.length} title${displayList.length === 1 ? '' : 's'}${ratedNote}`;

    if (!displayList.length) {
      grid.innerHTML = `<div class="empty-state">No titles match that exact combination. Try switching an <strong>AND</strong> filter to <strong>OR</strong>, or tap an active chip above to remove it.</div>`;
      return;
    }

    grid.innerHTML = displayList
      .map((item, idx) => createCardHTML(item, { eager: !append && idx < 6, index: idx }))
      .join('');
    attachPosterListeners(grid);
  }

  async function runDiscover(page = 1, append = false) {
    if (!API.hasTmdbKey()) {
      openSettings();
      return;
    }

    closeAllPopovers();
    if (state.activeAbortController) state.activeAbortController.abort();
    const controller = new AbortController();
    state.activeAbortController = controller;
    const seq = ++state.discoverSeq;

    state.discoverMode = 'filter';
    state.discoverPage = page;
    if (!append) $('discoverGrid').innerHTML = createSkeletonCards(8);

    try {
      const data = await API.discoverWithFilters(state.filters, page, controller.signal);
      if (seq !== state.discoverSeq) return;
      state.discoverTotalPages = data.total_pages;
      renderDiscoverGrid(data.results, append, 'Showing ');
      $('paginationBar').classList.toggle('hidden', !data.results.length || page >= state.discoverTotalPages);
    } catch (err) {
      if (err?.name === 'AbortError' || seq !== state.discoverSeq) return;
      $('discoverGrid').innerHTML = `<div class="empty-state">Unable to load catalog (${escapeHtml(err.message)}).</div>`;
    }
  }

  async function runConciergeSearch(query, useAI = false) {
    const clean = query.trim();
    if (!clean) return;
    if (!API.hasTmdbKey()) {
      openSettings();
      return;
    }

    closeMobileSearch();
    switchView('discover', { skipAutoDiscover: true });

    if (state.activeAbortController) state.activeAbortController.abort();
    const controller = new AbortController();
    state.activeAbortController = controller;
    const seq = ++state.discoverSeq;

    state.lastQuery = clean;
    $('paginationBar').classList.add('hidden');

    if (useAI && !API.getGeminiKey()) {
      showToast('Add a Gemini API Key in Settings for AI Search. Using TMDB Search.');
      useAI = false;
    }

    $('discoverGrid').innerHTML = createSkeletonCards(8);
    $('resultsMeta').textContent = useAI ? '✦ Consulting Gemini Search Grounding…' : `Searching “${clean}”…`;

    try {
      let results = [];
      let prefix = `Search “${clean}” — `;
      if (useAI) {
        state.discoverMode = 'ai';
        results = (await API.aiNaturalLanguageDiscover(clean)) || [];
        if (seq !== state.discoverSeq) return;
        prefix = `✦ AI Grounded “${clean}” — `;
      }
      if (!useAI || !results.length) {
        state.discoverMode = 'search';
        const data = await API.searchMulti(clean, 1, controller.signal);
        if (seq !== state.discoverSeq) return;
        results = data.results;
      }
      renderDiscoverGrid(results, false, prefix);
    } catch (err) {
      if (err?.name === 'AbortError' || seq !== state.discoverSeq) return;
      $('discoverGrid').innerHTML = `<div class="empty-state">Search failed: ${escapeHtml(err.message)}</div>`;
    }
  }

  function handleSortChange(newSort) {
    syncSorterUI(newSort);
    if (state.discoverMode === 'filter' && API.hasTmdbKey()) {
      runDiscover(1, false);
    } else if (state.currentResults.length) {
      const prefix = state.discoverMode === 'ai' ? `✦ AI Grounded “${state.lastQuery}” — ` : `Search “${state.lastQuery}” — `;
      renderDiscoverGrid(state.currentResults, false, prefix);
    }
  }

  /* ---------- Crisp Poster Loader & Media Card ---------- */
  function attachPosterListeners(rootEl) {
    if (!rootEl) return;
    rootEl.querySelectorAll('img[data-poster-img]').forEach((img) => {
      if (img.dataset.boundPoster === '1') return;
      img.dataset.boundPoster = '1';

      const markLoaded = () => img.classList.add('is-loaded');

      if (img.complete && img.naturalWidth > 0) {
        markLoaded();
        return;
      }

      img.addEventListener('load', markLoaded, { once: true });
      img.addEventListener('error', () => {
        const fallback = sanitizeTmdbImageUrl(img.dataset.fallbackSrc);
        if (fallback && img.dataset.fallbackTried !== '1') {
          img.dataset.fallbackTried = '1';
          img.removeAttribute('srcset');
          img.src = fallback;
          return;
        }
        const placeholder = document.createElement('div');
        placeholder.className = img.classList.contains('detail-poster')
          ? 'poster-placeholder detail-poster'
          : 'poster-placeholder';
        placeholder.textContent = img.dataset.fallbackTitle || img.alt || 'Untitled';
        img.replaceWith(placeholder);
      });
    });
  }

  function createCardHTML(item, { eager = false, index = 0 } = {}) {
    const saved = isInWatchlist(item.media_type, item.id);
    const metaData = encodeURIComponent(
      JSON.stringify({
        id: item.id,
        media_type: item.media_type,
        displayTitle: item.displayTitle,
        displayYear: item.displayYear,
        posterUrl: item.posterUrl,
        posterFallbackUrl: item.posterFallbackUrl || '',
        posterSrcSet: item.posterSrcSet || '',
        imdbScore: item.imdbScore,
        letterboxdScore: item.letterboxdScore,
        hasImdb: item.hasImdb,
        hasLetterboxd: item.hasLetterboxd,
        awardBadge: item.awardBadge
      })
    );

    const safeTitle = escapeHtml(item.displayTitle);
    const safePoster = sanitizeTmdbImageUrl(item.posterUrl);
    const safeFallback = sanitizeTmdbImageUrl(item.posterFallbackUrl);
    const safeSrcSet = sanitizeTmdbSrcSet(item.posterSrcSet);
    const safeMediaType = escapeHtml(item.media_type);
    const safeId = escapeHtml(item.id);
    const posterMarkup = safePoster
      ? `<img
            data-poster-img="1"
            src="${escapeHtml(safePoster)}"
            ${safeSrcSet ? `srcset="${escapeHtml(safeSrcSet)}" sizes="(max-width: 560px) 46vw, (max-width: 960px) 28vw, 240px"` : ''}
            ${safeFallback ? `data-fallback-src="${escapeHtml(safeFallback)}"` : ''}
            data-fallback-title="${safeTitle}"
            alt="${safeTitle}"
            loading="${eager ? 'eager' : 'lazy'}"
            fetchpriority="${eager ? 'high' : 'auto'}"
            decoding="async"
          />`
      : `<div class="poster-placeholder">${safeTitle}</div>`;

    return `
      <article class="media-card" style="--i:${Math.min(index, 12)}" data-action="open-detail" data-type="${safeMediaType}" data-id="${safeId}">
        <div class="poster-wrap">
          ${posterMarkup}
          <div class="card-hover-veil" aria-hidden="true">
            <span class="card-inspect-pill">Dossier</span>
          </div>
          ${item.awardBadge ? `<span class="card-laurel">${SVG_LAUREL} PRESTIGE</span>` : ''}
          <button
            type="button"
            class="card-wl-btn ${saved ? 'saved' : ''}"
            data-action="card-watchlist"
            data-payload="${metaData}"
            aria-label="Toggle Watchlist"
          >${saved ? '✓' : '+'}</button>
        </div>
        <div class="card-body">
          <h3 class="card-title">${safeTitle}</h3>
          <div class="card-sub">${escapeHtml(item.displayYear)} · ${item.media_type === 'tv' ? 'Series' : 'Film'}</div>
          ${item.aiReason ? `<div class="card-sub" style="color:var(--accent);">${escapeHtml(item.aiReason)}</div>` : ''}
          <div class="ratings-strip">
            ${item.hasImdb ? `<span class="rating-pill rating-imdb">IMDb ${escapeHtml(item.imdbScore)}</span>` : ''}
            ${item.hasLetterboxd ? `<span class="rating-pill rating-lb">${SVG_LB_DOTS} ${escapeHtml(item.letterboxdScore)}</span>` : ''}
            ${!item.hasImdb && !item.hasLetterboxd ? `<span class="rating-pill rating-unrated">Unrated</span>` : ''}
          </div>
        </div>
      </article>`;
  }

  /* ---------- Detail Modal & Screening Room ---------- */
  function closeDetailModal() {
    blurIfInside($('detailModal'));
    $('detailModal').classList.add('hidden');
    syncBodyOverlayLock();
  }

  async function openDetailModal(mediaType, id) {
    const modal = $('detailModal');
    const body = $('detailModalBody');
    modal.classList.remove('hidden');
    syncBodyOverlayLock();
    body.innerHTML = `<div class="empty-state" style="border:none;">Retrieving dossier…</div>`;

    try {
      const d = await API.fetchDetails(mediaType, id);
      const saved = isInWatchlist(mediaType, d.id);
      const directors =
        mediaType === 'tv'
          ? (d.created_by || []).map((p) => p.name).join(', ')
          : (d.credits?.crew || []).filter((c) => c.job === 'Director').map((c) => c.name).slice(0, 3).join(', ');
      const topCast = (d.credits?.cast || []).slice(0, 5).map((c) => c.name).join(', ');
      const runtime =
        mediaType === 'tv'
          ? `${d.number_of_seasons || 1} Season${d.number_of_seasons > 1 ? 's' : ''}`
          : d.runtime
          ? `${Math.floor(d.runtime / 60)}h ${d.runtime % 60}m`
          : '—';
      const genres = (d.genres || []).map((g) => g.name).join(' · ');
      const videos = API.extractYouTubeVideos(d);
      const safeTitle = escapeHtml(d.displayTitle);
      const bannerArt = d.backdropUrl || d.posterUrl || '';
      const safeDetailPoster = sanitizeTmdbImageUrl(d.posterUrl);
      const safeDetailFallback = sanitizeTmdbImageUrl(d.posterFallbackUrl);
      const detailPosterMarkup = safeDetailPoster
        ? `<img
            class="detail-poster"
            data-poster-img="1"
            src="${escapeHtml(safeDetailPoster)}"
            ${safeDetailFallback ? `data-fallback-src="${escapeHtml(safeDetailFallback)}"` : ''}
            data-fallback-title="${safeTitle}"
            alt="${safeTitle}"
            decoding="async"
          />`
        : `<div class="poster-placeholder detail-poster">${safeTitle}</div>`;

      const safeBannerArt = sanitizeTmdbImageUrl(bannerArt);
      const safeImdbId =
        typeof d.external_ids?.imdb_id === 'string' && /^tt\d{5,12}$/.test(d.external_ids.imdb_id)
          ? d.external_ids.imdb_id
          : '';

      body.innerHTML = `
        <div class="detail-banner" ${safeBannerArt ? `style="background-image:url('${escapeHtml(safeBannerArt)}')"` : ''}></div>
        <div class="detail-content">
          ${detailPosterMarkup}
          <div>
            <p class="eyebrow">${mediaType === 'tv' ? 'TELEVISION SERIES' : 'FEATURE FILM'} · ${escapeHtml(d.displayYear)} · ${escapeHtml(runtime)}</p>
            <h2 class="detail-title" id="detailTitle">${safeTitle}</h2>
            <div class="detail-meta-line">${escapeHtml(genres || 'Cinema')}</div>

            <div class="detail-badges-row">
              ${d.hasImdb ? `<span class="rating-pill rating-imdb" id="detailImdbPill">IMDb ${escapeHtml(d.imdbScore)}/10</span>` : ''}
              ${d.hasLetterboxd ? `<span class="rating-pill rating-lb" id="detailLbPill">${SVG_LB_DOTS} ${escapeHtml(d.letterboxdScore)}/5</span>` : ''}
              ${
                d.awardBadge
                  ? `<span class="award-badge" id="detailAwardBadge">${SVG_LAUREL} ${escapeHtml(d.awardBadge)}</span>`
                  : '<span class="award-badge hidden" id="detailAwardBadge"></span>'
              }
            </div>

            <p class="detail-overview">${escapeHtml(d.overview || 'No synopsis available.')}</p>

            <div class="detail-credits">
              <div><strong>${mediaType === 'tv' ? 'Creators' : 'Director'}</strong>${escapeHtml(directors || '—')}</div>
              <div><strong>Starring</strong>${escapeHtml(topCast || '—')}</div>
            </div>

            <div class="detail-actions">
              ${
                videos.length
                  ? `<button class="btn-accent" id="detailPlayTrailerBtn">▶ Play Trailer</button>`
                  : `<a class="btn-outline" target="_blank" rel="noopener noreferrer" href="https://www.youtube.com/results?search_query=${encodeURIComponent(d.displayTitle + ' ' + d.displayYear + ' official trailer')}">Find Trailer ↗</a>`
              }
              <button class="btn-outline" id="detailWatchlistBtn">${saved ? '✓ In Watchlist' : '+ Watchlist'}</button>
              ${
                safeImdbId
                  ? `<a class="btn-ghost" target="_blank" rel="noopener noreferrer" href="https://www.imdb.com/title/${encodeURIComponent(safeImdbId)}/">IMDb ↗</a>`
                  : ''
              }
              <a class="btn-ghost" target="_blank" rel="noopener noreferrer" href="https://letterboxd.com/search/${encodeURIComponent(d.displayTitle)}/">Letterboxd ↗</a>
            </div>
          </div>
        </div>`;

      attachPosterListeners(body);

      $('detailPlayTrailerBtn')?.addEventListener('click', () => openTrailerTheater(d.displayTitle, videos));
      $('detailWatchlistBtn')?.addEventListener('click', () => {
        const nowSaved = toggleWatchlistItem(d);
        $('detailWatchlistBtn').textContent = nowSaved ? '✓ In Watchlist' : '+ Watchlist';
      });

      if (API.getGeminiKey()) {
        API.verifyTitlePrestige(d.displayTitle, d.displayYear, mediaType).then((verified) => {
          if (!verified) return;
          if (verified.imdb && $('detailImdbPill')) $('detailImdbPill').textContent = `IMDb ${String(verified.imdb)}/10 ✓`;
          if (verified.letterboxd && $('detailLbPill')) {
            $('detailLbPill').innerHTML = `${SVG_LB_DOTS} ${escapeHtml(verified.letterboxd)}/5 ✓`;
          }
          if (verified.awardsSummary && $('detailAwardBadge')) {
            $('detailAwardBadge').innerHTML = `${SVG_LAUREL} ${escapeHtml(verified.awardsSummary)}`;
            $('detailAwardBadge').classList.remove('hidden');
          }
        });
      }
    } catch (err) {
      body.innerHTML = `<div class="empty-state">Unable to load details (${escapeHtml(err.message)}).</div>`;
    }
  }

  function openTrailerTheater(title, videos) {
    if (!videos.length) {
      showToast('No official trailer found.');
      return;
    }
    const modal = $('trailerModal');
    const select = $('trailerVariantSelect');
    $('trailerTitleText').textContent = `${title}`;

    if (videos.length > 1) {
      select.classList.remove('hidden');
      select.innerHTML = videos
        .slice(0, 6)
        .map((v, idx) => `<option value="${escapeHtml(v.key)}">${escapeHtml(v.name || `Trailer ${idx + 1}`)}</option>`)
        .join('');
    } else {
      select.classList.add('hidden');
    }

    const mountVideo = (key) => {
      const stage = $('trailerStage');
      stage.innerHTML = '';
      stage.appendChild(API.buildSafeTrailerIframe(key, title));
      $('trailerExternalLink').href = `https://www.youtube.com/watch?v=${encodeURIComponent(key)}`;
    };

    select.onchange = () => mountVideo(select.value);
    mountVideo(videos[0].key);
    modal.classList.remove('hidden');
    syncBodyOverlayLock();
  }

  function closeTrailerTheater() {
    blurIfInside($('trailerModal'));
    $('trailerStage').innerHTML = '';
    $('trailerModal').classList.add('hidden');
    syncBodyOverlayLock();
  }

  /* ---------- Watchlist ---------- */
  function getWatchlistKey() {
    return CFG.STORAGE_KEYS.WATCHLIST_PREFIX + (state.activeUser || 'guest');
  }

  function getWatchlist() {
    try {
      return JSON.parse(localStorage.getItem(getWatchlistKey()) || '[]');
    } catch {
      return [];
    }
  }

  function saveWatchlist(list) {
    localStorage.setItem(getWatchlistKey(), JSON.stringify(list));
    updateWatchlistBadge();
  }

  function isInWatchlist(mediaType, id) {
    return getWatchlist().some((x) => x.media_type === mediaType && Number(x.id) === Number(id));
  }

  function toggleWatchlistItem(item) {
    const list = getWatchlist();
    const idx = list.findIndex((x) => x.media_type === item.media_type && Number(x.id) === Number(item.id));
    if (idx >= 0) {
      list.splice(idx, 1);
      saveWatchlist(list);
      showToast(`Removed “${item.displayTitle}”`);
      if (state.view === 'watchlist') renderWatchlistView();
      return false;
    }
    list.unshift({
      id: item.id,
      media_type: item.media_type,
      displayTitle: item.displayTitle,
      displayYear: item.displayYear,
      posterUrl: item.posterUrl,
      posterFallbackUrl: item.posterFallbackUrl || '',
      imdbScore: item.imdbScore,
      letterboxdScore: item.letterboxdScore,
      hasImdb: Boolean(item.imdbScore),
      hasLetterboxd: Boolean(item.letterboxdScore),
      awardBadge: item.awardBadge || '',
      watched: false,
      addedAt: Date.now()
    });
    saveWatchlist(list);
    showToast(`Saved “${item.displayTitle}”`);
    return true;
  }

  function updateWatchlistBadge() {
    const count = getWatchlist().length;
    $('watchlistCountBadge').textContent = count;
    $('mobileWatchlistBadge').textContent = count;
  }

  function renderWatchlistView() {
    const users = readUsers();
    const displayName = state.activeUser && Object.hasOwn(users, state.activeUser)
      ? users[state.activeUser]?.displayName || state.activeUser
      : 'Guest';
    $('watchlistHeading').textContent = `${displayName}’s Watchlist`;

    const list = getWatchlist();
    const filtered = list.filter((i) => {
      if (state.watchlistFilter === 'watched') return i.watched;
      if (state.watchlistFilter === 'towatch') return !i.watched;
      return true;
    });

    const grid = $('watchlistGrid');
    if (!filtered.length) {
      grid.innerHTML = `<div class="empty-state">No titles saved here yet. Tap <strong>+</strong> on any poster to build your archive.</div>`;
      return;
    }

    grid.innerHTML = filtered
      .map((item, idx) => {
        const safeTitle = escapeHtml(item.displayTitle);
        const safePoster = sanitizeTmdbImageUrl(item.posterUrl);
        const safeFallback = sanitizeTmdbImageUrl(item.posterFallbackUrl);
        const safeMediaType = escapeHtml(item.media_type);
        const safeId = escapeHtml(item.id);
        return `
      <article class="media-card" style="--i:${Math.min(idx, 12)}" data-action="open-detail" data-type="${safeMediaType}" data-id="${safeId}">
        <div class="poster-wrap">
          ${
            safePoster
              ? `<img data-poster-img="1" src="${escapeHtml(safePoster)}" ${safeFallback ? `data-fallback-src="${escapeHtml(safeFallback)}"` : ''} data-fallback-title="${safeTitle}" alt="${safeTitle}" loading="lazy" decoding="async" />`
              : `<div class="poster-placeholder">${safeTitle}</div>`
          }
          <button type="button" class="card-wl-btn ${item.watched ? 'saved' : ''}" data-action="toggle-watched" data-type="${safeMediaType}" data-id="${safeId}" title="Toggle Watched">
            ${item.watched ? '✓' : '○'}
          </button>
        </div>
        <div class="card-body">
          <h3 class="card-title">${safeTitle}</h3>
          <div class="card-sub">${escapeHtml(item.displayYear)} · ${item.watched ? 'Watched' : 'To Watch'}</div>
          <div class="ratings-strip">
            ${item.imdbScore ? `<span class="rating-pill rating-imdb">IMDb ${escapeHtml(item.imdbScore)}</span>` : ''}
            ${item.letterboxdScore ? `<span class="rating-pill rating-lb">${SVG_LB_DOTS} ${escapeHtml(item.letterboxdScore)}</span>` : ''}
          </div>
        </div>
      </article>`;
      })
      .join('');
    attachPosterListeners(grid);
  }

  /* ---------- Member Auth (PBKDF2-SHA256 with Per-User Salt + Legacy Migration) ---------- */
  function timingSafeEqualHex(a, b) {
    const strA = String(a || '');
    const strB = String(b || '');
    const maxLen = Math.max(strA.length, strB.length);
    let diff = strA.length ^ strB.length;
    for (let i = 0; i < maxLen; i += 1) {
      const ca = i < strA.length ? strA.charCodeAt(i) : 0;
      const cb = i < strB.length ? strB.charCodeAt(i) : 0;
      diff |= ca ^ cb;
    }
    return diff === 0 && maxLen > 0;
  }

  async function sha256(text) {
    const buf = new TextEncoder().encode(text);
    const hash = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(hash))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  function toHex(bytes) {
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  function fromHex(hex) {
    const clean = String(hex || '');
    const out = new Uint8Array(clean.length / 2);
    for (let i = 0; i < out.length; i++) {
      out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
    }
    return out;
  }

  async function hashPasswordPbkdf2(password, saltHex = null) {
    const salt = saltHex ? fromHex(saltHex) : crypto.getRandomValues(new Uint8Array(16));
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const derived = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
      keyMaterial,
      256
    );
    return { salt: toHex(salt), hash: toHex(new Uint8Array(derived)), kdf: 'pbkdf2-sha256-100k' };
  }

  function closeAuthModal() {
    blurIfInside($('authModal'));
    $('authModal').classList.add('hidden');
    syncBodyOverlayLock();
  }

  function openAuthModal(mode = 'login') {
    state.authMode = mode;
    $('authErrorText').classList.add('hidden');
    $('authForm').reset();
    updateAuthUI();
    $('authModal').classList.remove('hidden');
    syncBodyOverlayLock();
  }

  function updateAuthUI() {
    const users = readUsers();
    const isSignedIn = Boolean(state.activeUser && Object.hasOwn(users, state.activeUser));

    $('guestAuthButtons').classList.toggle('hidden', isSignedIn);
    $('memberProfileBtn').classList.toggle('hidden', !isSignedIn);

    if (isSignedIn) {
      const profile = users[state.activeUser];
      const name = profile.displayName || state.activeUser;
      $('memberAvatarInitial').textContent = name.charAt(0).toUpperCase();
      $('memberHandleLabel').textContent = `@${state.activeUser}`;
      $('signedInUserLabel').textContent = `${name} (@${state.activeUser})`;
      $('signedInStats').textContent = `${getWatchlist().length} saved title${getWatchlist().length === 1 ? '' : 's'} in archive`;

      $('authTabs').classList.add('hidden');
      $('authForm').classList.add('hidden');
      $('signedInPanel').classList.remove('hidden');
      $('authModalTitle').textContent = 'Member Archive';
    } else {
      const isSignup = state.authMode === 'signup';
      $('authTabs').classList.remove('hidden');
      $('authForm').classList.remove('hidden');
      $('signedInPanel').classList.add('hidden');
      $('authDisplayNameRow').classList.toggle('hidden', !isSignup);
      $('authConfirmRow').classList.toggle('hidden', !isSignup);
      $('authConfirmPassword').required = isSignup;
      $('authSubmitBtn').textContent = isSignup ? 'Create Account' : 'Log In';
      $('authModalTitle').textContent = isSignup ? 'Join Would Watch That' : 'Log In to Would Watch That';

      document.querySelectorAll('.auth-tab').forEach((t) => {
        t.classList.toggle('active', t.dataset.authMode === state.authMode);
      });
    }
    updateWatchlistBadge();
  }

  async function handleAuthSubmit(e) {
    e.preventDefault();
    const rawUsername = $('authUsername').value.trim();
    const password = $('authPassword').value;
    const errEl = $('authErrorText');
    errEl.classList.add('hidden');

    if (rawUsername !== rawUsername.normalize('NFKC') || !/^[A-Za-z0-9._-]{3,32}$/.test(rawUsername)) {
      errEl.textContent = 'Username must be 3–32 ASCII letters, numbers, dots, underscores, or hyphens.';
      errEl.classList.remove('hidden');
      return;
    }
    const username = rawUsername.toLowerCase();
    if (RESERVED_USER_KEYS.has(username)) {
      errEl.textContent = 'That username is reserved.';
      errEl.classList.remove('hidden');
      return;
    }
    if (password.length < 4 || password.length > 128) {
      errEl.textContent = 'Password must be between 4 and 128 characters.';
      errEl.classList.remove('hidden');
      return;
    }

    const users = readUsers();

    if (state.authMode === 'signup') {
      if (password !== $('authConfirmPassword').value) {
        errEl.textContent = 'Passwords do not match.';
        errEl.classList.remove('hidden');
        return;
      }
      if (Object.hasOwn(users, username)) {
        errEl.textContent = 'Username already registered. Please log in.';
        errEl.classList.remove('hidden');
        return;
      }
      const cleanDisplayName = $('authDisplayName').value
        .replace(/[\u0000-\u001F\u007F-\u009F\u200E\u200F\u202A-\u202E\u2066-\u2069\u061C]/g, '')
        .trim()
        .slice(0, 64);
      const displayName = cleanDisplayName || username;
      const derived = await hashPasswordPbkdf2(password);
      users[username] = {
        hash: derived.hash,
        salt: derived.salt,
        kdf: derived.kdf,
        displayName,
        createdAt: Date.now()
      };
      localStorage.setItem(CFG.STORAGE_KEYS.USERS, JSON.stringify(users));
      state.activeUser = username;
      localStorage.setItem(CFG.STORAGE_KEYS.ACTIVE_USER, username);
      showToast(`Welcome, ${displayName}!`);
    } else {
      const record = Object.hasOwn(users, username) ? users[username] : null;
      let valid = false;
      if (!record) {
        await hashPasswordPbkdf2(password, '00'.repeat(16));
      } else if (record.kdf === 'pbkdf2-sha256-100k' && record.salt) {
        const check = await hashPasswordPbkdf2(password, record.salt);
        valid = timingSafeEqualHex(check.hash, record.hash);
      } else {
        // Seamless backwards-compatible verification & upgrade for legacy SHA-256 accounts
        const legacyHash = await sha256(`${username}::wwt_archive_salt::${password}`);
        if (timingSafeEqualHex(legacyHash, record.hash)) {
          valid = true;
          const upgraded = await hashPasswordPbkdf2(password);
          users[username] = { ...record, hash: upgraded.hash, salt: upgraded.salt, kdf: upgraded.kdf };
          localStorage.setItem(CFG.STORAGE_KEYS.USERS, JSON.stringify(users));
        }
      }
      if (!valid) {
        errEl.textContent = 'Incorrect username or password.';
        errEl.classList.remove('hidden');
        return;
      }
      state.activeUser = username;
      localStorage.setItem(CFG.STORAGE_KEYS.ACTIVE_USER, username);
      showToast(`Signed in as @${username}`);
    }

    closeAuthModal();
    updateAuthUI();
    if (state.view === 'watchlist') renderWatchlistView();
  }

  /* ---------- Event Wiring ---------- */
  function bindGlobalEvents() {
    // Desktop & Mobile Dock Navigation
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });
    document.querySelectorAll('.dock-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dest = btn.dataset.mobileNav;
        if (dest === 'search') {
          if (isMobileViewport()) {
            if (document.body.classList.contains('mobile-search-open')) closeMobileSearch();
            else openMobileSearch();
          } else {
            window.scrollTo({ top: 0, behavior: 'smooth' });
            setTimeout(() => safeFocus($('conciergeInput')), 220);
          }
          return;
        }
        switchView(dest);
      });
    });
    $('closeMobileSearchBtn')?.addEventListener('click', closeMobileSearch);
    $('mobileSearchBackdrop')?.addEventListener('click', closeMobileSearch);
    $('brandHomeBtn').addEventListener('click', (e) => {
      e.preventDefault();
      switchView('home');
    });

    // Popover / Mobile Sheet Triggers
    document.querySelectorAll('.filter-popover').forEach((box) => {
      const trigger = box.querySelector('.filter-trigger');
      const panel = box.querySelector('.filter-panel');
      const closeBtn = box.querySelector('.sheet-close-btn');
      const doneBtn = box.querySelector('.sheet-done-btn');

      trigger.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = !box.classList.contains('open');
        closeAllPopovers(willOpen ? box : null);
        box.classList.toggle('open', willOpen);
        panel.classList.toggle('hidden', !willOpen);
        trigger.setAttribute('aria-expanded', String(willOpen));
      });

      panel.addEventListener('click', (e) => e.stopPropagation());
      closeBtn?.addEventListener('click', () => closeAllPopovers());
      doneBtn?.addEventListener('click', () => runDiscover(1, false));
    });

    $('sheetBackdrop').addEventListener('click', () => closeAllPopovers());
    document.addEventListener('click', () => closeAllPopovers());

    // AND / OR Segmented Switches
    document.querySelectorAll('[data-logic-toggle]').forEach((group) => {
      group.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-logic-val]');
        if (!btn) return;
        const target = group.dataset.logicToggle;
        const val = btn.dataset.logicVal;
        group.querySelectorAll('.logic-btn').forEach((b) => b.classList.toggle('active', b === btn));

        if (target === 'genre') {
          state.filters.genreLogic = val;
          $('genreLogicHint').innerHTML =
            val === 'AND'
              ? 'Matching titles that contain <strong>all</strong> selected genres.'
              : 'Matching titles that contain <strong>any</strong> selected genre.';
        } else if (target === 'cast') {
          state.filters.castLogic = val;
          $('castLogicHint').innerHTML =
            val === 'AND'
              ? 'Tap any actor to toggle. <strong>AND</strong> finds titles where they co-star together.'
              : 'Tap any actor to toggle. <strong>OR</strong> finds titles starring any selected actor.';
        } else if (target === 'director') {
          state.filters.directorLogic = val;
          $('directorLogicHint').innerHTML =
            val === 'AND'
              ? 'Showing collaborations credited to <strong>all</strong> selected directors.'
              : 'Showing films by <strong>any</strong> selected director. Tap again to deselect.';
        } else if (target === 'studio') {
          state.filters.studioLogic = val;
        } else if (target === 'mood') {
          state.filters.moodLogic = val;
          $('moodLogicHint').innerHTML =
            val === 'AND'
              ? 'Combine tones: <strong>AND</strong> matches titles sharing all selected moods.'
              : 'Pick one or more moods. <strong>OR</strong> matches any selected vibe.';
        }
        syncFilterBadges();
      });
    });

    // Hero Touch Swipe + Arrows
    let touchStartX = 0;
    $('heroSpotlight').addEventListener(
      'touchstart',
      (e) => {
        touchStartX = e.changedTouches[0].clientX;
      },
      { passive: true }
    );
    $('heroSpotlight').addEventListener(
      'touchend',
      (e) => {
        const dx = e.changedTouches[0].clientX - touchStartX;
        if (Math.abs(dx) > 45) stepHero(dx < 0 ? 1 : -1);
      },
      { passive: true }
    );
    $('heroPrevBtn').addEventListener('click', () => stepHero(-1));
    $('heroNextBtn').addEventListener('click', () => stepHero(1));
    $('heroDots').addEventListener('click', (e) => {
      const dot = e.target.closest('[data-hero-dot]');
      if (!dot) return;
      state.heroIndex = Number(dot.dataset.heroDot);
      renderHeroSlide();
      startHeroAutoRotate();
    });

    // Whole-Tile Shelf Arrows & Resize Sync
    $('collectionsContainer').addEventListener('click', (e) => {
      const arrow = e.target.closest('[data-shelf-scroll]');
      if (!arrow) return;
      const row = $(arrow.dataset.shelfTarget);
      if (!row) return;
      const dir = Number(arrow.dataset.shelfScroll);
      const step = Math.max(row.clientWidth - 24, 240);
      row.scrollBy({ left: dir * step, behavior: 'smooth' });
      setTimeout(() => syncShelfArrows(row), 360);
    });

    let lastResizeWidth = window.innerWidth;
    window.addEventListener('resize', () => {
      const currentWidth = window.innerWidth;
      const widthChanged = Math.abs(currentWidth - lastResizeWidth) > 1;
      if (!widthChanged && isTextInputActive()) return;
      if (widthChanged) {
        lastResizeWidth = currentWidth;
        if (!isMobileViewport()) closeMobileSearch();
        document.querySelectorAll('.collection-row').forEach(syncShelfArrows);
      }
    });

    // Subtle Pointer Specular Sheen on Cards (Desktop)
    const updateCardSheen = (e) => {
      const card = e.target.closest('.media-card');
      if (!card) return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${(e.clientX - rect.left).toFixed(1)}px`);
      card.style.setProperty('--my', `${(e.clientY - rect.top).toFixed(1)}px`);
    };
    $('homeView').addEventListener('pointermove', updateCardSheen, { passive: true });
    $('discoverView').addEventListener('pointermove', updateCardSheen, { passive: true });
    $('watchlistView').addEventListener('pointermove', updateCardSheen, { passive: true });

    // Search
    const searchInputWrap = $('conciergeInput').closest('.concierge-input-wrap');
    $('conciergeSearchForm').addEventListener('submit', (e) => {
      e.preventDefault();
      runConciergeSearch($('conciergeInput').value, false);
    });
    $('aiConciergeBtn').addEventListener('click', () => runConciergeSearch($('conciergeInput').value, true));
    $('conciergeInput').addEventListener('input', (e) => {
      const hasVal = Boolean(e.target.value);
      $('clearSearchBtn').classList.toggle('hidden', !hasVal);
      searchInputWrap?.classList.toggle('has-text', hasVal);
    });
    $('clearSearchBtn').addEventListener('click', () => {
      $('conciergeInput').value = '';
      $('clearSearchBtn').classList.add('hidden');
      searchInputWrap?.classList.remove('has-text');
      safeFocus($('conciergeInput'));
    });

    // Delegated Card & Hero Actions
    document.addEventListener('click', async (e) => {
      const target = e.target.closest('[data-action]');
      if (!target) return;
      const action = target.dataset.action;

      if (action === 'card-watchlist') {
        e.stopPropagation();
        try {
          const item = JSON.parse(decodeURIComponent(target.dataset.payload));
          const nowSaved = toggleWatchlistItem(item);
          target.classList.toggle('saved', nowSaved);
          target.textContent = nowSaved ? '✓' : '+';
        } catch {
          showToast('Unable to update watchlist.');
        }
        return;
      }
      if (action === 'toggle-watched') {
        e.stopPropagation();
        const list = getWatchlist();
        const found = list.find((x) => x.media_type === target.dataset.type && Number(x.id) === Number(target.dataset.id));
        if (found) {
          found.watched = !found.watched;
          saveWatchlist(list);
          renderWatchlistView();
        }
        return;
      }
      if (action === 'toggle-watchlist') {
        const targetId = Number(target.dataset.id);
        const targetType = target.dataset.type;
        const item =
          state.heroItems.find((x) => x.media_type === targetType && Number(x.id) === targetId) ||
          state.heroItems[state.heroIndex];
        if (item) {
          toggleWatchlistItem(item);
          renderHeroSlide();
        }
        return;
      }
      if (action === 'hero-trailer') {
        try {
          const d = await API.fetchDetails(target.dataset.type, target.dataset.id);
          openTrailerTheater(d.displayTitle, API.extractYouTubeVideos(d));
        } catch {
          showToast('Unable to load trailer.');
        }
        return;
      }
      if (action === 'open-detail') {
        openDetailModal(target.dataset.type, target.dataset.id);
      }
    });

    // Filter Studio Controls
    $('formatPills').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-format]');
      if (!btn) return;
      $('formatPills').querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
      btn.classList.add('active');
      state.filters.format = btn.dataset.format;
      syncFilterBadges();
    });
    $('languageSelect').addEventListener('change', (e) => {
      state.filters.language = e.target.value;
      syncFilterBadges();
    });

    $('genrePills').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-genre]');
      if (!btn) return;
      const id = Number(btn.dataset.genre);
      const idx = state.filters.genres.indexOf(id);
      if (idx >= 0) state.filters.genres.splice(idx, 1);
      else state.filters.genres.push(id);
      btn.classList.toggle('active');
      syncFilterBadges();
    });

    // IMDb & Letterboxd Separate Controls
    $('imdbPresets').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-imdb-preset]');
      if (!btn) return;
      const val = Number(btn.dataset.imdbPreset);
      $('imdbPresets').querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
      btn.classList.add('active');
      state.filters.minImdb = val;
      $('minImdbRange').value = val;
      $('minImdbVal').textContent = val > 0 ? `${val.toFixed(1)}+` : 'Any';
      syncFilterBadges();
    });
    $('minImdbRange').addEventListener('input', (e) => {
      const val = Number(e.target.value);
      state.filters.minImdb = val;
      $('minImdbVal').textContent = val > 0 ? `${val.toFixed(1)}+` : 'Any';
      $('imdbPresets').querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', Number(c.dataset.imdbPreset) === val));
      syncFilterBadges();
    });

    $('lbPresets').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-lb-preset]');
      if (!btn) return;
      const val = Number(btn.dataset.lbPreset);
      $('lbPresets').querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
      btn.classList.add('active');
      state.filters.minLetterboxd = val;
      $('minLbRange').value = val;
      $('minLbVal').textContent = val > 0 ? `${val.toFixed(1)}★+` : 'Any';
      syncFilterBadges();
    });
    $('minLbRange').addEventListener('input', (e) => {
      const val = Number(e.target.value);
      state.filters.minLetterboxd = val;
      $('minLbVal').textContent = val > 0 ? `${val.toFixed(1)}★+` : 'Any';
      $('lbPresets').querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', Number(c.dataset.lbPreset) === val));
      syncFilterBadges();
    });

    // Tap-to-Select & Tap-Again-to-Deselect Quick Presets for Cast, Directors, Studios
    $('castPresets').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cast-preset]');
      if (!btn) return;
      toggleEntityFilter('cast', { id: Number(btn.dataset.castPreset), name: btn.dataset.personName });
    });

    $('directorPresets').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-director-preset]');
      if (!btn) return;
      toggleEntityFilter('director', { id: Number(btn.dataset.directorPreset), name: btn.dataset.personName });
    });

    $('studioPresets').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-studio-preset]');
      if (!btn) return;
      toggleEntityFilter('studio', {
        id: Number(btn.dataset.studioPreset),
        name: btn.dataset.studioName || btn.textContent.replace(/^✓\s*/, '').trim(),
        isNetwork: btn.dataset.network === 'true'
      });
    });

    // Live Autocomplete with Toggle-On / Toggle-Off
    wireAutocomplete('castSearchInput', 'castSuggestions', API.searchPerson, 'cast', (person) =>
      toggleEntityFilter('cast', { id: person.id, name: person.name })
    );
    wireAutocomplete('directorSearchInput', 'directorSuggestions', API.searchPerson, 'director', (person) =>
      toggleEntityFilter('director', { id: person.id, name: person.name })
    );
    wireAutocomplete('studioSearchInput', 'studioSuggestions', API.searchCompany, 'studio', (company) =>
      toggleEntityFilter('studio', { id: company.id, name: company.name, isNetwork: false })
    );

    // Tap anywhere on a Selected Tag inside filter sheets to deselect
    $('filterBarShell').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-remove-tag]');
      if (!btn) return;
      const type = btn.dataset.removeTag;
      const id = Number(btn.dataset.tagId);
      toggleEntityFilter(type, { id, name: '' });
    });

    // Tap any chip on the Active Filter Strip above results to deselect & refresh live
    $('activeFiltersStrip').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-strip-remove]');
      if (!btn) return;
      const type = btn.dataset.stripRemove;
      const rawId = btn.dataset.stripId;
      const id = Number(rawId);

      if (type === 'cast' || type === 'director' || type === 'studio') {
        toggleEntityFilter(type, { id, name: '' });
      } else if (type === 'format') {
        state.filters.format = 'movie';
        $('formatPills').querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c.dataset.format === 'movie'));
      } else if (type === 'genre') {
        state.filters.genres = state.filters.genres.filter((g) => g !== id);
        $('genrePills').querySelector(`[data-genre="${id}"]`)?.classList.remove('active');
      } else if (type === 'mood') {
        state.filters.moods = state.filters.moods.filter((m) => m !== rawId);
        $('moodPills').querySelector(`[data-mood="${rawId}"]`)?.classList.remove('active');
      } else if (type === 'provider') {
        state.filters.providers = state.filters.providers.filter((p) => p !== id);
        $('streamingPills').querySelector(`[data-provider="${id}"]`)?.classList.remove('active');
      } else if (type === 'tier') {
        state.filters.tier = 'all';
        $('tierPills').querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c.dataset.tier === 'all'));
      } else if (type === 'cert') {
        state.filters.certification = 'all';
        $('certPills').querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c.dataset.cert === 'all'));
      } else if (type === 'region') {
        state.filters.watchRegion = 'US';
        $('regionSelect').value = 'US';
      } else if (type === 'imdb') {
        state.filters.minImdb = 0;
        $('minImdbRange').value = 0;
        $('minImdbVal').textContent = 'Any';
        $('imdbPresets').querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c.dataset.imdbPreset === '0'));
      } else if (type === 'letterboxd') {
        state.filters.minLetterboxd = 0;
        $('minLbRange').value = 0;
        $('minLbVal').textContent = 'Any';
        $('lbPresets').querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c.dataset.lbPreset === '0'));
      } else if (type === 'language') {
        state.filters.language = '';
        $('languageSelect').value = '';
      } else if (type === 'era') {
        state.filters.era = 'all';
        state.filters.yearFrom = '';
        state.filters.yearTo = '';
        $('yearFromInput').value = '';
        $('yearToInput').value = '';
        $('eraPresets').querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c.dataset.era === 'all'));
      } else if (type === 'awards') {
        state.filters.awards = 'all';
        $('awardsPills').querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c.dataset.award === 'all'));
      } else if (type === 'runtime') {
        state.filters.maxRuntime = 240;
        $('maxRuntimeRange').value = 240;
        $('maxRuntimeVal').textContent = 'Any';
      }
      syncFilterBadges();
      runDiscover(1, false);
    });

    $('eraPresets').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-era]');
      if (!btn) return;
      $('eraPresets').querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
      btn.classList.add('active');
      const preset = CFG.ERAS.find((x) => x.id === btn.dataset.era);
      state.filters.era = preset.id;
      state.filters.yearFrom = preset.from;
      state.filters.yearTo = preset.to;
      $('yearFromInput').value = preset.from;
      $('yearToInput').value = preset.to;
      syncFilterBadges();
    });
    $('yearFromInput').addEventListener('input', (e) => {
      state.filters.yearFrom = e.target.value;
      syncFilterBadges();
    });
    $('yearToInput').addEventListener('input', (e) => {
      state.filters.yearTo = e.target.value;
      syncFilterBadges();
    });

    $('awardsPills').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-award]');
      if (!btn) return;
      $('awardsPills').querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
      btn.classList.add('active');
      state.filters.awards = btn.dataset.award;
      syncFilterBadges();
    });

    $('maxRuntimeRange').addEventListener('input', (e) => {
      const val = Number(e.target.value);
      state.filters.maxRuntime = val;
      $('maxRuntimeVal').textContent = val >= 240 ? 'Any' : `Under ${val} min`;
      syncFilterBadges();
    });
    $('streamingPills').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-provider]');
      if (!btn) return;
      const id = Number(btn.dataset.provider);
      const idx = state.filters.providers.indexOf(id);
      if (idx >= 0) state.filters.providers.splice(idx, 1);
      else state.filters.providers.push(id);
      btn.classList.toggle('active');
      syncFilterBadges();
    });

    // Mood & Vibe (#11) + Tier, Certification & Region (#12)
    $('moodPills').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-mood]');
      if (!btn) return;
      const id = btn.dataset.mood;
      const idx = state.filters.moods.indexOf(id);
      if (idx >= 0) state.filters.moods.splice(idx, 1);
      else state.filters.moods.push(id);
      btn.classList.toggle('active');
      syncFilterBadges();
    });

    $('tierPills').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-tier]');
      if (!btn) return;
      $('tierPills').querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
      btn.classList.add('active');
      state.filters.tier = btn.dataset.tier;
      syncFilterBadges();
    });

    $('certPills').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cert]');
      if (!btn) return;
      $('certPills').querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
      btn.classList.add('active');
      state.filters.certification = btn.dataset.cert;
      syncFilterBadges();
    });

    $('regionSelect').addEventListener('change', (e) => {
      state.filters.watchRegion = e.target.value;
      syncFilterBadges();
    });

    // Sorter Controls
    $('sorterQuickPills').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-sort-val]');
      if (!btn) return;
      handleSortChange(btn.dataset.sortVal);
    });
    $('sortSelect').addEventListener('change', (e) => handleSortChange(e.target.value));

    $('applyFiltersBtn').addEventListener('click', () => runDiscover(1, false));
    $('loadMoreBtn').addEventListener('click', () => runDiscover(state.discoverPage + 1, true));

    $('resetAllFiltersBtn').addEventListener('click', () => {
      const currentSort = state.filters.sort;
      state.filters = createDefaultFilters();
      state.filters.sort = currentSort;
      $('minImdbRange').value = 0;
      $('minLbRange').value = 0;
      $('minImdbVal').textContent = 'Any';
      $('minLbVal').textContent = 'Any';
      $('languageSelect').value = '';
      $('yearFromInput').value = '';
      $('yearToInput').value = '';
      $('maxRuntimeRange').value = 240;
      $('maxRuntimeVal').textContent = 'Any';
      $('regionSelect').value = 'US';
      document.querySelectorAll('#filterBarShell .chip').forEach((c) => c.classList.remove('active'));
      $('formatPills').querySelector('[data-format="movie"]')?.classList.add('active');
      $('imdbPresets').querySelector('[data-imdb-preset="0"]')?.classList.add('active');
      $('lbPresets').querySelector('[data-lb-preset="0"]')?.classList.add('active');
      $('eraPresets').querySelector('[data-era="all"]')?.classList.add('active');
      $('awardsPills').querySelector('[data-award="all"]')?.classList.add('active');
      $('tierPills').querySelector('[data-tier="all"]')?.classList.add('active');
      $('certPills').querySelector('[data-cert="all"]')?.classList.add('active');

      // Reset AND / OR segmented switches and hints back to defaults
      const defaultLogics = { genre: 'AND', cast: 'AND', director: 'OR', studio: 'OR', mood: 'OR' };
      document.querySelectorAll('[data-logic-toggle]').forEach((group) => {
        const defVal = defaultLogics[group.dataset.logicToggle] || 'OR';
        group.querySelectorAll('.logic-btn').forEach((b) => {
          b.classList.toggle('active', b.dataset.logicVal === defVal);
        });
      });
      $('genreLogicHint').innerHTML = 'Matching titles that contain <strong>all</strong> selected genres.';
      $('castLogicHint').innerHTML = 'Tap any actor to toggle. <strong>AND</strong> finds titles where they co-star together.';
      $('directorLogicHint').innerHTML = 'Showing films by <strong>any</strong> selected director. Tap again to deselect.';
      $('moodLogicHint').innerHTML = 'Pick one or more moods. <strong>OR</strong> matches any selected vibe.';

      syncEntityUI('cast');
      syncEntityUI('director');
      syncEntityUI('studio');
      syncFilterBadges();
      runDiscover(1, false);
    });

    // Watchlist Controls
    $('watchlistFilterPills').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-wl-filter]');
      if (!btn) return;
      $('watchlistFilterPills').querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
      btn.classList.add('active');
      state.watchlistFilter = btn.dataset.wlFilter;
      renderWatchlistView();
    });
    $('exportWatchlistBtn').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(getWatchlist(), null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `wwt-watchlist-${state.activeUser || 'guest'}.json`;
      a.click();
    });
    $('importWatchlistInput').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const imported = JSON.parse(reader.result);
          if (!Array.isArray(imported)) throw new Error();
          const sanitized = [];
          for (const raw of imported.slice(0, 2000)) {
            if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
            const id = Number(raw.id);
            const mediaType = raw.media_type === 'movie' || raw.media_type === 'tv' ? raw.media_type : '';
            const displayTitle = String(raw.displayTitle ?? raw.title ?? raw.name ?? '').trim().slice(0, 200);
            if (!Number.isInteger(id) || id <= 0 || !mediaType || !displayTitle) continue;
            const imdbNum = Number(raw.imdbScore);
            const imdbScore = Number.isFinite(imdbNum) && imdbNum > 0 && imdbNum <= 10 ? Number(imdbNum.toFixed(1)) : null;
            const lbNum = Number(raw.letterboxdScore);
            const letterboxdScore = Number.isFinite(lbNum) && lbNum > 0 && lbNum <= 5 ? Number(lbNum.toFixed(1)) : null;
            const addedNum = Number(raw.addedAt);
            const addedAt = Number.isFinite(addedNum) && addedNum > 0 ? addedNum : Date.now();
            sanitized.push({
              id,
              media_type: mediaType,
              displayTitle,
              displayYear: String(raw.displayYear ?? '—').trim().slice(0, 16) || '—',
              posterUrl: sanitizeTmdbImageUrl(raw.posterUrl),
              posterFallbackUrl: sanitizeTmdbImageUrl(raw.posterFallbackUrl),
              imdbScore,
              letterboxdScore,
              hasImdb: Boolean(imdbScore),
              hasLetterboxd: Boolean(letterboxdScore),
              awardBadge: String(raw.awardBadge ?? '').trim().slice(0, 160),
              watched: Boolean(raw.watched),
              addedAt
            });
          }
          saveWatchlist(sanitized);
          renderWatchlistView();
          showToast(`Imported ${sanitized.length} titles.`);
        } catch {
          showToast('Invalid watchlist JSON file.');
        }
      };
      reader.readAsText(file);
    });

    // Settings
    $('openSettingsBtn').addEventListener('click', openSettings);
    $('bannerOpenSettingsBtn').addEventListener('click', openSettings);
    $('closeSettingsBtn').addEventListener('click', closeSettings);
    $('settingsDrawer').addEventListener('click', (e) => {
      if (e.target === $('settingsDrawer')) closeSettings();
    });
    $('themeSelectorGrid').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-set-theme]');
      if (!btn) return;
      const theme = btn.dataset.setTheme;
      document.documentElement.setAttribute('data-theme', theme);
      localStorage.setItem(CFG.STORAGE_KEYS.THEME, theme);
      renderSettingsControls();
    });
    $('accentSelectorGrid').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-set-accent]');
      if (!btn) return;
      const accent = btn.dataset.setAccent;
      document.documentElement.setAttribute('data-accent', accent);
      localStorage.setItem(CFG.STORAGE_KEYS.ACCENT, accent);
      renderSettingsControls();
    });
    $('saveApiKeysBtn').addEventListener('click', () => {
      const tmdb = $('tmdbKeyInput').value.trim();
      const gemini = $('geminiKeyInput').value.trim();
      if (tmdb) localStorage.setItem(CFG.STORAGE_KEYS.TMDB_KEY, tmdb);
      else localStorage.removeItem(CFG.STORAGE_KEYS.TMDB_KEY);
      if (gemini) localStorage.setItem(CFG.STORAGE_KEYS.GEMINI_KEY, gemini);
      else localStorage.removeItem(CFG.STORAGE_KEYS.GEMINI_KEY);
      API.clearCache();
      $('apiSetupBanner').classList.toggle('hidden', API.hasTmdbKey());
      closeSettings();
      showToast('Settings saved.');
      if (API.hasTmdbKey()) loadHomeContent();
    });
    $('clearCacheBtn').addEventListener('click', () => {
      API.clearCache();
      showToast('Metadata cache cleared.');
    });

    // Modals Close
    $('closeDetailModalBtn').addEventListener('click', closeDetailModal);
    $('detailModal').addEventListener('click', (e) => {
      if (e.target === $('detailModal')) closeDetailModal();
    });
    $('closeTrailerModalBtn').addEventListener('click', closeTrailerTheater);
    $('trailerModal').addEventListener('click', (e) => {
      if (e.target === $('trailerModal')) closeTrailerTheater();
    });

    // Auth
    $('headerLoginBtn').addEventListener('click', () => openAuthModal('login'));
    $('headerSignupBtn').addEventListener('click', () => openAuthModal('signup'));
    $('memberProfileBtn').addEventListener('click', () => openAuthModal('login'));
    $('closeAuthModalBtn').addEventListener('click', closeAuthModal);
    $('authModal').addEventListener('click', (e) => {
      if (e.target === $('authModal')) closeAuthModal();
    });
    document.querySelectorAll('.auth-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        state.authMode = tab.dataset.authMode;
        $('authErrorText').classList.add('hidden');
        updateAuthUI();
      });
    });
    $('authForm').addEventListener('submit', handleAuthSubmit);
    $('logoutBtn').addEventListener('click', () => {
      state.activeUser = null;
      localStorage.removeItem(CFG.STORAGE_KEYS.ACTIVE_USER);
      closeAuthModal();
      updateAuthUI();
      showToast('Signed out.');
      if (state.view === 'watchlist') renderWatchlistView();
    });

    // Global Keyboard Shortcuts (/, ArrowLeft/Right on Home, Escape)
    document.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName;
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (e.key === '/' && !isTyping && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        if (isMobileViewport()) {
          openMobileSearch();
        } else {
          safeFocus($('conciergeInput'));
          $('conciergeInput')?.select();
        }
        return;
      }

      const anyModalOpen =
        !$('detailModal').classList.contains('hidden') ||
        !$('trailerModal').classList.contains('hidden') ||
        !$('authModal').classList.contains('hidden') ||
        !$('settingsDrawer').classList.contains('hidden');

      if (!isTyping && !anyModalOpen && state.view === 'home') {
        if (e.key === 'ArrowLeft') {
          stepHero(-1);
          return;
        }
        if (e.key === 'ArrowRight') {
          stepHero(1);
          return;
        }
      }

      if (e.key === 'Escape') {
        closeAllPopovers();
        closeMobileSearch();
        closeTrailerTheater();
        closeDetailModal();
        closeAuthModal();
        closeSettings();
      }
    });
  }

  /* ---------- Autocomplete with Selected State Toggle ---------- */
  function wireAutocomplete(inputId, menuId, searchFn, entityType, onToggle) {
    const input = $(inputId);
    const menu = $(menuId);
    let timer = null;
    let lastItems = [];

    const isSelected = (id) => {
      const list =
        entityType === 'cast'
          ? state.filters.cast
          : entityType === 'director'
          ? state.filters.directors
          : state.filters.studios;
      return list.some((x) => Number(x.id) === Number(id));
    };

    const renderMenu = () => {
      if (!lastItems.length) {
        menu.classList.add('hidden');
        return;
      }
      menu.innerHTML = lastItems
        .map((item) => {
          const sel = isSelected(item.id);
          return `
            <div class="autocomplete-item ${sel ? 'is-selected' : ''}" data-ac-id="${item.id}" data-ac-name="${escapeHtml(item.name)}">
              <span>${sel ? '✓ ' : ''}${escapeHtml(item.name)}</span>
              <span style="color:var(--text-muted);font-size:0.75rem;">${sel ? 'Tap to remove' : escapeHtml(item.known_for_department || '')}</span>
            </div>`;
        })
        .join('');
      menu.classList.remove('hidden');
    };

    input.addEventListener('input', () => {
      clearTimeout(timer);
      const q = input.value.trim();
      if (q.length < 2) {
        lastItems = [];
        menu.classList.add('hidden');
        return;
      }
      timer = setTimeout(async () => {
        try {
          lastItems = await searchFn(q);
          renderMenu();
        } catch {
          menu.classList.add('hidden');
        }
      }, 260);
    });

    menu.addEventListener('click', (e) => {
      const row = e.target.closest('.autocomplete-item');
      if (!row) return;
      onToggle({ id: Number(row.dataset.acId), name: row.dataset.acName });
      renderMenu(); // Keep menu live so tapping again immediately deselects
    });
  }

  let toastTimer = null;
  function showToast(message) {
    const el = $('toastEl');
    el.textContent = message;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2800);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
})();
