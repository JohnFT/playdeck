import type { Ticker } from 'pixi.js';
import { gsap } from 'gsap';

/**
 * Runs GSAP from the Pixi ticker while the world is rendering, so there is a single
 * animation loop. When detached, GSAP falls back to its own ticker (DOM-only scenes).
 */
export class GsapClock {
  private ticker: Ticker | null = null;
  private readonly tick = () => gsap.updateRoot(performance.now() / 1000);

  attach(ticker: Ticker): void {
    if (this.ticker) return;
    gsap.ticker.remove(gsap.updateRoot);
    ticker.add(this.tick);
    this.ticker = ticker;
  }

  detach(): void {
    if (!this.ticker) return;
    this.ticker.remove(this.tick);
    this.ticker = null;
    gsap.ticker.add(gsap.updateRoot);
  }
}
