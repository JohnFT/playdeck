import { Injectable, signal } from '@angular/core';
import type { CheckpointStatus } from '@bla/game-rules';
import type { CharacterOutfit } from '@bla/game-models';
import type { WorldOptions, WorldRenderer } from './renderer/world-renderer';

/**
 * Angular-facing facade over the Pixi renderer. The renderer itself is loaded lazily in the
 * browser; until then every call is a safe no-op so SSR and early clicks never crash.
 */
@Injectable()
export class WorldEngine {
  private renderer: WorldRenderer | null = null;
  readonly ready = signal(false);
  readonly failed = signal<string | null>(null);

  private pending: WorldRenderer | null = null;

  /** Registers the renderer; it only receives commands once `markReady()` is called. */
  attach(r: WorldRenderer): void {
    this.pending = r;
  }

  markReady(): void {
    this.renderer = this.pending;
    this.ready.set(true);
  }

  travelTo(id: string): Promise<void> {
    return this.renderer?.travelTo(id) ?? Promise.resolve();
  }
  placeAt(id: string | null): void {
    this.renderer?.placeAt(id);
  }
  zoomInto(id: string): Promise<void> {
    return this.renderer?.zoomInto(id) ?? Promise.resolve();
  }
  zoomOut(): Promise<void> {
    return this.renderer?.zoomOut() ?? Promise.resolve();
  }
  celebrate(): void {
    this.renderer?.celebrate();
  }
  setStatuses(s: ReadonlyMap<string, CheckpointStatus>): void {
    this.renderer?.setStatuses(s);
  }
  setOutfit(o: CharacterOutfit): void {
    this.renderer?.setOutfit(o);
  }
  setPaused(p: boolean): void {
    this.renderer?.setPaused(p);
  }
  setOptions(o: Partial<WorldOptions>): void {
    this.renderer?.setOptions(o);
  }
  destroy(): void {
    (this.renderer ?? this.pending)?.destroy();
    this.renderer = null;
    this.pending = null;
    this.ready.set(false);
  }
}
