// Browser-only. Loaded with a dynamic import after first render — never imported during SSR.
import {
  AnimatedSprite,
  Application,
  Assets,
  Container,
  FederatedPointerEvent,
  Graphics,
  Sprite,
  Spritesheet,
  Text,
  Texture,
  TilingSprite,
} from 'pixi.js';
import { gsap } from 'gsap';
import type { AdventureWorld, CharacterOutfit, ParallaxLayerConfig, WorldPosition } from '@bla/game-models';
import type { CheckpointStatus } from '@bla/game-rules';
import { assetById } from '@bla/adventure-config';
import { Camera } from '../camera/camera';
import { PathTrack, buildAdventureTrack } from '../navigation/path-track';
import { GsapClock } from '../animation/gsap-clock';
import { Atmosphere } from '../particles/atmosphere';

export interface WorldCallbacks {
  /** Character stopped. `checkpointId` is set when it stopped on a node. */
  onArrive(checkpointId: string | null): void;
  /** A locked node was selected. */
  onLockedSelected?(checkpointId: string): void;
  onReady?(): void;
}

export interface WorldOptions {
  reducedMotion: boolean;
  quality: 'high' | 'low';
}

type CharacterState = 'idle' | 'walk' | 'run' | 'celebrate';

const WALK_SPEED = 190; // world units / s
const RUN_SPEED = 360;
const CHARACTER_HEIGHT = 84;
const NODE_SNAP = 14;

const url = (id: string) => assetById(id).path;

export class WorldRenderer {
  private app = new Application();
  private camera!: Camera;
  private layers: { cfg: ParallaxLayerConfig; node: Container; tiling?: TilingSprite }[] = [];
  private worldLayer = new Container(); // factor 1 — nodes, character
  private atmosphere!: Atmosphere;
  private character = new Container();
  private walkSprite!: AnimatedSprite;
  private idleSprite!: Sprite;
  private celebrateSprite!: AnimatedSprite;
  private walkFrames: Texture[] = [];
  private runFrames: Texture[] = [];
  /** Animation textures per outfit; both atlases share pixel scale and animation names. */
  private readonly outfits = new Map<CharacterOutfit, { walk: Texture[]; run: Texture[]; jump: Texture[]; idle: Texture }>();
  /** One world scale for every outfit (from the formal frame), so John keeps his size when he changes clothes. */
  private charScale = 1;
  private facing = 1;
  private charState: CharacterState = 'idle';
  private outfit: CharacterOutfit = 'formal';
  private nodes = new Map<string, { root: Container; disc: Sprite; lock: Sprite; label: Container; halo: Sprite }>();
  private textures: Record<string, Texture> = {};
  private track!: PathTrack;
  private nodeS!: Map<string, number>;
  private s = 0;
  private maxS = 0;
  private keyDir = 0;
  private travelTween: gsap.core.Tween | null = null;
  private cinematic = false;
  private paused = false;
  private clock = new GsapClock();
  private destroyed = false;
  private elapsed = 0;
  private removeKeys: (() => void) | null = null;
  private resizeObserver: ResizeObserver | null = null;

  constructor(
    private readonly world: AdventureWorld,
    private readonly cb: WorldCallbacks,
    private opts: WorldOptions,
  ) {}

  async init(host: HTMLElement): Promise<void> {
    await this.app.init({
      resizeTo: host,
      backgroundColor: 0x7cc4f5,
      antialias: this.opts.quality === 'high',
      resolution: Math.min(window.devicePixelRatio || 1, this.opts.quality === 'high' ? 2 : 1),
      autoDensity: true,
      preference: 'webgl',
    });
    if (this.destroyed) return;
    this.app.canvas.setAttribute('aria-hidden', 'true');
    this.app.canvas.style.display = 'block';
    host.appendChild(this.app.canvas);

    await Promise.all([this.loadTextures(), document.fonts?.load('24px "Lilita One"').catch(() => undefined)]);
    if (this.destroyed) return;

    const { width, height } = this.world.environment.size;
    // Allow the camera to look ~150 units above the terrain so the far layers are visible.
    this.camera = new Camera({ minX: 0, maxX: width, minY: -80, maxY: height }, 700);
    const legs = this.world.checkpoints.map((c) => ({ id: c.id, path: c.pathFromPrevious }));
    ({ track: this.track, nodeS: this.nodeS } = buildAdventureTrack(this.world.start, legs));

    this.buildLayers();
    this.buildNodes();
    this.buildCharacter();
    this.app.stage.addChild(this.worldLayer);
    this.atmosphere = new Atmosphere(this.textures['ui.effects.sparkle'], width, height, this.opts);
    this.app.stage.addChild(this.atmosphere.view);
    // Foreground goes in front of characters.
    const fg = this.layers.filter((l) => l.cfg.factorX > 1);
    for (const l of fg) this.app.stage.addChild(l.node);

    this.bindInput();
    this.resize();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(host);

    const start = this.track.pointAt(0);
    this.camera.x = start.x;
    this.camera.y = start.y;
    this.camera.clamp();

    this.clock.attach(this.app.ticker);
    this.app.ticker.add((t) => this.update(t.deltaMS / 1000));
    this.cb.onReady?.();
    if (!this.opts.reducedMotion) this.introPan();
  }

