# ADR-0001: Pixi for the world map, DOM for checkpoint close-ups
**Status:** accepted · 2026-12-15
**Context:** The world needs parallax, camera and sprite animation; close-ups are mostly text, buttons and
forms that must be accessible and crisp at any resolution.
**Decision:** Render the world in PixiJS; render checkpoint scenes, panels and mini-games as Angular DOM over the
approved illustration, scaled with container query units. Pause Pixi while a close-up is open.
**Consequences:** Accessible by default; one less Pixi scene graph per checkpoint. Mini-games needing physics
(golf ball) can still mount a small Pixi canvas inside their component.
