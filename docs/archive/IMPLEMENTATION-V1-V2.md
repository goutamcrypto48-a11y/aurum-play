# Aurum Play implementation contract

## V2 superseding note — 10 December 2026

**The contract below is the historical V1 implementation record. Current V2 behavior and verification are documented in `docs/HANDOVER.md` and the final V2 build/QA report.** Keep the reference observations as evidence; do not use the old gold palette, narrow-shell layout, repeated duration cards or old route list as current design requirements.

V2 uses ink navy `#101726`, slate `#192334`, ivory `#F5F7FA`, lime `#CAFF53` and cyan `#87DCE6`. Home/Catalog show five game-family cards; 17 duration options are chosen inside the games. Navigation is Home, Games, Friends, Rewards, Account. There are 26 route names covering 30 screen families.

`workflows.js` adds `mountWorkflow(container, route, ctx)` for `login`, `signup`, `match-rooms`, `tasks` and `compound`. Context additionally provides `asset`, `isSignedIn`, `signIn`, `signOut` and `requestSignIn`. The profile flow is display-name-only and local; `previewSession` and same-browser `rooms` are persisted under the existing `aurum-play.v1` key. The Compound overview is inactive and task views are empty; there is no payment, live multiplayer or daily 3% accrual service. The user's economic proposals are recorded in `docs/INTEGRATION-PLAN.md` only.

The V2 packager concatenates nine JavaScript modules, includes four stylesheets and writes `output/Aurum-Play-V2-Preview.html`. The V2 source and report filenames are `Aurum-Play-V2-Source.zip` and `Aurum-Play-V2-Build-Report.md`; original V1 deliverables remain preserved. Node.js 20+ is required for tooling, with no package dependencies.

**`docs/v2-art/manifest.json` is authoritative for the seven new V2 PNG/WebP artworks.** The older `docs/asset-manifest.json`, asset checks and contact sheet are historical V1 evidence and do not describe the replaced current assets. Full V2 browser QA must be read from the root's final report; earlier V1 results do not establish V2 coverage. No external services or production deployment are connected.

---

This is a local, independent interactive reconstruction informed by observable BDG Game screens. It is not affiliated with BDG. All money-like state is virtual demo credits. No original service endpoints, real betting, payments, credentials, or live customer data.

## Current reference evidence

Observed: 400px centered mobile shell; dark charcoal backgrounds, gold gradient headers/buttons; category grid: Lottery, Original, Slots, Sports, Popular, Casino, Rummy, Fishing. Bottom navigation: Home, Activity, center reward wheel, Promotion, Account. Lottery filters: All, Win Go, MotoRace, Trx Win, K3, 5D. Catalog: Win Go 30s/1/3/5 minutes; 5D 1/3/5/10; K3 1/3/5/10; Trx Win Go 1/3/5/10; MotoRace 1 minute.

Observed Activity: today/total bonuses, bonus details; activity award, invitation bonus, betting rebate, super jackpot, invite wheel; gift redemption; attendance; scrolling activity banners.

Observed Promotion: Agency header, yesterday commission, direct/team subordinate metric grids, invitation button, invitation code, subordinate data, commission detail, invitation rules, service, rebate ratio, promotion summary.

Unobserved: game interiors are blocked by reference recharge gate. Account page not yet reached because connected browser timed out. Mini-games catalog rendered unlabeled images without loaded screenshot evidence. Do not claim those layouts/rules are exact. Implement clearly described local previews where reference is missing.

## Architecture and ownership

Buildless ES modules in `dist/`, no remote dependencies. Root owns index.html, app.js, home.js, catalog.js, store.js, ui.js, styles.css, assets and docs. Game agent owns games.js, games.css, game-rules.js and game rules tests. Pages agent owns pages.js and pages.css.

`mountGame(container, {gameId, duration}, ctx)` exported by games.js returns optional cleanup function. `mountPage(container, {name, params}, ctx)` exported by pages.js returns optional cleanup function. Use DOM event listeners after rendering. No inline event handlers. Every user-supplied string must be escaped before HTML insertion.

Context:

```js
ctx = {
 getState, // returns plain current state
 updateState, // updater(old) returns next state OR partial object; saves & emits
 navigate, // navigate('home') or navigate('game', {id:'wingo',duration:30})
 toast, // toast(message)
 openModal, // openModal({title, html, onMount(dialog), actions:[{label,primary,onClick(close)}]})
 icon, // icon(name, size=20) -> SVG markup; names home,activity,gift,promotion,account,back,close,search,chevron,volume,help,wallet,history,settings,check,copy,trophy,star,refresh,arrowUp,arrowDown,globe,download,headphones,play,pause,shield
 esc, // escape HTML
 format, // number locale format with 2 decimal places
 games // catalog list, game type has id,title,category,art,description,durations
};
```

State shape:

```js
{version:1,balance:10000,profile:{name:'Player One',id:'AP100001',avatar:'orbit'},history:[],bonus:0,attendance:{days:0,lastClaim:null},giftCodes:[],favorites:[],preferences:{sound:false,language:'en',reducedMotion:false},referralCode:'AURUM1001'}
```

`history` records: `{id,game,title,at,stake,reward,result,status}` all virtual credits. `bonus` number totals earned local promo credits. `updateState` handles local storage exceptions and returns updated state. Do not store real passwords, phone, bank data. Account/profile editing is local demo identity only.

Shared CSS tokens: --bg:#202120; --surface:#2c2d2b; --surface-2:#373934; --gold:#e4c46b; --gold-light:#ffeaa4; --gold-dark:#a77a30; --text:#f5f3e9; --muted:#a7a99e; --line:#44453b; --green:#65d5a4; --red:#ef818c. Classes `.panel`, `.section-title`, `.button`, `.button.primary`, `.muted`, `.empty-state`, `.field`, `.input`, `.page-header`, `.pill`, `.metric-grid`. Agent CSS must be scoped under `.games-page` or `.pages-page`.

Routes: home; catalog `{category}`; game `{id,duration}`; activity; promotion; account; wallet; history; settings; support; notifications; rewards; attendance; gifts; bonus-details; invitation; team; commission; rules; rebate; vip. Ancillary routes are locally functional previews, services deferred.

All generated new game art lives assets/<id>.png (root will provide). First artwork ids wingo,k3,fived,trx,motorace; other catalog families named later. Avoid external images.
