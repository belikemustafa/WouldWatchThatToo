// Hardened Cloudflare Pages Function — Read-Only TMDB v3 Proxy for WouldWatchThatToo
// Keeps TMDB_API_KEY server-side via Cloudflare Pages Environment Variables.

const TMDB_API_ORIGIN = 'https://api.themoviedb.org/3';

const ALLOWED_PATH_PATTERNS = [
  /^search\/(?:multi|movie|tv|person|company)$/,
  /^discover\/(?:movie|tv)$/,
  /^trending\/(?:all|movie|tv)\/(?:day|week)$/,
  /^(?:movie|tv)\/(?:top_rated|popular|now_playing|upcoming|on_the_air|airing_today)$/,
  /^(?:movie|tv)\/\d{1,10}$/,
  /^person\/\d{1,10}\/(?:movie|tv|combined)_credits$/,
];

const ALLOWED_QUERY_KEYS = new Set([
  'query',
  'include_adult',
  'page',
  'sort_by',
  'language',
  'append_to_response',
  'with_genres',
  'without_genres',
  'with_original_language',
  'with_origin_country',
  'with_cast',
  'with_crew',
  'with_people',
  'with_companies',
  'with_keywords',
  'with_type',
  'with_watch_providers',
  'watch_region',
  'vote_average.gte',
  'vote_average.lte',
  'vote_count.gte',
  'primary_release_date.gte',
  'primary_release_date.lte',
  'first_air_date.gte',
  'first_air_date.lte',
  'with_runtime.gte',
  'with_runtime.lte',
]);

const ALLOWED_APPEND_VALUES = new Set([
  'credits',
  'videos',
  'external_ids',
  'release_dates',
  'content_ratings',
  'keywords',
  'recommendations',
  'similar',
]);

function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Vary': 'Sec-Fetch-Site, Origin',
      ...(status >= 400 ? { 'Cache-Control': 'no-store' } : {}),
      ...extraHeaders,
    },
  });
}

export async function onRequest(context) {
  const { request, env, params } = context;

  if (request.method !== 'GET') {
    return jsonResponse({ error: 'Method not allowed' }, 405, { Allow: 'GET' });
  }

  if (request.url.length > 2048) {
    return jsonResponse({ error: 'URI too long' }, 414);
  }

  const incomingUrl = new URL(request.url);
  const origin = request.headers.get('Origin');
  if (origin && origin !== incomingUrl.origin) {
    return jsonResponse({ error: 'Forbidden' }, 403);
  }

  const fetchSite = request.headers.get('Sec-Fetch-Site');
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    return jsonResponse({ error: 'Forbidden' }, 403);
  }

  const apiKey = (env && env.TMDB_API_KEY ? String(env.TMDB_API_KEY) : '').trim();
  if (!apiKey) {
    return jsonResponse(
      {
        error: 'TMDB_API_KEY_NOT_CONFIGURED',
        message: 'Server TMDB_API_KEY environment variable is not configured.',
      },
      503,
      { 'Cache-Control': 'no-store' }
    );
  }

  const segments = Array.isArray(params.path) ? params.path : params.path ? [params.path] : [];
  const tmdbPath = segments.join('/');
  if (!tmdbPath || !ALLOWED_PATH_PATTERNS.some((re) => re.test(tmdbPath))) {
    return jsonResponse({ error: 'Endpoint not allowed' }, 400);
  }

  const upstreamParams = new URLSearchParams();
  upstreamParams.set('api_key', apiKey);

  let paramCount = 0;
  for (const [key, rawVal] of incomingUrl.searchParams.entries()) {
    paramCount += 1;
    if (paramCount > 30) break;
    if (!ALLOWED_QUERY_KEYS.has(key)) continue;
    const val = String(rawVal || '').slice(0, 180).trim();
    if (!val) continue;

    if (key === 'append_to_response') {
      const safeParts = val
        .split(',')
        .map((p) => p.trim())
        .filter((p) => ALLOWED_APPEND_VALUES.has(p));
      if (safeParts.length) upstreamParams.set(key, safeParts.join(','));
      continue;
    }

    if (key === 'page') {
      const pageNum = parseInt(val, 10);
      if (Number.isFinite(pageNum) && pageNum >= 1 && pageNum <= 50) {
        upstreamParams.set(key, String(pageNum));
      }
      continue;
    }

    if (key === 'include_adult') {
      upstreamParams.set(key, 'false');
      continue;
    }

    upstreamParams.set(key, val);
  }

  const upstreamUrl = `${TMDB_API_ORIGIN}/${tmdbPath}?${upstreamParams.toString()}`;
  const cacheTtl = tmdbPath.startsWith('search/') ? 300 : 3600;

  try {
    const upstreamRes = await fetch(upstreamUrl, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
      cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': cacheTtl, '400-599': 0 } },
    });
    const bodyText = await upstreamRes.text();
    return new Response(bodyText, {
      status: upstreamRes.status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': upstreamRes.ok ? `public, max-age=${cacheTtl}` : 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Cross-Origin-Resource-Policy': 'same-origin',
        'Vary': 'Sec-Fetch-Site, Origin',
      },
    });
  } catch (_err) {
    return jsonResponse({ error: 'Upstream TMDB request failed' }, 502, { 'Cache-Control': 'no-store' });
  }
}
