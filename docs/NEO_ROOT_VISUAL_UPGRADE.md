# Neo Arcade root and local motion

Design-only follow-up on feature/neo-free-arcade-2026-12-15. The existing 72-title catalog, account routes and 65 isolated local games are preserved. The root guest lobby now defaults to dark, uses the existing original hero, numbered cards and presentation-category filters, and shares a per-tab sound preference with the free arcade.

Motion: memory face rotation, specular sweep and match ring; local Dice Duel and Reel Match reveal the already-determined faces/symbols with bounded visual-only motion; Meld Sprint cards deal in; Traffic Racer, Kart Racing and Drift Challenge receive layered road rendering, visual-only car tilt and a finish marker. No changes to game RNG, scores, round timing, account-linked prediction or MotoRace rules, purchased credits, checkout, API security or database. The account-linked games are outside the isolated free arcade. All effects honor reduced-motion settings.

Verification: new unit coverage for presentation aliases, sound, card face endpoints and bounded visual motion; root markup check. Browser play-testing remains necessary on actual mobile devices. No production deployment is part of this commit.
