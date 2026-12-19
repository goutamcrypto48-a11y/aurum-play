# Aurum Play design and game engineering

Always use modern glassmorphism/neon arcade UI, GSAP for all transitions/popups, 60 FPS requestAnimationFrame game loop, screen-shake/particle effects on impact, mobile touch + desktop keyboard support, and zero unstyled HTML buttons.

- Keep game physics time-based, cap catch-up work and stop animation work when a game is hidden, paused, or disposed.
- Use GSAP for interface transitions and dialogs. Animate transforms and opacity, with a static fallback when motion is reduced. Keep essential gameplay and accessible focus usable without animation.
- Use restrained neon accents on charcoal and gold, high contrast, visible focus indicators, safe-area padding and accessible touch targets.
- Activate audio only from a user gesture, honor mute immediately and synthesize short cues locally.
- Serve pinned assets through the existing first-party CDN. Preserve CSP, account boundaries, server verification and non-redeemable game points.
- Test keyboard, touch, replay, interruption, short landscape and narrow screens. Report measured frame rates separately from the 60 FPS target.
