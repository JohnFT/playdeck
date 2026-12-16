import { RenderMode, ServerRoute } from '@angular/ssr';

// Public shells are prerendered. Session routes are server-rendered per request and contain
// no private session data in the HTML (session state arrives over the socket in the browser).
export const serverRoutes: ServerRoute[] = [
  { path: '', renderMode: RenderMode.Prerender },
  { path: 'practice', renderMode: RenderMode.Prerender },
  { path: 'join', renderMode: RenderMode.Prerender },
  { path: 'host', renderMode: RenderMode.Prerender },
  { path: '**', renderMode: RenderMode.Server, headers: { 'Cache-Control': 'private, no-store' } },
];
