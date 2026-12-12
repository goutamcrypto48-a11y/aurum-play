# Aurum Play — V3 White & Champagne

**Repository import checkpoint (2026-12-12): source import incomplete.** The owner and private repository have been verified, and this initial README records the actual tested local build. The application source and artwork are not yet in this repository. Do not deploy this checkpoint or treat it as a runnable build.

## Authoritative local source

- Archive: `Aurum-Play-GitHub-Ready.zip`
- SHA-256: `15e5ddb9135acab9a4bf30c5ae5232f1f4ef0b34702e351a69b3c8f282cce7ae`
- Includes the V3 White & Champagne customer UI, five practice game families, 17 duration options, local profiles, room setup, backup/restore, original artwork, and a separate read-only admin development preview.
- Latest local verification: `npm run check` passed; `npm test` passed 43/43. Live visual verification remains outstanding.

## Import and verify

Import the verified archive's contents at the repository root, preserving the existing paths. Do not replace the current source with a new implementation. Exclude generated output and temporary tool metadata. After importing, use Node.js 20 or newer:

```sh
npm run check
npm test
npm run dev
npm run admin:preview
```

The customer preview uses localhost:5173 and the admin preview uses 127.0.0.1:5181. Do not publish the unauthenticated admin preview.

## Source layout to import

- `dist/`: customer application, CSS, game rules, state, original artwork
- `admin-preview/`: read-only local admin preview
- `tests/`: six test files
- `scripts/`: source checks and packaging
- `docs/`: version history, QA reports, implementation and integration checkpoints
- `package.json`, `dev-server.mjs`, `IMPLEMENTATION.md`, `.gitignore`

## Scope and isolation

This is a free-to-play practice build. Credits have no cash value. Live authentication, online multiplayer, production admin authorization and production deployment are not implemented. Do not activate payment, purchased stakes, financial Compound or cash redemption.

Keep all resources isolated in the new client's accounts. The existing Supabase and Railway staging projects are separate; no production service or schema has been deployed. Never use RailFeasto credentials or infrastructure. Vercel is deferred until the last release phase.

Use the V3 checkpoint as authoritative, not archived dark-theme documents. Verify every implementation and update the handover after actual changes.
