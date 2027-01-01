/**
 * Free Cloudflare Worker CORS Relay for NVIDIA NIM (integrate.api.nvidia.com/v1)
 *
 * Why: NVIDIA's integrate.api.nvidia.com omits Access-Control-Allow-Origin headers,
 * so mobile browsers (Safari on iPhone Duo) block direct fetch() calls from GitHub Pages.
 *
 * Setup (2 minutes, free tier = 100,000 requests/day):
 * 1. Open https://dash.cloudflare.com -> Workers & Pages -> Create Worker.
 * 2. Paste this file and click Deploy.
 * 3. Copy your worker URL (e.g. https://nvidia-nim-proxy.<you>.workers.dev/v1)
 *    into LifeApp -> Settings -> NVIDIA NIM -> Endpoint / CORS Proxy URL.
 */

const UPSTREAM = 'https://integrate.api.nvidia.com';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept',
  'Access-Control-Max-Age': '86400',
};

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const targetPath = url.pathname.startsWith('/v1')
      ? url.pathname
      : `/v1${url.pathname}`;
    const targetUrl = `${UPSTREAM}${targetPath}${url.search}`;

    const headers = new Headers();
    const auth = request.headers.get('Authorization');
    const contentType = request.headers.get('Content-Type');
    const accept = request.headers.get('Accept');
    if (auth) headers.set('Authorization', auth);
    if (contentType) headers.set('Content-Type', contentType);
    if (accept) headers.set('Accept', accept);

    const upstreamRes = await fetch(targetUrl, {
      method: request.method,
      headers,
      body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
    });

    const outHeaders = new Headers(upstreamRes.headers);
    for (const [k, v] of Object.entries(CORS_HEADERS)) {
      outHeaders.set(k, v);
    }

    return new Response(upstreamRes.body, {
      status: upstreamRes.status,
      statusText: upstreamRes.statusText,
      headers: outHeaders,
    });
  },
};