  // ------------------------------------------------------------------ public API

  setStatuses(statuses: ReadonlyMap<string, CheckpointStatus>): void {
    let max = 0;
    for (const [id, st] of statuses) {
      const n = this.nodes.get(id);
      if (!n) continue;
      n.disc.texture = this.textures[st === 'completed' ? 'ui.indicators.node-completed' : st === 'active' ? 'ui.indicators.node-active' : 'ui.indicators.node-empty'];
      n.lock.visible = st === 'locked';
      n.halo.visible = st === 'active';
      n.root.alpha = st === 'locked' ? 0.85 : 1;
      if (st !== 'locked') max = Math.max(max, this.nodeS.get(id) ?? 0);
    }
    this.maxS = max;
  }

  /** Walks (or runs, if far) to a checkpoint node. Resolves on arrival. */
  travelTo(checkpointId: string): Promise<void> {
    const target = this.nodeS.get(checkpointId);
    if (target === undefined) return Promise.resolve();
    return this.walkToS(target, true);
  }

  /** Places the character on a node without animation (restoring saved progress). */
  placeAt(checkpointId: string | null): void {
    this.s = checkpointId ? this.nodeS.get(checkpointId) ?? 0 : 0;
    const p = this.track.pointAt(this.s);
    this.character.position.set(p.x, p.y);
    this.camera.x = p.x;
    this.camera.y = p.y;
    this.camera.clamp();
  }

  /** Cinematic zoom into a checkpoint. Resolves when the screen is ready for the close-up scene. */
  async zoomInto(checkpointId: string): Promise<void> {
    const n = this.nodes.get(checkpointId);
    if (!n) return;
    this.cinematic = true;
    if (this.opts.reducedMotion) return;
    await gsap
      .timeline()
      // Clamp every frame: stations near the map's edge (English Academy) would otherwise reveal the
      // empty canvas beyond the illustration while zooming in.
      .to(this.camera, { x: n.root.x, y: n.root.y - 60, zoomFactor: 2.1, duration: 1.15, ease: 'power2.inOut', onUpdate: () => (this.camera.updateZoom(), this.camera.clamp()) })
      .then();
  }

  async zoomOut(): Promise<void> {
    if (this.opts.reducedMotion) {
      this.camera.zoomFactor = 1;
      this.camera.updateZoom();
      this.cinematic = false;
      return;
    }
    await gsap.to(this.camera, { zoomFactor: 1, duration: 0.9, ease: 'power2.out', onUpdate: () => (this.camera.updateZoom(), this.camera.clamp()) }).then();
    this.cinematic = false;
  }

  celebrate(): void {
    this.setCharState('celebrate');
    if (!this.opts.reducedMotion) gsap.fromTo(this.character, { y: this.character.y }, { y: this.character.y - 26, yoyo: true, repeat: 3, duration: 0.22, ease: 'power1.out' });
    gsap.delayedCall(1.6, () => this.charState === 'celebrate' && this.setCharState('idle'));
  }

  /** Swap John's clothes (formal ↔ cowboy); keeps the current animation state. */
  setOutfit(outfit: CharacterOutfit): void {
    const set = this.outfits.get(outfit);
    if (outfit === this.outfit || !set || !this.walkSprite) {
      this.outfit = outfit;
      return;
    }
    this.outfit = outfit;
    this.walkFrames = set.walk;
    this.runFrames = set.run;
    this.walkSprite.textures = set.walk;
    this.idleSprite.texture = set.idle;
    this.celebrateSprite.textures = set.jump;
    this.setCharState(this.charState);
  }

  get currentOutfit(): CharacterOutfit {
    return this.outfit;
  }

  setOptions(opts: Partial<WorldOptions>): void {
    this.opts = { ...this.opts, ...opts };
    this.atmosphere?.setReducedMotion(this.opts.reducedMotion);
  }

