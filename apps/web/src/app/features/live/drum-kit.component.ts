import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Original vector drum kit for the Music Studio: idle it sways gently; `playing` makes the sticks hit,
 * the drums bounce and music notes float up (used on the big screen at reveal and on phones after answering).
 */
@Component({
  selector: 'bla-drum-kit',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block', '[class.playing]': 'playing()', role: 'img', '[attr.aria-label]': "playing() ? 'Drum kit playing' : 'Drum kit'" },
  template: `
    <svg viewBox="0 0 240 170" class="h-full w-full overflow-visible" aria-hidden="true">
      <!-- cymbal + hi-hat -->
      <g class="cym cym-l"><line x1="42" y1="58" x2="42" y2="150" stroke="#9aa3b5" stroke-width="3" /><ellipse cx="42" cy="56" rx="30" ry="6" fill="#f5c542" stroke="#b8860b" stroke-width="2" /></g>
      <g class="cym cym-r"><line x1="200" y1="44" x2="200" y2="150" stroke="#9aa3b5" stroke-width="3" /><ellipse cx="200" cy="42" rx="32" ry="6" fill="#f5c542" stroke="#b8860b" stroke-width="2" /></g>
      <!-- toms -->
      <g class="drum tom-l"><rect x="78" y="52" width="36" height="22" rx="4" fill="#c2185b" /><ellipse cx="96" cy="52" rx="18" ry="5" fill="#fff8e7" stroke="#d6d6d6" /></g>
      <g class="drum tom-r"><rect x="124" y="50" width="38" height="24" rx="4" fill="#c2185b" /><ellipse cx="143" cy="50" rx="19" ry="5" fill="#fff8e7" stroke="#d6d6d6" /></g>
      <!-- bass drum -->
      <g class="drum bass">
        <circle cx="120" cy="112" r="44" fill="#8e1d4f" />
        <circle cx="120" cy="112" r="36" fill="#fff8e7" stroke="#e0d5c0" stroke-width="2" />
        <circle cx="120" cy="112" r="14" fill="#f5c542" />
        <text x="120" y="117" text-anchor="middle" font-size="13" font-weight="900" fill="#8e1d4f">♪</text>
      </g>
      <!-- snare -->
      <g class="drum snare"><rect x="168" y="100" width="44" height="22" rx="4" fill="#c0c7d6" /><ellipse cx="190" cy="100" rx="22" ry="6" fill="#fff8e7" stroke="#d6d6d6" /></g>
      <!-- sticks -->
      <g class="stick stick-l"><line x1="64" y1="10" x2="96" y2="48" stroke="#d9a35b" stroke-width="5" stroke-linecap="round" /></g>
      <g class="stick stick-r"><line x1="176" y1="8" x2="146" y2="46" stroke="#d9a35b" stroke-width="5" stroke-linecap="round" /></g>
    </svg>
    @if (playing()) {
      <span class="note n1" aria-hidden="true">♪</span>
      <span class="note n2" aria-hidden="true">♫</span>
      <span class="note n3" aria-hidden="true">♪</span>
      <span class="note n4" aria-hidden="true">♬</span>
    }
  `,
  styles: `
    .stick {
      transform-box: fill-box;
    }
    .stick-l {
      transform-origin: 0% 0%;
    }
    .stick-r {
      transform-origin: 100% 0%;
    }
    .drum,
    .cym {
      transform-box: fill-box;
      transform-origin: 50% 100%;
    }
    :host(:not(.playing)) .stick-l {
      animation: idle 2.4s ease-in-out infinite;
    }
    :host(:not(.playing)) .stick-r {
      animation: idle 2.4s ease-in-out infinite reverse;
    }
    :host(.playing) .stick-l {
      animation: hit-l 0.32s ease-in infinite alternate;
    }
    :host(.playing) .stick-r {
      animation: hit-r 0.32s ease-in 0.16s infinite alternate;
    }
    :host(.playing) .tom-l,
    :host(.playing) .snare {
      animation: bounce 0.32s ease-out infinite;
    }
    :host(.playing) .tom-r,
    :host(.playing) .bass {
      animation: bounce 0.32s ease-out 0.16s infinite;
    }
    :host(.playing) .cym {
      animation: shimmer 0.64s ease-in-out infinite;
    }
    @keyframes idle {
      50% {
        transform: rotate(-4deg);
      }
    }
    @keyframes hit-l {
      from {
        transform: rotate(-18deg);
      }
      to {
        transform: rotate(6deg);
      }
    }
    @keyframes hit-r {
      from {
        transform: rotate(18deg);
      }
      to {
        transform: rotate(-6deg);
      }
    }
    @keyframes bounce {
      30% {
        transform: scale(1.06, 0.92);
      }
    }
    @keyframes shimmer {
      50% {
        transform: rotate(-6deg);
        filter: brightness(1.3);
      }
    }
    .note {
      position: absolute;
      bottom: 55%;
      font-size: 1.6em;
      font-weight: 900;
      color: #ffe27a;
      text-shadow: 0 2px 0 rgb(0 0 0 / 0.35);
      animation: float 1.6s ease-out infinite;
      pointer-events: none;
    }
    .n1 {
      left: 20%;
    }
    .n2 {
      left: 45%;
      color: #ff8fc1;
      animation-delay: 0.4s;
    }
    .n3 {
      left: 70%;
      color: #8fd3ff;
      animation-delay: 0.8s;
    }
    .n4 {
      left: 85%;
      animation-delay: 1.2s;
    }
    @keyframes float {
      from {
        transform: translateY(0) scale(0.6);
        opacity: 0;
      }
      20% {
        opacity: 1;
      }
      to {
        transform: translateY(-120%) rotate(18deg) scale(1.1);
        opacity: 0;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .stick,
      .drum,
      .cym,
      .note {
        animation: none !important;
      }
    }
  `,
})
export class DrumKitComponent {
  readonly playing = input(false);
}
