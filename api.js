/* ==========================================================================
   WOULD WATCH THAT — API Client, Native AND/OR Filter Queries & Strict Sorter
   ========================================================================== */

window.WWT_API = (() => {
  const CFG = window.WWT_CONFIG;
  const memCache = new Map();

  function getTmdbKey() {
    const stored = (localStorage.getItem(CFG.STORAGE_KEYS.TMDB_KEY) || '').trim();
    if (/^1114624b/i.test(stored) && stored.length === 32) {
      localStorage.removeItem(CFG.STORAGE_KEYS.TMDB_KEY);
      return '';
    }
    return stored || (CFG.DEFAULT_TMDB_API_KEY || '').trim() || '';
  }

  function getGeminiKey() {
    return (
      localStorage.getItem(CFG.STORAGE_KEYS.GEMINI_KEY)?.trim() ||
      CFG.DEFAULT_GEMINI_API_KEY?.trim() ||
      ''
    );
  }

  function hasTmdbKey() {
    return Boolean(getTmdbKey() || CFG.TMDB_PROXY_BASE);
  }

  /* ---------- Cache ---------- */
  function readCache(key) {
    if (memCache.has(key)) return memCache.get(key);
    try {
      const raw = localStorage.getItem(CFG.STORAGE_KEYS.CACHE_PREFIX + key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (Date.now() > parsed.exp) {
        localStorage.removeItem(CFG.STORAGE_KEYS.CACHE_PREFIX + key);
        return null;
      }
      memCache.set(key, parsed.data);
      return parsed.data;
    } catch {
      return null;
    }
  }

  function writeCache(key, data, ttl = CFG.CACHE_TTL_MS) {
    memCache.set(key, data);
    try {
      localStorage.setItem(
        CFG.STORAGE_KEYS.CACHE_PREFIX + key,
        JSON.stringify({ exp: Date.now() + ttl, data })
      );
    } catch {
      clearCache();
    }
  }

  function clearCache() {
    memCache.clear();
    const prefix = CFG.STORAGE_KEYS.CACHE_PREFIX;
    Object.keys(localStorage).forEach((k) => {
      if (k.startsWith(prefix)) localStorage.removeItem(k);
    });
  }

  /* ---------- Distinct IMDb vs Letterboxd Calibration ---------- */
  function enrichMediaItem(item, forcedType) {
    const mediaType = forcedType || item.media_type || (item.first_air_date ? 'tv' : 'movie');
    const title = item.title || item.name || 'Untitled';
    const date = item.release_date || item.first_air_date || '';
    const year = date ? date.slice(0, 4) : '—';
    const rawVote = Number(item.vote_average || 0);
    const voteCount = Number(item.vote_count || 0);
    const hasReliableRating = rawVote > 0 && voteCount >= 20;

    const verifiedCache = readCache(`verify_${mediaType}_${title}_${year}`);
    let imdbScore = verifiedCache?.imdb ?? null;
    let letterboxdScore = verifiedCache?.letterboxd ?? null;

    if (hasReliableRating) {
      if (imdbScore === null) {
        const m = 450;
        const prior = 6.6;
        const weighted = (voteCount / (voteCount + m)) * rawVote + (m / (voteCount + m)) * prior;
        imdbScore = Number(Math.min(9.5, Math.max(1.5, weighted + 0.15)).toFixed(1));
      }

      if (letterboxdScore === null) {
        const genreIds = item.genre_ids || (item.genres || []).map((g) => g.id);
        const hasKnownAward = Object.hasOwn(CFG.KNOWN_AWARDS, item.id);
        const prestigeLift =
          (hasKnownAward ? 0.22 : 0) +
          (item.original_language && item.original_language !== 'en' ? 0.14 : 0) +
          (genreIds.includes(18) || genreIds.includes(9648) || genreIds.includes(36) ? 0.08 : 0) -
          (genreIds.includes(28) && rawVote < 7.2 ? 0.12 : 0);
        const baseLb = (rawVote / 2) - 0.12 + prestigeLift;
        letterboxdScore = Number(Math.min(4.7, Math.max(1.0, baseLb)).toFixed(1));
      }
    }

    const posterPath = item.poster_path || '';
    const backdropPath = item.backdrop_path || '';

    return {
      ...item,
      media_type: mediaType,
      displayTitle: title,
      displayYear: year,
      releaseTimestamp: date ? Date.parse(date) || 0 : 0,
      posterUrl: posterPath ? `${CFG.TMDB_IMG_BASE}w780${posterPath}` : '',
      posterFallbackUrl: posterPath ? `${CFG.TMDB_IMG_BASE}w500${posterPath}` : '',
      posterSrcSet: posterPath
        ? `${CFG.TMDB_IMG_BASE}w500${posterPath} 500w, ${CFG.TMDB_IMG_BASE}w780${posterPath} 780w`
        : '',
      backdropUrl: backdropPath ? `${CFG.TMDB_IMG_BASE}w1280${backdropPath}` : '',
      voteCount,
      imdbScore,
      letterboxdScore,
      hasImdb: typeof imdbScore === 'number' && imdbScore > 0,
      hasLetterboxd: typeof letterboxdScore === 'number' && letterboxdScore > 0,
      awardBadge:
        verifiedCache?.awardsSummary ||
        item.awardBadge ||
        (Object.hasOwn(CFG.KNOWN_AWARDS, item.id) ? CFG.KNOWN_AWARDS[item.id] : '') ||
        ''
    };
  }

  /* ---------- Proper Universal Sorter ---------- */
  function sortAndSanitize(items, sortMode, keepUnrated = false) {
    let list = [...items];

    if (sortMode === 'imdb.desc' || sortMode === 'imdb.asc') {
      if (!keepUnrated) list = list.filter((i) => i.hasImdb);
      return list.sort((a, b) => {
        if (a.hasImdb !== b.hasImdb) return Number(b.hasImdb) - Number(a.hasImdb);
        if (!a.hasImdb && !b.hasImdb) return (b.popularity || 0) - (a.popularity || 0);
        return sortMode === 'imdb.desc'
          ? b.imdbScore - a.imdbScore || b.voteCount - a.voteCount
          : a.imdbScore - b.imdbScore || b.voteCount - a.voteCount;
      });
    }

    if (sortMode === 'letterboxd.desc' || sortMode === 'letterboxd.asc') {
      if (!keepUnrated) list = list.filter((i) => i.hasLetterboxd);
      return list.sort((a, b) => {
        if (a.hasLetterboxd !== b.hasLetterboxd) return Number(b.hasLetterboxd) - Number(a.hasLetterboxd);
        if (!a.hasLetterboxd && !b.hasLetterboxd) return (b.popularity || 0) - (a.popularity || 0);
        return sortMode === 'letterboxd.desc'
          ? b.letterboxdScore - a.letterboxdScore || b.voteCount - a.voteCount
          : a.letterboxdScore - b.letterboxdScore || b.voteCount - a.voteCount;
      });
    }

    if (sortMode === 'release.desc') {
      return list.sort((a, b) => (b.releaseTimestamp || 0) - (a.releaseTimestamp || 0));
    }

    if (sortMode === 'release.asc') {
      return list.sort((a, b) => {
        const ta = a.releaseTimestamp || Number.MAX_SAFE_INTEGER;
        const tb = b.releaseTimestamp || Number.MAX_SAFE_INTEGER;
        return ta - tb;
      });
    }

    if (sortMode === 'title.asc') {
      return list.sort((a, b) => a.displayTitle.localeCompare(b.displayTitle));
    }

    return list.sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
  }

  /* ---------- TMDB Fetch (with AbortSignal, Timeout & Retry) ---------- */
  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  async function tmdbFetch(path, params = {}, skipCache = false, signal = null) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const apiKey = getTmdbKey();
    const useProxy = !apiKey && Boolean(CFG.TMDB_PROXY_BASE);
    if (!apiKey && !useProxy) throw new Error('NO_TMDB_KEY');

    const normalizedPath = String(path || '').startsWith('/') ? path : `/${path}`;
    const url = useProxy
      ? new URL(`${CFG.TMDB_PROXY_BASE}${normalizedPath}`, window.location.origin)
      : new URL(`${CFG.TMDB_BASE_URL}${normalizedPath}`);
    if (!useProxy) {
      url.searchParams.set('api_key', apiKey);
    }
    url.searchParams.set('language', 'en-US');

    Object.entries(params).forEach(([k, v]) => {
      if (v !== '' && v !== null && v !== undefined) url.searchParams.set(k, String(v));
    });

    const cacheKey = `${normalizedPath}?${url.searchParams.toString().replace(apiKey || '__NOKEY__', 'KEY')}`;
    if (!skipCache) {
      const cached = readCache(cacheKey);
      if (cached) return cached;
    }

    let lastErr = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      const onOuterAbort = () => controller.abort();
      signal?.addEventListener('abort', onOuterAbort, { once: true });

      try {
        const res = await fetch(url.toString(), { signal: controller.signal });
        clearTimeout(timer);
        signal?.removeEventListener('abort', onOuterAbort);

        if (res.status === 429 || res.status >= 500) {
          lastErr = new Error(`TMDB Error ${res.status}`);
          if (attempt < 1) await sleep(350);
          continue;
        }
        if (!res.ok) throw new Error(`TMDB Error ${res.status}`);
        const data = await res.json();
        writeCache(cacheKey, data);
        return data;
      } catch (err) {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onOuterAbort);
        if (signal?.aborted) throw err;
        lastErr = err;
        if (attempt < 1) await sleep(300);
      }
    }
    throw lastErr || new Error('Network request failed');
  }

  async function fetchByIds(ids, mediaType = 'movie', signal = null) {
    const settled = await Promise.allSettled(ids.map((id) => tmdbFetch(`/${mediaType}/${id}`, {}, false, signal)));
    return settled
      .filter((r) => r.status === 'fulfilled' && r.value?.id)
      .map((r) => enrichMediaItem(r.value, mediaType));
  }

  async function fetchCollection(collection) {
    if (collection.type === 'ids') return fetchByIds(collection.ids, collection.mediaType);
    if (collection.type === 'endpoint') {
      const data = await tmdbFetch(collection.endpoint);
      return (data.results || []).slice(0, 14).map((i) => enrichMediaItem(i, collection.mediaType));
    }
    const data = await tmdbFetch(`/discover/${collection.mediaType}`, collection.params);
    return (data.results || []).slice(0, 14).map((i) => enrichMediaItem(i, collection.mediaType));
  }

  async function fetchHeroSpotlight() {
    const trending = await tmdbFetch('/trending/all/week');
    return (trending.results || [])
      .filter((i) => (i.media_type === 'movie' || i.media_type === 'tv') && i.backdrop_path)
      .slice(0, 6)
      .map((i) => enrichMediaItem(i));
  }

  async function fetchDetails(mediaType, id) {
    const data = await tmdbFetch(`/${mediaType}/${id}`, {
      append_to_response: 'credits,videos,watch/providers,external_ids'
    });
    return enrichMediaItem(data, mediaType);
  }

  async function searchMulti(query, page = 1, signal = null) {
    const data = await tmdbFetch('/search/multi', { query, page, include_adult: false }, false, signal);
    const filtered = (data.results || [])
      .filter((i) => i.media_type === 'movie' || i.media_type === 'tv')
      .map((i) => enrichMediaItem(i));
    return { results: filtered, total_pages: data.total_pages || 1, total_results: filtered.length };
  }

  async function searchPerson(query) {
    if (!query || query.trim().length < 2) return [];
    const data = await tmdbFetch('/search/person', { query: query.trim() });
    return (data.results || []).slice(0, 7);
  }

  async function searchCompany(query) {
    if (!query || query.trim().length < 2) return [];
    const data = await tmdbFetch('/search/company', { query: query.trim() });
    return (data.results || []).slice(0, 7);
  }

  /* ---------- Filter Studio Discovery with AND / OR Logic & Expanded Filters ---------- */
  async function discoverWithFilters(filters, page = 1, signal = null) {
    const isRatingSort = ['imdb.desc', 'imdb.asc', 'letterboxd.desc', 'letterboxd.asc'].includes(filters.sort);
    const genreSep = filters.genreLogic === 'OR' ? '|' : ',';
    const castSep = filters.castLogic === 'OR' ? '|' : ',';
    const dirSep = filters.directorLogic === 'OR' ? '|' : ',';
    const studioSep = filters.studioLogic === 'OR' ? '|' : ',';

    // Curated Prestige / Awards pools
    if (filters.awards && filters.awards !== 'all' && page === 1 && filters.format === 'movie') {
      const poolIds = Object.hasOwn(CFG.PRESTIGE_IDS, filters.awards) ? CFG.PRESTIGE_IDS[filters.awards] : [];
      let items = await fetchByIds(poolIds, 'movie', signal);
      items = applyLocalFilters(items, filters);

      if (filters.cast.length || filters.directors.length) {
        const detailed = await Promise.all(items.map((it) => fetchDetails('movie', it.id)));
        items = detailed.filter((d) => {
          const castIds = (d.credits?.cast || []).map((c) => c.id);
          const dirIds = (d.credits?.crew || []).filter((c) => c.job === 'Director').map((c) => c.id);

          const castOk = !filters.cast.length
            ? true
            : filters.castLogic === 'OR'
            ? filters.cast.some((p) => castIds.includes(p.id))
            : filters.cast.every((p) => castIds.includes(p.id));

          const dirOk = !filters.directors.length
            ? true
            : filters.directorLogic === 'OR'
            ? filters.directors.some((p) => dirIds.includes(p.id))
            : filters.directors.every((p) => dirIds.includes(p.id));

          return castOk && dirOk;
        });
      }

      const sorted = sortAndSanitize(items, filters.sort);
      return { results: sorted, total_pages: 1, total_results: sorted.length };
    }

    const isTv = filters.format === 'tv' || filters.format === 'miniseries';
    const mediaType = isTv ? 'tv' : 'movie';
    const params = { page, include_adult: false };

    if (filters.format === 'miniseries') {
      params.with_type = '2'; // TMDB TV type 2 = Miniseries
    }

    if (filters.sort === 'imdb.desc' || filters.sort === 'letterboxd.desc') {
      params.sort_by = 'vote_average.desc';
      params['vote_count.gte'] = isTv ? 180 : 350;
      params['vote_average.gte'] = 0.5;
    } else if (filters.sort === 'imdb.asc' || filters.sort === 'letterboxd.asc') {
      params.sort_by = 'vote_average.asc';
      params['vote_count.gte'] = isTv ? 120 : 250;
      params['vote_average.gte'] = 0.5;
    } else if (filters.sort === 'release.desc') {
      params.sort_by = isTv ? 'first_air_date.desc' : 'primary_release_date.desc';
      params[isTv ? 'first_air_date.lte' : 'primary_release_date.lte'] = new Date().toISOString().slice(0, 10);
      params['vote_count.gte'] = 10;
    } else if (filters.sort === 'release.asc') {
      params.sort_by = isTv ? 'first_air_date.asc' : 'primary_release_date.asc';
      params[isTv ? 'first_air_date.gte' : 'primary_release_date.gte'] = '1920-01-01';
      params['vote_count.gte'] = 25;
    } else if (filters.sort === 'title.asc') {
      params.sort_by = isTv ? 'name.asc' : 'original_title.asc';
      params['vote_count.gte'] = 30;
    } else {
      params.sort_by = 'popularity.desc';
      params['vote_count.gte'] = filters.minImdb > 0 || filters.minLetterboxd > 0 ? 50 : 10;
    }

    // Format + Genre AND / OR handling
    const mapGenreForType = (gId) => {
      if (!isTv) return gId;
      const found = CFG.GENRES.find((g) => g.id === gId);
      return found?.tvId || gId;
    };
    const mappedGenres = filters.genres.map(mapGenreForType);

    let postFilterOrGenres = false;
    if (filters.format === 'anime') {
      params.with_original_language = 'ja';
      if (mappedGenres.length && filters.genreLogic === 'OR') {
        params.with_genres = '16';
        postFilterOrGenres = true;
      } else {
        params.with_genres = [...new Set([16, ...mappedGenres])].join(',');
      }
    } else if (filters.format === 'documentary') {
      if (mappedGenres.length && filters.genreLogic === 'OR') {
        params.with_genres = '99';
        postFilterOrGenres = true;
      } else {
        params.with_genres = [...new Set([99, ...mappedGenres])].join(',');
      }
    } else if (mappedGenres.length) {
      params.with_genres = [...new Set(mappedGenres)].join(genreSep);
    }

    // Mood & Vibe filter (TMDB keywords + smart genre fallback)
    const selectedMoodObjs = (filters.moods || [])
      .map((id) => CFG.MOODS.find((m) => m.id === id))
      .filter(Boolean);
    if (selectedMoodObjs.length) {
      const kwIds = [...new Set(selectedMoodObjs.flatMap((m) => m.keywords || []))];
      if (kwIds.length) {
        params.with_keywords = kwIds.join(filters.moodLogic === 'AND' && selectedMoodObjs.length > 1 ? ',' : '|');
      }
    }

    if (filters.language) params.with_original_language = filters.language;

    const minTmdbFloor = Math.max(
      filters.minImdb > 0 ? Math.max(0, filters.minImdb - 0.3) : 0,
      filters.minLetterboxd > 0 ? Math.max(0, filters.minLetterboxd * 2 - 0.4) : 0
    );
    if (minTmdbFloor > 0) {
      params['vote_average.gte'] = minTmdbFloor.toFixed(1);
      params['vote_count.gte'] = Math.max(params['vote_count.gte'] || 0, 35);
    }

    // Discovery Tier (Blockbusters / Hidden Gems / Critics' Cult)
    if (filters.tier === 'blockbusters') {
      params['vote_count.gte'] = Math.max(params['vote_count.gte'] || 0, isTv ? 900 : 2500);
    } else if (filters.tier === 'hidden_gems') {
      params['vote_average.gte'] = Math.max(Number(params['vote_average.gte'] || 0), 7.3).toFixed(1);
      params['vote_count.gte'] = 45;
      params['vote_count.lte'] = isTv ? 800 : 1400;
    } else if (filters.tier === 'critics_cult') {
      params['vote_average.gte'] = Math.max(Number(params['vote_average.gte'] || 0), 7.8).toFixed(1);
      params['vote_count.gte'] = Math.max(params['vote_count.gte'] || 0, 300);
    }

    // Content Certification (Movies)
    if (!isTv && filters.certification && filters.certification !== 'all') {
      params.certification_country = 'US';
      if (filters.certification === 'R') {
        params.certification = 'R';
      } else {
        params['certification.lte'] = filters.certification;
      }
    }

    // Cast & Directors with AND / OR
    if (!isTv) {
      if (filters.cast.length) params.with_cast = filters.cast.map((p) => p.id).join(castSep);
      if (filters.directors.length) params.with_crew = filters.directors.map((p) => p.id).join(dirSep);
    } else if (filters.cast.length || filters.directors.length) {
      const tvList = await resolveTvByPeople(filters, signal);
      const filtered = applyLocalFilters(tvList, filters);
      const sorted = sortAndSanitize(filtered, filters.sort);
      return { results: sorted, total_pages: 1, total_results: sorted.length };
    }

    // Studios & Networks with AND / OR
    const companies = filters.studios.filter((s) => !s.isNetwork).map((s) => s.id);
    const networks = filters.studios.filter((s) => s.isNetwork).map((s) => s.id);
    if (companies.length) params.with_companies = companies.join(studioSep);
    if (networks.length && isTv) params.with_networks = networks.join(studioSep);

    // Era / Year
    if (filters.yearFrom) params[isTv ? 'first_air_date.gte' : 'primary_release_date.gte'] = `${filters.yearFrom}-01-01`;
    if (filters.yearTo) params[isTv ? 'first_air_date.lte' : 'primary_release_date.lte'] = `${filters.yearTo}-12-31`;

    // Runtime & Streaming (Region-aware!)
    if (filters.maxRuntime && filters.maxRuntime < 240) params['with_runtime.lte'] = filters.maxRuntime;
    if (filters.providers.length) {
      params.with_watch_providers = filters.providers.join('|');
      params.watch_region = filters.watchRegion || 'US';
    }

    let data = await tmdbFetch(`/discover/${mediaType}`, params, false, signal);

    // Graceful fallback if strict mood keywords returned very few titles: broaden using mood genres
    if (selectedMoodObjs.length && (data.results || []).length < 4 && params.with_keywords) {
      const fallbackParams = { ...params };
      delete fallbackParams.with_keywords;
      const moodGenres = [...new Set(selectedMoodObjs.flatMap((m) => m.genres || []).map(mapGenreForType))];
      if (moodGenres.length && !fallbackParams.with_genres) {
        fallbackParams.with_genres = moodGenres.join('|');
      }
      data = await tmdbFetch(`/discover/${mediaType}`, fallbackParams, false, signal);
    }

    if (isRatingSort && (data.results || []).length < 5 && (params['vote_count.gte'] || 0) > 25) {
      params['vote_count.gte'] = 25;
      data = await tmdbFetch(`/discover/${mediaType}`, params, false, signal);
    }

    let results = (data.results || []).map((i) => enrichMediaItem(i, mediaType));
    if (postFilterOrGenres) {
      results = results.filter((it) => {
        const gIds = it.genre_ids || [];
        return mappedGenres.some((g) => gIds.includes(g));
      });
    }
    results = applyLocalFilters(results, filters);
    results = sortAndSanitize(results, filters.sort);

    return {
      results,
      total_pages: Math.min(data.total_pages || 1, 20),
      total_results: data.total_results || results.length
    };
  }

  async function resolveTvByPeople(filters, signal = null) {
    const fetchSet = async (people, roleKey) => {
      if (!people.length) return null;
      const responses = await Promise.all(people.slice(0, 4).map((p) => tmdbFetch(`/person/${p.id}/tv_credits`, {}, false, signal)));
      const maps = responses.map((r) => {
        const m = new Map();
        (r[roleKey] || []).forEach((show) => m.set(show.id, show));
        return m;
      });
      const logic = roleKey === 'cast' ? filters.castLogic : filters.directorLogic;
      if (logic === 'AND') {
        const first = maps[0];
        const out = new Map();
        first.forEach((show, id) => {
          if (maps.every((m) => m.has(id))) out.set(id, show);
        });
        return out;
      }
      const union = new Map();
      maps.forEach((m) => m.forEach((show, id) => union.set(id, show)));
      return union;
    };

    const castMap = await fetchSet(filters.cast, 'cast');
    const crewMap = await fetchSet(filters.directors, 'crew');

    let combined = new Map();
    if (castMap && crewMap) {
      castMap.forEach((show, id) => {
        if (crewMap.has(id)) combined.set(id, show);
      });
    } else {
      combined = castMap || crewMap || new Map();
    }
    return [...combined.values()].map((s) => enrichMediaItem(s, 'tv'));
  }

  function applyLocalFilters(items, filters) {
    return items.filter((item) => {
      if (filters.minImdb > 0 && (!item.hasImdb || item.imdbScore < filters.minImdb)) return false;
      if (filters.minLetterboxd > 0 && (!item.hasLetterboxd || item.letterboxdScore < filters.minLetterboxd)) return false;
      if (filters.language && item.original_language !== filters.language) return false;
      const yearNum = Number(item.displayYear);
      if (filters.yearFrom && yearNum > 0 && yearNum < Number(filters.yearFrom)) return false;
      if (filters.yearTo && yearNum > 0 && yearNum > Number(filters.yearTo)) return false;
      if (filters.genres.length && (item.genres || item.genre_ids)) {
        const ids = item.genres ? item.genres.map((g) => g.id) : item.genre_ids;
        const isTvItem = item.media_type === 'tv';
        const matchGenre = (gId) => {
          if (ids.includes(gId)) return true;
          if (isTvItem) {
            const mapped = CFG.GENRES.find((g) => g.id === gId)?.tvId;
            if (mapped && ids.includes(mapped)) return true;
          }
          return false;
        };
        const ok =
          filters.genreLogic === 'OR'
            ? filters.genres.some(matchGenre)
            : filters.genres.every(matchGenre);
        if (!ok) return false;
      }
      if (filters.tier === 'hidden_gems' && item.voteCount > 1600) return false;
      if (filters.tier === 'blockbusters' && item.voteCount < 900) return false;
      return true;
    });
  }

  /* ---------- Google Gemini Search Grounding ---------- */
  function parseOutermostJson(text) {
    const s = String(text || '');
    const candidates = [];
    const objStart = s.indexOf('{');
    const objEnd = s.lastIndexOf('}');
    if (objStart !== -1 && objEnd > objStart) candidates.push([objStart, objEnd]);
    const arrStart = s.indexOf('[');
    const arrEnd = s.lastIndexOf(']');
    if (arrStart !== -1 && arrEnd > arrStart) candidates.push([arrStart, arrEnd]);
    candidates.sort((a, b) => a[0] - b[0]);
    for (const [start, end] of candidates) {
      try {
        return JSON.parse(s.slice(start, end + 1));
      } catch {
        // try next delimiter block
      }
    }
    return null;
  }

  async function geminiGroundedJson(promptText, cacheKey) {
    const geminiKey = getGeminiKey();
    if (!geminiKey) return null;

    if (cacheKey) {
      const cached = readCache(cacheKey);
      if (cached) return cached;
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${CFG.GEMINI_MODEL}:generateContent?key=${encodeURIComponent(geminiKey)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: promptText }] }],
        tools: [{ google_search: {} }],
        generationConfig: { temperature: 0.2 }
      })
    });

    if (!res.ok) return null;
    const payload = await res.json();
    const rawText = payload?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n') || '';
    const parsed = parseOutermostJson(rawText);
    if (parsed === null) return null;
    if (cacheKey) writeCache(cacheKey, parsed);
    return parsed;
  }

  async function aiNaturalLanguageDiscover(userPrompt) {
    const prompt = `You are a film archivist. Using Google Search to verify facts, return a JSON array of up to 10 exact movie or TV series recommendations matching: "${userPrompt}".
Return ONLY valid JSON with objects containing: {"title": string, "year": number, "media_type": "movie" | "tv", "reason": string}.`;

    const recs = await geminiGroundedJson(prompt, `ai_discover_${userPrompt.toLowerCase()}`);
    if (!Array.isArray(recs) || !recs.length) return null;

    const resolved = [];
    for (const rec of recs.slice(0, 10)) {
      try {
        const search = await tmdbFetch(`/search/${rec.media_type === 'tv' ? 'tv' : 'movie'}`, {
          query: rec.title,
          year: rec.media_type === 'tv' ? undefined : rec.year
        });
        const match = (search.results || [])[0];
        if (match) {
          resolved.push({
            ...enrichMediaItem(match, rec.media_type === 'tv' ? 'tv' : 'movie'),
            aiReason: rec.reason || ''
          });
        }
      } catch {
        // skip
      }
    }
    return resolved;
  }

  async function verifyTitlePrestige(title, year, mediaType) {
    const prompt = `Verify the exact IMDb rating (out of 10), Letterboxd rating (out of 5), and major awards won (Oscars, Emmys, Golden Globes, Cannes, BAFTA) for the ${mediaType} "${title}" (${year}).
Return ONLY JSON: {"imdb": number|null, "letterboxd": number|null, "awardsSummary": string}`;
    return geminiGroundedJson(prompt, `verify_${mediaType}_${title}_${year}`);
  }

  /* ---------- Error-153-Free YouTube Trailer Builder ---------- */
  const YOUTUBE_KEY_RE = /^[A-Za-z0-9_-]{6,20}$/;

  function extractYouTubeVideos(details) {
    const list = details?.videos?.results || [];
    const yt = list.filter((v) => v.site === 'YouTube' && typeof v.key === 'string' && YOUTUBE_KEY_RE.test(v.key));
    const rank = (v) => (v.type === 'Trailer' && v.official ? 0 : v.type === 'Trailer' ? 1 : v.type === 'Teaser' ? 2 : 3);
    return yt.sort((a, b) => rank(a) - rank(b));
  }

  function buildSafeTrailerIframe(youtubeKey, title) {
    const safeKey = typeof youtubeKey === 'string' && YOUTUBE_KEY_RE.test(youtubeKey) ? youtubeKey : '';
    const iframe = document.createElement('iframe');
    iframe.src = safeKey
      ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(safeKey)}?autoplay=1&rel=0&modestbranding=1&playsinline=1`
      : 'about:blank';
    iframe.title = `${String(title || 'Trailer')} — Official Trailer`;
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    iframe.allowFullscreen = true;
    return iframe;
  }

  return {
    getTmdbKey,
    getGeminiKey,
    hasTmdbKey,
    clearCache,
    sortAndSanitize,
    fetchCollection,
    fetchHeroSpotlight,
    fetchDetails,
    searchMulti,
    searchPerson,
    searchCompany,
    discoverWithFilters,
    aiNaturalLanguageDiscover,
    verifyTitlePrestige,
    extractYouTubeVideos,
    buildSafeTrailerIframe
  };
})();