  /** Stops rendering while a DOM close-up covers the canvas (saves battery, frees GSAP). */
  setPaused(paused: boolean): void {
    if (this.paused === paused || this.destroyed) return;
    this.paused = paused;
    if (paused) {
      this.clock.detach();
      this.app.ticker.stop();
    } else {
      this.clock.attach(this.app.ticker);
      this.app.ticker.start();
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.travelTween?.kill();
    gsap.killTweensOf(this.camera);
    gsap.killTweensOf(this.character);
    this.clock.detach();
    this.removeKeys?.();
    this.resizeObserver?.disconnect();
    try {
      this.app.destroy({ removeView: true }, { children: true });
    } catch {
      /* init may not have completed */
    }
    for (const id of Object.keys(this.textures)) void Assets.unload(url(id)).catch(() => undefined);
  }

  // ------------------------------------------------------------------ build

  private async loadTextures(): Promise<void> {
    const ids = [
      ...this.world.environment.layers.map((l) => l.assetId),
      'ui.indicators.node-empty',
      'ui.indicators.node-active',
      'ui.indicators.node-completed',
      'ui.indicators.lock',
      'ui.panels.wood-plank',
      'ui.effects.glow-ring',
      'ui.effects.sparkle',
    ];
    const loaded = await Promise.all(ids.map((id) => Assets.load<Texture>(url(id))));
    ids.forEach((id, i) => (this.textures[id] = loaded[i]));
    // John — formal (extract-john.mjs) and cowboy (extract-extras.mjs) atlases with the same animation names.
    const [formal, cowboy] = await Promise.all(
      ['characters.john.formal.sprites.john-formal', 'characters.john.cowboy.sprites.john-cowboy'].map((id) => Assets.load<Spritesheet>(url(id).replace('.png', '.json'))),
    );
    for (const [name, sheet] of [['formal', formal], ['cowboy', cowboy]] as const)
      this.outfits.set(name, { walk: sheet.animations['walk'], run: sheet.animations['run'], jump: sheet.animations['jump'], idle: sheet.textures['idle-1'] });
    const start = this.outfits.get(this.outfit)!;
    this.walkFrames = start.walk;
    this.runFrames = start.run;
    this.walkSprite = new AnimatedSprite(this.walkFrames);
    this.idleSprite = new Sprite(start.idle);
    this.celebrateSprite = new AnimatedSprite(start.jump);
    this.charScale = CHARACTER_HEIGHT / formal.textures['idle-1'].height;
  }

  private buildLayers(): void {
    const { width, height } = this.world.environment.size;
    for (const cfg of [...this.world.environment.layers].sort((a, b) => a.depth - b.depth)) {
      const node = new Container();
      const tex = this.textures[cfg.assetId];
      let tiling: TilingSprite | undefined;
      if (cfg.tile) {
        const span = width * Math.max(cfg.factorX, 1) + 4000;
        tiling = new TilingSprite({ texture: tex, width: span / cfg.scale, height: tex.height });
        tiling.scale.set(cfg.scale);
        tiling.position.set(cfg.position.x - 2000, cfg.position.y);
        if (cfg.alpha !== undefined) tiling.alpha = cfg.alpha;
        node.addChild(tiling);
      } else {
        const sp = new Sprite(tex);
        sp.scale.set(cfg.scale);
        sp.position.set(cfg.position.x, cfg.position.y);
        node.addChild(sp);
        if (cfg.factorX === 1 && cfg.position.y === 0) {
          // Fade the flattened panorama's top edge into the far layers behind it.
          const mask = new Sprite(this.verticalFadeTexture(height, 40));
          mask.width = width;
          mask.height = height;
          node.addChild(mask);
          sp.mask = mask;
        }
      }
      this.layers.push({ cfg, node, tiling });
      if (cfg.factorX <= 1) this.app.stage.addChild(node);
      // Layers with factorX > 1 are added later, in front of the characters.
    }
  }

  private verticalFadeTexture(h: number, fade: number): Texture {
    const c = document.createElement('canvas');
    c.width = 2;
    c.height = h;
    const g = c.getContext('2d')!;
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(fade / h, 'rgba(255,255,255,1)');
    grad.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 2, h);
    return Texture.from(c);
  }

