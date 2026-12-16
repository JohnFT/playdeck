import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

/** localStorage wrapper that is a no-op on the server and tolerant of blocked storage. */
@Injectable({ providedIn: 'root' })
export class BrowserStorage {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));

  read<T>(key: string): T | null {
    if (!this.browser) return null;
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }

  write(key: string, value: unknown): void {
    if (!this.browser) return;
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* storage unavailable — progress simply isn't kept */
    }
  }

  remove(key: string): void {
    if (!this.browser) return;
    try {
      localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  }
}
