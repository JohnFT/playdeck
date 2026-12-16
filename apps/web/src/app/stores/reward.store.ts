import { Injectable, computed, inject, signal } from '@angular/core';
import type { RewardConfig } from '@bla/game-models';
import { BrowserStorage } from '../core/services/browser-storage';

const KEY = 'bla.practice.rewards.v1';

interface Saved {
  xp: number;
  coins: number;
  stars: number;
  inventory: string[];
}

/** XP, coins, stars and the collectible inventory. */
@Injectable()
export class RewardStore {
  private readonly storage = inject(BrowserStorage);
  readonly xp = signal(0);
  readonly coins = signal(0);
  readonly stars = signal(0);
  readonly inventory = signal<readonly string[]>([]);
  readonly level = computed(() => 1 + Math.floor(this.xp() / 2500));

  constructor() {
    const s = this.storage.read<Saved>(KEY);
    if (s) {
      this.xp.set(s.xp);
      this.coins.set(s.coins);
      this.stars.set(s.stars);
      this.inventory.set(s.inventory);
    }
  }

  addPoints(points: number): void {
    this.xp.update((x) => x + points);
    this.coins.update((c) => c + Math.round(points / 100));
    this.persist();
  }

  grant(rewards: readonly RewardConfig[], stars: number): void {
    this.inventory.update((inv) => [...new Set([...inv, ...rewards.map((r) => r.id)])]);
    this.stars.update((s) => s + stars);
    this.persist();
  }

  has(id: string): boolean {
    return this.inventory().includes(id);
  }

  reset(): void {
    this.xp.set(0);
    this.coins.set(0);
    this.stars.set(0);
    this.inventory.set([]);
    this.storage.remove(KEY);
  }

  private persist(): void {
    this.storage.write(KEY, { xp: this.xp(), coins: this.coins(), stars: this.stars(), inventory: [...this.inventory()] } satisfies Saved);
  }
}
