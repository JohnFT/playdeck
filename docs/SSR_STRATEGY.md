# SSR Strategy

- `/`, `/practice`, `/join`, `/host` are **prerendered**. Other routes render on the server per request with
  `Cache-Control: private, no-store` and contain no session data.
- Pixi and GSAP are only reached through `import('…/world-renderer')` inside `afterNextRender` → never executed
  on the server (verified by e2e: SSR HTML has no `<canvas>`).
- Server and first client render are identical (static panorama poster + "Preparing the adventure…"), so
  hydration is stable; the canvas fades in when ready.
- `localStorage`, `matchMedia`, `AudioContext`, `navigator` are behind `isPlatformBrowser` (BrowserStorage,
  MotionPreference, AudioStore).
- Cleanup on leave: renderer destroys the Pixi app, kills tweens, removes key listeners, disconnects the
  ResizeObserver and unloads textures; the quiz timer clears on destroy.
- Host allowlist (SSRF protection) includes `localhost`; add LAN/production hosts with `NG_ALLOWED_HOSTS`.
