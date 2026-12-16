import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

@Injectable({ providedIn: 'root' })
export class MotionPreference {
  private readonly system = signal(false);
  /** null = follow the OS setting. */
  readonly override = signal<boolean | null>(null);
  readonly reduced = computed(() => this.override() ?? this.system());
  readonly lowPower = signal(false);

  constructor() {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return;
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    this.system.set(mq.matches);
    mq.addEventListener('change', (e) => this.system.set(e.matches));
    const nav = navigator as Navigator & { deviceMemory?: number };
    this.lowPower.set((nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 2);
  }

  toggle(): void {
    this.override.set(!this.reduced());
  }
}