  private buildNodes(): void {
    for (const cp of this.world.checkpoints) {
      const root = new Container();
      root.position.set(cp.position.x, cp.position.y);
      root.zIndex = cp.position.y - 5;
      root.eventMode = 'static';
      root.cursor = 'pointer';

      const halo = new Sprite(this.textures['ui.effects.glow-ring']);
      halo.anchor.set(0.5);
      halo.width = 110;
      halo.scale.y = halo.scale.x * 0.6;
      halo.alpha = 0.8;

      const disc = new Sprite(this.textures['ui.indicators.node-empty']);
      disc.anchor.set(0.5, 0.62);
      disc.scale.set(64 / disc.texture.width);

      const lock = new Sprite(this.textures['ui.indicators.lock']);
      lock.anchor.set(0.5, 1);
      lock.scale.set(26 / lock.texture.width);
      lock.position.set(0, -14);

      const label = new Container();
      const plank = new Sprite(this.textures['ui.panels.wood-plank']);
      const text = new Text({
        text: `${cp.order}  ${cp.title}`,
        style: { fontFamily: 'Lilita One, Baloo 2, sans-serif', fontSize: 30, fill: 0xfff4d6, stroke: { color: 0x3a1f0d, width: 5 }, align: 'center' },
        resolution: 2,
      });
      text.scale.set(0.5);
      text.anchor.set(0.5);
      plank.anchor.set(0.5);
      plank.width = text.width + 30;
      plank.height = 28;
      label.addChild(plank, text);
      label.position.set(0, -104);

      root.addChild(halo, disc, lock, label);
      root.hitArea = { contains: (x: number, y: number) => x > -50 && x < 50 && y > -70 && y < 25 };
      root.on('pointertap', (e: FederatedPointerEvent) => {
        e.stopPropagation();
        void this.onNodeTap(cp.id);
      });
      this.worldLayer.addChild(root);
      this.nodes.set(cp.id, { root, disc, lock, label, halo });
    }
  }

  private buildCharacter(): void {
    const s = this.charScale;
    for (const sp of [this.walkSprite, this.idleSprite, this.celebrateSprite]) {
      sp.anchor.set(0.5, 1);
      sp.scale.set(s);
    }
    this.celebrateSprite.animationSpeed = 0.16;
    this.walkSprite.animationSpeed = 0.14;
    const shadow = new Graphics().ellipse(0, 0, 20, 6).fill({ color: 0x000000, alpha: 0.28 });
    this.character.addChild(shadow, this.walkSprite, this.idleSprite, this.celebrateSprite);
    this.worldLayer.addChild(this.character);
    this.setCharState('idle');
    const p = this.track.pointAt(0);
    this.character.position.set(p.x, p.y);
  }

  // ------------------------------------------------------------------ input

