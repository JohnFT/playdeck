import { Injectable, computed, inject, signal } from '@angular/core';
import { BUCKET_LIST_WORLD } from '@bla/adventure-config';
import type { CharacterOutfit, CheckpointConfig } from '@bla/game-models';
import { type CheckpointStatus, checkpointStatus, nextCheckpoint } from '@bla/game-rules';
import { BrowserStorage } from '../core/services/browser-storage';

const PRACTICE_KEY = 'bla.practice.adventure.v1';

interface Saved {
  completed: string[];
  standingAt: string | null;
}

/** World-level progression for one adventure run (practice mode). */
@Injectable()
export class AdventureStore {
  private readonly storage = inject(BrowserStorage);
  private key = PRACTICE_KEY;
  readonly world = BUCKET_LIST_WORLD;

  readonly completed = signal<ReadonlySet<string>>(new Set());
  /** Node the character currently stands on (null = on the path). */
  readonly standingAt = signal<string | null>(null);
  /** Checkpoint whose close-up is open. */
  readonly activeId = signal<string | null>(null);
  readonly traveling = signal(false);
  readonly notice = signal<string | null>(null);

  readonly checkpoints = this.world.checkpoints;
  readonly dreams = this.checkpoints.filter((c) => !c.isFinal);

  readonly statuses = computed<ReadonlyMap<string, CheckpointStatus>>(() => {
    const done = this.completed();
    return new Map(this.checkpoints.map((c) => [c.id, checkpointStatus(c, done)]));
  });
  readonly next = computed(() => nextCheckpoint(this.checkpoints, this.completed()));
  readonly active = computed(() => this.byId(this.activeId()));
  readonly standing = computed(() => this.byId(this.standingAt()));
  readonly completedDreams = computed(() => this.dreams.filter((d) => this.completed().has(d.id)).length);
  readonly outfit = computed<CharacterOutfit>(() => this.active()?.characterOutfit ?? 'formal');

  constructor() {
    this.load();
  }

  /** Live sessions keep their own progress, separate from practice mode. */
  useStorageKey(key: string): void {
    this.key = key;
    this.load();
  }

  /** The server is authoritative in live mode. */
  syncCompleted(ids: readonly string[]): void {
    const cur = this.completed();
    if (ids.length === cur.size && ids.every((i) => cur.has(i))) return;
    this.completed.set(new Set(ids));
    this.persist();
  }

  private load(): void {
    const saved = this.storage.read<Saved>(this.key);
    if (saved) {
      const ids = new Set(this.checkpoints.map((c) => c.id));
      this.completed.set(new Set(saved.completed.filter((id) => ids.has(id))));
      this.standingAt.set(saved.standingAt && ids.has(saved.standingAt) ? saved.standingAt : null);
    }
  }

  byId(id: string | null): CheckpointConfig | null {
    return id ? (this.checkpoints.find((c) => c.id === id) ?? null) : null;
  }

  statusOf(id: string): CheckpointStatus {
    return this.statuses().get(id) ?? 'locked';
  }

  arrive(id: string | null): void {
    this.standingAt.set(id);
    this.persist();
  }

  open(id: string): void {
    if (this.statusOf(id) === 'locked') return;
    this.activeId.set(id);
  }

  close(): void {
    this.activeId.set(null);
  }

  complete(id: string): void {
    this.completed.update((s) => new Set([...s, id]));
    this.persist();
  }

  reset(): void {
    this.completed.set(new Set());
    this.standingAt.set(null);
    this.activeId.set(null);
    this.storage.remove(this.key);
  }

  private persist(): void {
    this.storage.write(this.key, { completed: [...this.completed()], standingAt: this.standingAt() } satisfies Saved);
  }
}
