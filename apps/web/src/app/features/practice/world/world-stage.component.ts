import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, effect, inject, viewChild } from '@angular/core';
import { AdventureStore } from '../../../stores/adventure.store';
import { WorldEngine } from '../../../game-engine/world-engine.service';
import { MotionPreference } from '../../../core/services/motion-preference';

/**
 * Hosts the Pixi canvas. Server and first client render produce the same static poster
 * (the approved panorama) so hydration is stable; Pixi starts after the first browser render.
 */
@Component({
  selector: 'bla-world-stage',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'absolute inset-0 block' },
  template: `
    <div
      class="absolute inset-0 bg-cover bg-center"
      style="background-image: url('/assets/worlds/bucket-list/maps/world-panorama.webp')"
      aria-hidden="true"
    ></div>
    <div #host class="absolute inset-0 transition-opacity duration-700" [class.opacity-0]="!engine.ready()"></div>
    @if (!engine.ready()) {
      <div class="absolute inset-0 grid place-items-center bg-royal-900/40" role="status">
        <div class="parchment px-10 py-7 text-center">
          <p class="font-display text-2xl text-wood-700">{{ engine.failed() ?? 'Preparing the adventure…' }}</p>
          @if (!engine.failed()) {
            <img src="/assets/ui/indicators/timer.png" alt="" class="mx-auto mt-3 h-12 animate-float-soft" />
          }
        </div>
      </div>
    }
  `,
})
export class WorldStageComponent {
  protected readonly engine = inject(WorldEngine);
  private readonly store = inject(AdventureStore);
  private readonly motion = inject(MotionPreference);
  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');

  constructor() {
    const destroyRef = inject(DestroyRef);
    let destroyed = false;
    destroyRef.onDestroy(() => {
      destroyed = true;
      this.engine.destroy();
    });

    afterNextRender(async () => {
      try {
        const { WorldRenderer } = await import('../../../game-engine/renderer/world-renderer');
        if (destroyed) return;
        const renderer = new WorldRenderer(
          this.store.world,
          {
            onArrive: (id) => {
              this.store.traveling.set(false);
              this.store.arrive(id);
            },
            onLockedSelected: (id) => this.store.notice.set(`${this.store.byId(id)?.title} is locked — complete the previous dream first.`),
          },
          { reducedMotion: this.motion.reduced(), quality: this.motion.lowPower() ? 'low' : 'high' },
        );
        this.engine.attach(renderer);
        await renderer.init(this.host().nativeElement);
        if (destroyed) return;
        renderer.setStatuses(this.store.statuses());
        renderer.placeAt(this.store.standingAt());
        this.engine.markReady();
      } catch (err) {
        console.error(err);
        this.engine.failed.set('This device could not start the 2D renderer (WebGL). Try another browser.');
      }
    });

    effect(() => {
      const statuses = this.store.statuses();
      if (this.engine.ready()) this.engine.setStatuses(statuses);
    });
    effect(() => {
      const reducedMotion = this.motion.reduced();
      if (this.engine.ready()) this.engine.setOptions({ reducedMotion });
    });
  }
}