  private bindInput(): void {
    this.app.stage.eventMode = 'static';
    this.app.stage.hitArea = this.app.screen;
    this.app.stage.on('pointertap', (e: FederatedPointerEvent) => {
      if (this.cinematic) return;
      const w = this.camera.screenToWorld(e.global.x, e.global.y);
      const near = this.track.nearest(w, this.maxS);
      if (near.distance < 140) void this.walkToS(this.snapToNode(near.s), false);
    });
    const down = (e: KeyboardEvent) => {
      if (this.cinematic || isTyping(e)) return;
      if (e.key === 'ArrowRight' || e.key === 'd') this.keyDir = 1;
      else if (e.key === 'ArrowLeft' || e.key === 'a') this.keyDir = -1;
      else return;
      this.travelTween?.kill();
      this.travelTween = null;
      e.preventDefault();
    };
    const up = (e: KeyboardEvent) => {
      if ((e.key === 'ArrowRight' || e.key === 'd') && this.keyDir === 1) this.stopKeyWalk();
      if ((e.key === 'ArrowLeft' || e.key === 'a') && this.keyDir === -1) this.stopKeyWalk();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    this.removeKeys = () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }

  private stopKeyWalk(): void {
    this.keyDir = 0;
    const snapped = this.snapToNode(this.s);
    if (snapped !== this.s) void this.walkToS(snapped, false);
    else this.arrive();
  }

  private async onNodeTap(id: string): Promise<void> {
    if (this.cinematic) return;
    const s = this.nodeS.get(id) ?? 0;
    if (s > this.maxS + 0.5) {
      this.cb.onLockedSelected?.(id);
      return;
    }
    await this.walkToS(s, true);
  }

  private snapToNode(s: number): number {
    for (const ns of this.nodeS.values()) if (Math.abs(ns - s) < NODE_SNAP * 3 && ns <= this.maxS + 0.5) return ns;
    return s;
  }

  // ------------------------------------------------------------------ movement

  private walkToS(target: number, allowRun: boolean): Promise<void> {
    target = Math.min(Math.max(target, 0), this.maxS);
    this.travelTween?.kill();
    const dist = Math.abs(target - this.s);
    if (dist < 1) {
      this.arrive();
      return Promise.resolve();
    }
    const run = allowRun && dist > 450;
    const speed = run ? RUN_SPEED : WALK_SPEED;
    this.setCharState(run ? 'run' : 'walk');
    const duration = this.opts.reducedMotion ? Math.min(dist / speed, 0.6) : dist / speed;
    return new Promise((resolve) => {
      this.travelTween = gsap.to(this, {
        s: target,
        duration,
        ease: dist > 200 ? 'sine.inOut' : 'none',
        onComplete: () => {
          this.travelTween = null;
          this.arrive();
          resolve();
        },
        onInterrupt: () => resolve(),
      });
    });
  }

  private arrive(): void {
    this.setCharState('idle');
    let at: string | null = null;
    for (const [id, ns] of this.nodeS) if (Math.abs(ns - this.s) < NODE_SNAP) at = id;
    this.cb.onArrive(at);
  }

  private setCharState(st: CharacterState): void {
    this.charState = st;
    this.walkSprite.visible = st === 'walk' || st === 'run';
    this.idleSprite.visible = st === 'idle';
    this.celebrateSprite.visible = st === 'celebrate';
    if (this.walkSprite.visible) {
      const frames = st === 'run' ? this.runFrames : this.walkFrames;
      if (this.walkSprite.textures !== frames) this.walkSprite.textures = frames;
      this.walkSprite.animationSpeed = st === 'run' ? 0.22 : 0.15;
      this.walkSprite.play();
    } else this.walkSprite.stop();
    if (st === 'celebrate') this.celebrateSprite.gotoAndPlay(0);
    else this.celebrateSprite.stop();
  }

  // ------------------------------------------------------------------ frame

  private update(dt: number): void {
    this.elapsed += dt;
    if (this.keyDir !== 0 && !this.cinematic) {
      if (this.charState !== 'walk') this.setCharState('walk');
      this.s = Math.min(Math.max(this.s + this.keyDir * WALK_SPEED * dt, 0), this.maxS);
    }
    const p = this.track.pointAt(this.s);
    const prevX = this.character.x;
    this.character.position.set(p.x, p.y);
    if (this.charState === 'walk' || this.charState === 'run') {
      if (Math.abs(p.x - prevX) > 0.01) this.facing = Math.sign(p.x - prevX);
    }
    for (const sp of [this.walkSprite, this.idleSprite, this.celebrateSprite]) sp.scale.x = Math.abs(sp.scale.x) * this.facing;
    // Breathing while idle.
    if (this.charState === 'idle' && !this.opts.reducedMotion) {
      const base = this.charScale;
      this.idleSprite.scale.y = base * (1 + Math.sin(this.elapsed * 2.4) * 0.018);
    }
    // Depth: things lower on screen draw in front.
    this.character.zIndex = p.y;

    if (!this.cinematic) this.camera.follow({ x: p.x, y: p.y - 40 }, dt, this.opts.reducedMotion ? 30 : 3.2);
    this.applyCamera();

    // Pulse active halos.
    for (const n of this.nodes.values()) if (n.halo.visible && !this.opts.reducedMotion) n.halo.alpha = 0.55 + Math.sin(this.elapsed * 3) * 0.3;
    this.atmosphere.update(dt, this.camera);
  }

  private applyCamera(): void {
    const z = this.camera.zoom;
    for (const l of this.layers) {
      const o = this.camera.layerOffset(l.cfg.factorX, l.cfg.factorY);
      l.node.position.set(o.x, o.y);
      l.node.scale.set(z);
    }
    const o = this.camera.layerOffset(1, 1);
    this.worldLayer.position.set(o.x, o.y);
    this.worldLayer.scale.set(z);
    this.worldLayer.sortableChildren = true;
  }

  private resize(): void {
    if (!this.camera) return;
    this.app.resize();
    this.camera.resize(this.app.screen.width, this.app.screen.height);
    this.camera.clamp();
    this.app.stage.hitArea = this.app.screen;
  }

  /** Opening shot: start on the sky and mountains, then pan down to the character. */
  private introPan(): void {
    const target = { x: this.camera.x, y: this.camera.y };
    this.cinematic = true;
    this.camera.y = -400;
    this.camera.clamp();
    gsap.to(this.camera, {
      y: target.y,
      duration: 2.2,
      ease: 'power2.inOut',
      onUpdate: () => this.camera.clamp(),
      onComplete: () => {
        this.cinematic = false;
      },
    });
  }
}

function isTyping(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
}

export type { WorldPosition };
