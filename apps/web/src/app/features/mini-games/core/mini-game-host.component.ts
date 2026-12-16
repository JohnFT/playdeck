import { ChangeDetectionStrategy, Component, Type, effect, forwardRef, input, output, signal } from '@angular/core';
import { NgComponentOutlet } from '@angular/common';
import type { MiniGameConfig, QuestionDefinition } from '@bla/game-models';
import { MiniGameContext, type MiniGameResult } from './mini-game-engine';
import { resolveMiniGame } from './mini-game-registry';

/** Resolves the mini-game from the registry and renders it inside a framed parchment panel. */
@Component({
  selector: 'bla-mini-game-host',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgComponentOutlet],
  providers: [{ provide: MiniGameContext, useExisting: forwardRef(() => MiniGameHostComponent) }],
  template: `
    <section class="parchment-framed mx-auto flex h-full w-full max-w-5xl flex-col px-[7%] pb-[6%] pt-[9%]" [attr.aria-label]="config().title">
      <header class="mb-3 text-center">
        <h2 class="font-display text-3xl text-royal-700 sm:text-4xl">{{ config().title }}</h2>
        <p class="font-bold text-wood-700">{{ config().description }}</p>
        @if (fallback()) {
          <p class="mx-auto mt-1 inline-block rounded-full bg-royal-700/10 px-3 py-0.5 text-xs font-bold text-royal-700">Prototype: question mode — the full {{ config().title }} game is on the backlog</p>
        }
      </header>
      <div class="min-h-0 flex-1 overflow-y-auto px-1 pb-2">
        @if (component(); as c) {
          @for (k of [config().id]; track k) {
            <ng-container *ngComponentOutlet="c" />
          }
        }
      </div>
    </section>
  `,
})
export class MiniGameHostComponent extends MiniGameContext {
  readonly config = input.required<MiniGameConfig>();
  readonly questionSet = input.required<readonly QuestionDefinition[]>();
  readonly finished = output<MiniGameResult>();

  protected readonly component = signal<Type<unknown> | null>(null);
  protected readonly fallback = signal(false);

  get game(): MiniGameConfig {
    return this.config();
  }
  get questions(): readonly QuestionDefinition[] {
    return this.questionSet();
  }

  constructor() {
    super();
    effect(async () => {
      const { load, fallback } = resolveMiniGame(this.config().type);
      this.fallback.set(fallback);
      this.component.set(null);
      this.component.set(await load());
    });
  }

  finish(result: MiniGameResult): void {
    this.finished.emit(result);
  }
}
