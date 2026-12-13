import {createLocalBackup,parseLocalBackup} from './store.js';
/* Independent, browser-local platform pages. All balances are virtual credits. */
const REWARDS = [25, 50, 75, 100, 150, 200, 250, 500];
const ATTENDANCE = [25, 35, 50, 75, 100, 150, 250];
const ACTIVITY_EVENTS = [
  { id: 'weekly', title: 'Seven-day check-in', eyebrow: 'SEVEN DAYS. MORE TO EXPLORE.', detail: 'Check in on consecutive days to collect the seven-day practice reward series. Every check-in is free.', tone: 'amber', icon: 'star', badge: '7 DAYS' },
  { id: 'explore', title: 'Daily Game Challenge', eyebrow: 'YOUR NEXT DISCOVERY', detail: 'Complete a practice round in three different game families today to collect 150 free practice credits.', tone: 'teal', icon: 'play', badge: '150 CREDITS' },
  { id: 'jackpot', title: 'Super Jackpot', eyebrow: 'A BIG MOMENT', detail: 'This area is a preview. There is no shared jackpot available right now.', tone: 'violet', icon: 'trophy', badge: 'PREVIEW' },
  { id: 'rebate', title: 'Daily Practice Rebate', eyebrow: 'A LITTLE SOMETHING BACK', detail: 'Collect 1% of eligible demo credits used in completed game rounds today, up to 100 credits. Each eligible stake is counted once.', tone: 'blue', icon: 'wallet', badge: 'VIEW ACTIVITY' },
  { id: 'invitation', title: 'Invitation Bonus', eyebrow: 'PLAY IS BETTER TOGETHER', detail: 'View your invitation card and copy its preview link. Your community is empty until friends can join.', tone: 'rose', icon: 'friends', badge: 'YOUR INVITE' }
];

const FAQ = [
  ['What is this version?', 'Aurum Play is an interactive practice collection. Your preview profile, virtual credits and game history stay in this browser.'],
  ['Can I deposit or withdraw money?', 'No. The wallet in this build adds or resets demo credits only. Free practice credits have no cash value.'],
  ['Where is my progress saved?', 'Your demo progress stays in this browser’s local storage. Clearing browser data removes it. Progress is not synced to other devices in this preview.'],
  ['How do practice games work?', 'Each game runs a practice round in this browser. Results are simulated and use free virtual credits; they are not shared live matches.'],
  ['How do daily rewards work?', 'Attendance, the wheel and the daily practice rebate use the India calendar day. Each reward records its claim locally to prevent repeat claims on the same day.'],
  ['How can I use the gift screen?', 'Enter AURUM2026 in Gifts to collect the one-time welcome gift of 250 virtual credits. The code works once per local demo profile.'],
  ['Can I change my profile?', 'Yes. Open Account and choose Edit profile. Your nickname and avatar update in this browser. Your preview profile does not need a password.']
];

function indiaDay(date = new Date()) {
  const values = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date).map(p => [p.type, p.value]));
  return `${values.year}-${values.month}-${values.day}`;
}
function dayGap(a, b) { return Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400000); }
function when(value) {
  const d = new Date(value);
  return Number.isFinite(d.getTime()) ? d.toLocaleString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }) : 'Recently';
}
function recordId(prefix = 'demo') { return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`; }
function number(value) { return Number.isFinite(Number(value)) ? Number(value) : 0; }
export function completedGames(state) { return (state.history || []).filter(item => !['reward', 'wallet'].includes(item.game) && ['won', 'lost'].includes(item.status)); }
function todayGames(state) { return completedGames(state).filter(item => { const date = new Date(item.at); return Number.isFinite(date.getTime()) && indiaDay(date) === indiaDay(); }); }

// The streak keeps increasing; only the seven-day reward position wraps.
export function attendanceStep(attendance = {}, today = indiaDay()) {
  const already = attendance.lastClaim === today;
  const consecutive = attendance.lastClaim && dayGap(today, attendance.lastClaim) === 1;
  const streak = already || consecutive ? Math.max(0, Math.floor(number(attendance.days))) : 0;
  const next = streak % ATTENDANCE.length;
  return { already, streak, next, reward: ATTENDANCE[next], afterClaim: { days: streak + 1, lastClaim: today } };
}

/** Mount one page and return a cleanup function. No global listeners are retained. */
export function mountPage(container, route, ctx) {
  const { getState, updateState, navigate, toast, openModal, esc, icon, format } = ctx;
  const controller = new AbortController();
  const timers = new Set();
  let active = true;
  let wheelBusy = false;
  let historyFilter = 'all';
  let historyQuery = '';
  let historyLimit = 20;
  const page = route.name;
  const params = route.params || {};
  const state = () => getState();
  const money = value => format(number(value));
  const ico = (name, size = 22) => icon(name, size);
  const nav = (name, value) => navigate(name, value || {});
  const on = (target, event, fn) => target?.addEventListener(event, fn, { signal: controller.signal });
  const schedule = (fn, ms) => { const timer = setTimeout(() => { timers.delete(timer); if (active) fn(); }, ms); timers.add(timer); };

  function heading(title, subtitle = '', parent = 'account') {
    return `<header class="page-header ap-page-header"><button class="ap-icon-button" type="button" data-nav="${esc(parent)}" aria-label="Back">${ico('back')}</button><div><h1>${esc(title)}</h1>${subtitle ? `<p>${esc(subtitle)}</p>` : ''}</div><span class="ap-demo-tag">PRACTICE</span></header>`;
  }
  function section(title, action = '', destination = '') {
    return `<div class="ap-section-heading"><h2>${esc(title)}</h2>${action ? `<button class="ap-text-button" data-nav="${esc(destination)}" type="button">${esc(action)}</button>` : ''}</div>`;
  }
  function row(title, name, glyph = 'chevron', meta = '', badge = '') {
    return `<button class="ap-menu-row" type="button" data-nav="${esc(name)}"><span class="ap-menu-icon">${ico(glyph)}</span><span class="ap-row-text"><strong>${esc(title)}</strong>${meta ? `<small>${esc(meta)}</small>` : ''}</span>${badge ? `<span class="ap-small-badge">${esc(badge)}</span>` : ''}${ico('chevron', 18)}</button>`;
  }
  function empty(title, message, action = 'Explore games', to = 'home', glyph = 'history') {
    return `<div class="empty-state ap-empty"><span class="ap-empty-icon">${ico(glyph, 36)}</span><h3>${esc(title)}</h3><p>${esc(message)}</p>${action ? `<button class="button primary" type="button" data-nav="${esc(to)}">${esc(action)}</button>` : ''}</div>`;
  }
  function demoNote(text = 'Virtual credits only. Your progress stays in this browser.') {
    return `<p class="ap-demo-note">${ico('shield', 15)}<span>${esc(text)}</span></p>`;
  }
  function ledger() { return state().bonusLedger || []; }
  function todayBonus() { return ledger().filter(x => x.day === indiaDay()).reduce((sum, x) => sum + number(x.amount), 0); }
  function credit(draft, amount, title, source) {
    const at = new Date().toISOString();
    const entry = { id: recordId(source), title, amount, source, day: indiaDay(), at };
    return { ...draft, balance: Math.round((number(draft.balance) + amount) * 100) / 100, bonus: Math.round((number(draft.bonus) + amount) * 100) / 100, bonusLedger: [entry, ...(draft.bonusLedger || [])].slice(0, 400), history: [{ id: entry.id, game: 'reward', title, at, stake: 0, reward: amount, result: `${amount} demo credits`, status: 'reward' }, ...(draft.history || [])].slice(0, 1000) };
  }
  function copyText(text, success = 'Copied') {
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(() => toast(success)).catch(() => showCopyFallback(text));
    else showCopyFallback(text);
  }
  function showCopyFallback(text) {
    openModal({ title: 'Copy this text', html: `<label class="field">Select and copy<input class="input" id="ap-copy-value" value="${esc(text)}" readonly></label>`, onMount(dialog) { const input = dialog.querySelector('#ap-copy-value'); input?.focus(); input?.select(); }, actions: [{ label: 'Done', primary: true, onClick: close => close() }] });
  }
  function invitationLink() { return `${location.origin}${location.pathname}#/invitation?code=${encodeURIComponent(state().referralCode || 'AURUM1001')}`; }
  function modalInfo(title, copy, destination) {
    openModal({ title, html: `<div class="ap-modal-copy"><p>${esc(copy)}</p></div>`, actions: [{ label: destination ? 'Open' : 'Got it', primary: true, onClick(close) { close(); if (destination) nav(destination); } }] });
  }

  function renderActivity() {
    const s = state();
    return `${heading('Activity', 'Make every visit count', 'home')}
      <section class="ap-bonus-summary"><div class="ap-bonus-values"><div><span>Today’s bonus</span><strong>${money(todayBonus())}</strong></div><div><span>Total bonus</span><strong>${money(s.bonus)}</strong></div></div><span class="ap-unit">DEMO CREDITS</span><button type="button" class="ap-lime-outline" data-nav="bonus-details">Bonus details</button></section>
      <div class="ap-shortcuts">${[['trophy', 'Activity Award', 'bonus-details', 'coral'], ['friends', 'Invitation', 'invitation', 'sky'], ['wallet', 'Practice rebate', 'rebate', 'amber'], ['star', 'Super Jackpot', 'jackpot', 'mint'], ['gift', 'Invite Wheel', 'rewards', 'rose']].map(([glyph, label, name, tone]) => `<button class="ap-shortcut" type="button" ${name === 'jackpot' ? 'data-event="jackpot"' : `data-nav="${name}"`}><span class="ap-shortcut-art ${tone}">${ico(glyph, 26)}</span><span>${label}</span></button>`).join('')}</div>
      <div class="ap-feature-pair"><button type="button" class="ap-feature-card gift-card" data-nav="gifts"><span class="ap-feature-visual">${ico('gift', 66)}<i></i><b>250</b></span><strong>Gifts</strong><p>Enter a code. Find a little extra.</p><span class="ap-mini-link">Open gifts ${ico('chevron', 15)}</span></button><button type="button" class="ap-feature-card attendance-card" data-nav="attendance"><span class="ap-feature-visual">${ico('activity', 65)}<i></i><b>7</b></span><strong>Attendance bonus</strong><p>Keep your daily streak going.</p><span class="ap-mini-link">Check in ${ico('chevron', 15)}</span></button></div>
      ${section('Discover more')}
      <div class="ap-events">${ACTIVITY_EVENTS.map(event => `<button type="button" class="ap-event ${event.tone}" data-event="${event.id}"><span class="ap-event-copy"><small>${event.eyebrow}</small><strong>${event.title}</strong><span>${event.badge}</span></span><span class="ap-event-art" aria-hidden="true">${ico(event.icon, 69)}</span></button>`).join('')}</div>${demoNote()}`;
  }
  function renderPromotion() {
    return `${heading('Agency', 'Your community overview', 'match-rooms')}
      <section class="ap-agency-hero"><span class="ap-orbit-icon">${ico('friends', 42)}</span><div><span class="ap-eyebrow">YOUR COMMUNITY</span><h2>Bring your people<br>together.</h2><p>Invitations, your team and activity in one place.</p><span class="ap-demo-tag">PREVIEW</span></div></section>
      <div class="ap-team-grid">${['Direct members', 'Your team'].map((title) => `<section class="ap-team-card"><h2>${ico('friends', 20)}${title}</h2><div><strong>0</strong><span>Members</span></div><div><strong>0</strong><span>Registrations</span></div></section>`).join('')}</div>
      <button class="button primary ap-wide ap-invite-button" type="button" data-nav="invitation">${ico('friends', 20)}View invitation</button>
      <div class="ap-code-row"><span>Invitation code</span><strong>${esc(state().referralCode || 'AURUM1001')}</strong><button type="button" class="ap-icon-button" data-action="copy-code" aria-label="Copy invitation code">${ico('copy', 21)}</button></div>
      <div class="ap-menu-list">${row('Your team', 'team', 'friends')}${row('Commission detail', 'commission', 'history')}${row('How invitations work', 'rules', 'help')}${row('Customer service', 'support', 'headphones')}${row('Practice rebate', 'rebate', 'wallet')}</div>
      ${section('Activity overview')}<div class="panel ap-promotion-metrics">${[['0.00', 'This week'], ['0.00', 'Total commission'], ['0', 'Direct members'], ['0', 'Team members']].map(([v, label]) => `<div><strong>${v}</strong><span>${label}</span></div>`).join('')}</div>${demoNote('Community figures are empty preview data. No invitations are sent automatically.')}`;
  }
  function avatarMarkup(avatar, size = 38) {
    return ico(avatar === 'crown' ? 'trophy' : avatar === 'spark' ? 'star' : 'account', size);
  }
  function renderAccount() {
    const s = state(), games = completedGames(s), favorites = (s.favorites || []).length, level = Math.min(5, Math.floor(games.length / 10));
    const signedIn = ctx.isSignedIn?.() === true;
    return `${heading('Account', 'Your play space', 'home')}
      ${signedIn ? `<section class="ap-profile"><span class="ap-avatar ${esc(s.profile?.avatar || 'orbit')}">${avatarMarkup(s.profile?.avatar)}</span><div><h2>${esc(s.profile?.name || 'Player One')}</h2><button type="button" class="ap-id-copy" data-action="copy-id">${esc(s.profile?.id || 'AP100001')}${ico('copy', 15)}</button><span class="ap-vip-tag">${ico('star', 14)}VIP ${level} · Preview profile</span></div><button class="ap-edit-link" type="button" data-action="edit-profile">Edit profile</button></section>` : `<section class="ap-guest-card"><span class="ap-avatar">${ico('account', 38)}</span><div><span class="ap-eyebrow">WELCOME TO YOUR SPACE</span><h2>Make it yours.</h2><p>Start a preview profile to play and keep your progress on this device.</p><div class="ap-guest-actions"><button class="button primary" type="button" data-action="sign-in">Sign in</button><button class="button" type="button" data-nav="signup">Create profile</button></div></div></section>`}
      <div class="ap-account-grid"><section class="ap-account-wallet"><span>Practice balance</span><strong>${money(s.balance)}<small>free credits</small></strong><button class="ap-wallet-refresh" type="button" data-action="refresh-balance" aria-label="Refresh practice balance">${ico('refresh', 20)}</button><div class="ap-wallet-actions"><button type="button" data-nav="wallet">${ico('wallet', 24)}<span>Wallet</span></button><button type="button" data-nav="wallet" data-nav-params="topup">${ico('arrowUp', 24)}<span>Add credits</span></button><button type="button" data-nav="history">${ico('history', 24)}<span>History</span></button><button type="button" data-nav="vip">${ico('star', 24)}<span>VIP</span></button></div></section>
      <button class="ap-compound-card" type="button" data-nav="compound"><span class="ap-compound-icon">${ico('diamond', 46)}</span><span class="ap-demo-tag">NOT ACTIVE</span><span class="ap-compound-copy"><strong>Compound</strong><span>Your overview, tasks and activity.</span></span><span class="ap-mini-link">Open Compound ${ico('chevron', 20)}</span></button></div>
      <div class="ap-account-quick-links">${row('Your tasks', 'tasks', 'activity', 'Your to-do space')}${row('Play with friends', 'match-rooms', 'friends', 'Create or join a practice room')}</div>
      <div class="ap-account-stats"><div><strong>${games.length}</strong><span>Rounds played</span></div><div><strong>${money(s.bonus)}</strong><span>Reward credits</span></div><div><strong>${favorites}</strong><span>Favorites</span></div></div>
      <div class="ap-account-menus"><section>${section('Your account')}<div class="ap-menu-list">${row('Game history', 'history', 'history', 'Rounds, outcomes and practice credits')}${row('My rewards', 'bonus-details', 'gift', 'Every reward, in one place')}${row('Notifications', 'notifications', 'bell', 'Your preview updates')}${row('Settings', 'settings', 'settings', 'Sound, language and motion')}</div></section>
      <section>${section('Help & information')}<div class="ap-menu-list">${row('Customer service', 'support', 'headphones', 'Answers about your play space')}${row('How it works', 'rules', 'help')}${row('Invitation', 'invitation', 'friends')}</div>${signedIn ? '<button class="button ap-signout" type="button" data-action="sign-out">Sign out of preview</button>' : ''}</section></div>${demoNote('Preview profile and progress are saved on this device.')}`;
  }
  function renderWallet() {
    const s = state(), recent = (s.history || []).filter(x => x.game === 'wallet').slice(0, 4);
    return `${heading('Wallet', 'Your practice credits, together')}
      <div class="ap-wallet-layout"><section class="ap-wallet-hero"><span>${ico('wallet', 26)}Practice balance</span><strong>${money(s.balance)}</strong><small>FREE VIRTUAL CREDITS</small><p>Use these credits to explore the game collection.</p><div class="ap-wallet-deco" aria-hidden="true">A</div><button class="button" type="button" data-nav="history">View history</button></section>
      <section class="panel ap-wallet-panel"><h2>Add free practice credits</h2><p class="muted">Choose an amount. No purchase is needed.</p><form data-form="topup"><div class="ap-credit-presets">${[1000, 5000, 10000, 25000].map((amount, index) => `<button type="button" class="ap-amount-choice ${index === 1 ? 'selected' : ''}" data-amount="${amount}" aria-pressed="${index === 1}">${amount.toLocaleString('en-IN')}</button>`).join('')}</div><label class="field" for="ap-topup-amount">Custom amount<span class="ap-input-wrap"><span>ⓒ</span><input id="ap-topup-amount" class="input" name="amount" inputmode="numeric" type="number" min="1" max="100000" step="1" value="5000" required></span></label><p class="ap-form-error" data-form-error role="alert"></p><button class="button primary ap-wide" type="submit">Add free credits</button></form></section></div>
      <div class="ap-two-actions"><button class="button" type="button" data-action="reset-balance">Reset to 10,000</button><button class="button" type="button" data-nav="rewards">Daily rewards</button></div>
      ${section('Recent wallet activity')}${recent.length ? `<div class="ap-ledger">${recent.map(item => `<div class="ap-ledger-row"><span class="ap-ledger-icon">${ico('wallet')}</span><div><strong>${esc(item.title)}</strong><small>${when(item.at)}</small></div><b>${item.reward > 0 ? '+' : ''}${money(item.reward)}</b></div>`).join('')}</div>` : `<div class="panel ap-soft-empty">Your practice-credit activity will appear here.</div>`}${demoNote('Free practice credits have no cash value.')}`;
  }
  function renderHistoryRows() {
    const items = (state().history || []).filter(item => {
      const isGame = !['reward', 'wallet'].includes(item.game);
      const matchesTab = historyFilter === 'all' || (historyFilter === 'games' && isGame) || item.game === historyFilter;
      return matchesTab && `${item.title || ''} ${item.result || ''}`.toLowerCase().includes(historyQuery.toLowerCase());
    });
    return items.length ? `<div class="ap-history-list">${items.slice(0, historyLimit).map(item => `<button class="ap-history-item" type="button" data-history-id="${esc(item.id)}"><span class="ap-history-avatar ${['reward', 'wallet'].includes(item.game) ? item.game : ''}">${ico(item.game === 'reward' ? 'gift' : item.game === 'wallet' ? 'wallet' : 'play', 22)}</span><span class="ap-history-copy"><strong>${esc(item.title || item.game)}</strong><small>${when(item.at)}</small><span>${esc(String(item.result || item.status || 'Completed'))}</span></span><span class="ap-history-amount ${number(item.reward) - number(item.stake) >= 0 ? 'positive' : 'negative'}"><strong>${number(item.reward) - number(item.stake) >= 0 ? '+' : ''}${money(number(item.reward) - number(item.stake))}</strong><small>credits</small></span></button>`).join('')}</div>${items.length > historyLimit ? '<button type="button" class="button ap-wide" data-action="more-history">Show more</button>' : ''}<p class="ap-results-count">${Math.min(historyLimit, items.length)} of ${items.length} records</p>` : empty(historyQuery ? 'No matching records' : 'A fresh start', historyQuery ? 'Try another game name or clear your search.' : 'Your completed rounds and rewards will appear here.', historyQuery ? '' : 'Explore games');
  }
  function renderHistory() {
    const games = completedGames(state());
    return `${heading('History', 'Your activity, in detail')}<div class="ap-history-summary"><div><strong>${games.length}</strong><span>Game rounds</span></div><div><strong>${money(games.reduce((n, item) => n + number(item.stake), 0))}</strong><span>Credits played</span></div></div><label class="ap-search">${ico('search', 20)}<input type="search" placeholder="Search games or results" aria-label="Search history" data-history-search value="${esc(historyQuery)}"></label><div class="ap-tabs" role="tablist" aria-label="History type">${[['all', 'All'], ['games', 'Games'], ['reward', 'Rewards'], ['wallet', 'Wallet']].map(([id, title]) => `<button type="button" role="tab" aria-selected="${historyFilter === id}" data-history-filter="${id}" class="${historyFilter === id ? 'selected' : ''}">${title}</button>`).join('')}</div><div data-history-results>${renderHistoryRows()}</div>${demoNote()}`;
  }
  function renderSettings() {
    const p = state().preferences || {};
    return `${heading('Settings', 'Make this space yours')}<section class="panel ap-settings-panel"><h2>Experience</h2><label class="ap-setting"><span class="ap-setting-symbol">${ico('volume')}</span><span><strong>Game sound</strong><small>Sound effects during practice rounds</small></span><input type="checkbox" role="switch" data-setting="sound" ${p.sound ? 'checked' : ''}><span class="ap-toggle" aria-hidden="true"></span></label><label class="ap-setting"><span class="ap-setting-symbol">${ico('play')}</span><span><strong>Reduce motion</strong><small>Less movement in menus and reward effects</small></span><input type="checkbox" role="switch" data-setting="reducedMotion" ${p.reducedMotion ? 'checked' : ''}><span class="ap-toggle" aria-hidden="true"></span></label><label class="ap-language-setting" for="ap-language"><span>${ico('globe')}<strong>Language preference</strong></span><select id="ap-language" class="input" data-setting="language"><option value="en" ${p.language === 'en' ? 'selected' : ''}>English</option><option value="hi" ${p.language === 'hi' ? 'selected' : ''}>हिन्दी</option></select></label><p class="ap-setting-note">${p.language === 'hi' ? 'हिन्दी preference सेव है। इस preview में game labels English में हैं।' : 'Preference is saved locally. This preview uses English game labels.'}</p></section><section class="panel ap-settings-panel"><h2>Your saved activity</h2><p class="muted">Save or restore your free practice progress. Backups never contain passwords or paid coins.</p><button class="ap-menu-row" type="button" data-action="export-history"><span class="ap-menu-icon">${ico('download')}</span><span class="ap-row-text"><strong>Export history</strong><small>Save a copy of your records</small></span>${ico('chevron', 18)}</button><button class="ap-menu-row" type="button" data-action="export-backup"><span class="ap-menu-icon">${ico('download')}</span><span class="ap-row-text"><strong>Export full preview backup</strong><small>Profile, games, rewards and local rooms</small></span>${ico('chevron', 18)}</button><button class="ap-menu-row" type="button" data-action="import-backup"><span class="ap-menu-icon">${ico('history')}</span><span class="ap-row-text"><strong>Restore preview backup</strong><small>Replace this browser’s local progress from a JSON file</small></span>${ico('chevron', 18)}</button><input class="sr-only" type="file" id="ap-backup-file" accept=".json,application/json" aria-label="Choose Aurum Play backup JSON file"><button class="ap-menu-row ap-danger" type="button" data-action="reset-balance"><span class="ap-menu-icon">${ico('refresh')}</span><span class="ap-row-text"><strong>Reset practice balance</strong><small>History and profile are kept</small></span>${ico('chevron', 18)}</button></section><section class="panel ap-about"><span class="ap-brand-seal">A</span><div><strong>Aurum Play</strong><p>Practice collection · Version 2.0</p></div><span class="ap-demo-tag">LOCAL</span></section>${demoNote()}`;
  }
  function renderSupport() {
    return `${heading('Customer service', 'A little guidance, right here')}<section class="ap-support-hero"><span>${ico('headphones', 48)}</span><h2>How can we help?</h2><p>Find answers about your demo experience.</p><label class="ap-search">${ico('search', 18)}<input type="search" aria-label="Search help" placeholder="Search help topics" data-help-search></label></section>${section('Frequently asked questions')}<div class="ap-faq-list">${FAQ.map(([question, answer], i) => `<details class="ap-faq" data-faq-index="${i}"><summary>${esc(question)}${ico('chevron', 17)}</summary><p>${esc(answer)}</p></details>`).join('')}</div><p class="ap-help-empty" data-help-empty hidden>No matching topics. Try “wallet”, “rewards” or “profile”.</p><section class="panel ap-service-note"><span>${ico('shield', 24)}</span><div><h3>Find the answer you need.</h3><p>Search a topic or explore the questions above.</p></div></section>`;
  }
  function renderNotifications() {
    const notifications = [
      { title: 'Welcome to Aurum Play', text: 'Your practice wallet starts with 10,000 virtual credits. Explore the lobby and try a round.', icon: 'play', route: 'home', label: 'Explore games' },
      { title: 'Your welcome gift is ready', text: 'Redeem AURUM2026 in Gifts for 250 demo credits. Each profile can use the code once.', icon: 'gift', route: 'gifts', label: 'Open gifts' },
      { title: 'Build a seven-day streak', text: 'Visit Attendance each day for a growing local reward. The final day awards 250 demo credits.', icon: 'activity', route: 'attendance', label: 'View attendance' }
    ];
    return `${heading('Notifications', 'Everything new, in one place')}<div class="ap-notifications">${notifications.map((item, i) => `<article class="panel ap-notification"><span class="ap-notification-icon n${i}">${ico(item.icon, 24)}</span><div><small>PRACTICE UPDATE</small><h2>${item.title}</h2><p>${item.text}</p><button type="button" class="ap-text-button" data-nav="${item.route}">${item.label}</button></div></article>`).join('')}</div>${demoNote('These are preview notices for your practice collection.')}`;
  }
  function renderRewards() {
    const claimed = state().rewardWheel?.lastClaim === indiaDay();
    return `${heading('Lucky Wheel', 'A daily moment of surprise', 'activity')}<section class="ap-wheel-intro"><span class="ap-eyebrow">DAILY PRACTICE REWARD</span><h2>A little spin.<br><em>A new surprise.</em></h2><p>One free spin each day. Every segment holds virtual credits.</p></section><div class="ap-wheel-stage"><span class="ap-wheel-pointer" aria-hidden="true"></span><div class="ap-reward-wheel" data-wheel>${REWARDS.map((amount, index) => `<span style="--segment:${index}"><b>${amount}</b><small>ⓒ</small></span>`).join('')}<div class="ap-wheel-center">${ico('gift', 31)}</div></div><span class="ap-wheel-shadow"></span></div><button type="button" class="button primary ap-wide ap-spin-button" data-action="spin" ${claimed ? 'disabled' : ''}>${claimed ? 'Today’s reward collected' : 'Spin for free'}</button><div class="ap-wheel-result" data-wheel-result aria-live="polite">${claimed ? `<strong>+${money(state().rewardWheel?.lastReward || 0)} credits</strong><p>Come back tomorrow for another spin.</p>` : '<p>25–500 demo credits · No purchase required</p>'}</div><div class="panel ap-wheel-rules"><h3>How it works</h3><ol><li>Spin once per India calendar day.</li><li>Every segment has an equal chance.</li><li>Credits appear in your local demo wallet.</li></ol></div>${demoNote()}`;
  }
  function attendanceInfo() {
    return attendanceStep(state().attendance);
  }
  function renderAttendance() {
    const { already, streak, next, reward } = attendanceInfo();
    const completed = already ? (streak - 1) % 7 + 1 : next;
    return `${heading('Attendance bonus', 'A small reward. Every day.', 'activity')}<section class="ap-attendance-intro"><span class="ap-streak-flame">${ico('activity', 38)}</span><h2><strong>${streak}</strong> day${streak === 1 ? '' : 's'}</h2><p>Current check-in streak</p></section><div class="ap-attendance-days">${ATTENDANCE.map((amount, index) => `<div class="ap-day ${index < completed ? 'claimed' : ''} ${index === next && !already ? 'today' : ''} ${index === 6 ? 'final' : ''}"><span>Day ${index + 1}</span><span class="ap-day-icon">${ico(index < completed ? 'check' : index === 6 ? 'trophy' : 'gift', index === 6 ? 34 : 26)}</span><strong>${amount}</strong><small>credits</small>${index === next && !already ? '<b>TODAY</b>' : ''}</div>`).join('')}</div><button class="button primary ap-wide" type="button" data-action="attendance-claim" ${already ? 'disabled' : ''}>${already ? 'Checked in for today' : `Check in · +${reward} credits`}</button><div class="panel ap-attendance-rules"><h3>Keep your streak going</h3><p>Check in on consecutive days to move through the seven rewards. After day seven, the reward cycle starts again. A missed day starts a new streak.</p><p>Check-ins reset at midnight in India.</p></div>${demoNote()}`;
  }
  function renderGifts() {
    const claimed = (state().giftCodes || []).includes('AURUM2026');
    return `${heading('Gifts', 'Something good inside', 'activity')}<div class="ap-gift-hero"><span class="ap-gift-halo"></span><span class="ap-gift-illustration">${ico('gift', 108)}</span><i class="spark s1">✦</i><i class="spark s2">✧</i><i class="spark s3">✦</i></div><div class="ap-gift-intro"><span class="ap-eyebrow">A WELCOME FROM US</span><h2>Your next little surprise</h2><p>Enter your redemption code to receive demo gift credits.</p></div><form class="panel ap-gift-form" data-form="gift"><label class="field" for="ap-gift-code">Redemption code<input id="ap-gift-code" class="input" name="code" type="text" placeholder="Enter gift code" maxlength="32" autocomplete="off" autocapitalize="characters" required ${claimed ? 'disabled' : ''}></label><p class="ap-form-error" data-form-error role="alert"></p><button class="button primary ap-wide" type="submit" ${claimed ? 'disabled' : ''}>${claimed ? 'Welcome gift collected' : 'Receive gift'}</button></form><div class="ap-welcome-code"><div><small>YOUR DEMO WELCOME CODE</small><strong>AURUM2026</strong><span>250 virtual credits · One use</span></div><button class="ap-icon-button" type="button" data-action="use-gift-code" aria-label="Use welcome code" ${claimed ? 'disabled' : ''}>${ico(claimed ? 'check' : 'copy', 22)}</button></div>${demoNote()}`;
  }
  function renderBonusDetails() {
    const items = ledger();
    return `${heading('Bonus details', 'A record of every reward', 'activity')}<section class="ap-bonus-summary compact"><div class="ap-bonus-values"><div><span>Today</span><strong>${money(todayBonus())}</strong></div><div><span>All time</span><strong>${money(state().bonus)}</strong></div></div><span class="ap-unit">DEMO CREDITS</span></section>${items.length ? `<div class="ap-ledger">${items.map(item => `<div class="ap-ledger-row"><span class="ap-ledger-icon">${ico('gift')}</span><div><strong>${esc(item.title)}</strong><small>${when(item.at)}</small></div><b>+${money(item.amount)}</b></div>`).join('')}</div>` : empty('Your rewards belong here', 'Visit Attendance, Gifts or the Lucky Wheel to collect your first demo reward.', 'Explore rewards', 'activity', 'gift')}${demoNote()}`;
  }
  function renderInvitation() {
    return `${heading('Invitation', 'Share a little play', 'promotion')}<section class="ap-invitation-card"><span class="ap-brand-seal">A</span><span class="ap-eyebrow">YOU’RE INVITED</span><h2>A new place<br>to <em>play.</em></h2><p>Discover Aurum Play’s<br>interactive game demo.</p><div class="ap-invite-code"><small>YOUR INVITATION CODE</small><strong>${esc(state().referralCode || 'AURUM1001')}</strong></div><span class="ap-demo-tag">LOCAL PREVIEW</span></section><button class="button primary ap-wide" type="button" data-action="copy-link">${ico('copy', 19)}Copy demo invitation link</button><button class="button ap-wide" type="button" data-action="copy-code">Copy invitation code</button><section class="panel ap-invite-info"><h3>Bring your people together.</h3><p>Share the invitation code when you are ready. In this preview, copying the code or link does not send an invitation or create a team member.</p><button class="ap-text-button" type="button" data-nav="rules">View invitation rules</button></section>${demoNote('Copying creates no invitation message and sends no data to another person.')}`;
  }
  function renderTeam() {
    return `${heading('Your team', 'Direct and team overview', 'promotion')}<div class="ap-team-summary"><div><strong>0</strong><span>Direct members</span></div><div><strong>0</strong><span>Total team</span></div></div><label class="ap-search">${ico('search', 18)}<input type="search" placeholder="Search member ID" aria-label="Search member ID" data-team-search></label><div class="ap-tabs" role="tablist" aria-label="Team type"><button class="selected" role="tab" aria-selected="true" data-team-filter="direct" type="button">Direct</button><button role="tab" aria-selected="false" data-team-filter="team" type="button">Team</button></div><div data-team-result>${empty('Your team starts here', 'Members will appear here when they join. You can preview your invitation card now.', 'View invitation', 'invitation', 'promotion')}</div>${demoNote('Your preview team is empty.')}`;
  }
  function renderCommission() {
    return `${heading('Commission detail', 'Your promotion activity', 'promotion')}<section class="ap-commission-balance"><span>Total commission</span><strong>0.00</strong><small>DEMO PREVIEW</small></section><div class="ap-filter-row"><label class="field">Period<select class="input" data-commission-period><option>All time</option><option>Today</option><option>This week</option><option>This month</option></select></label></div><div data-commission-empty>${empty('No commissions yet', 'Your commission activity will appear here when available.', 'View promotion', 'promotion', 'wallet')}</div>${demoNote()}`;
  }
  function renderRules() {
    return `${heading('How it works', 'Clear rules for this version', 'promotion')}<div class="ap-rule-sections"><section class="panel"><span class="ap-rule-icon">${ico('play', 25)}</span><h2>Play in practice mode</h2><p>Every balance, game stake and reward uses virtual demo credits. These credits have no cash value. Game results in this version are local simulations.</p></section><section class="panel"><span class="ap-rule-icon">${ico('promotion', 25)}</span><h2>Invitation preview</h2><p>View your invitation card and copy its code or preview link. Copying a link does not send a message to anyone. Team and commission records are empty in this preview.</p></section><section class="panel"><span class="ap-rule-icon">${ico('gift', 25)}</span><h2>Local rewards</h2><p>Attendance and the reward wheel can each be claimed once per India calendar day. The welcome gift is available once per local profile. Daily rebates count eligible game stake once.</p></section><section class="panel"><span class="ap-rule-icon">${ico('shield', 25)}</span><h2>Your data stays here</h2><p>Profile details, settings and history are saved in this browser. This demo does not collect account passwords or payment details and makes no requests to the reference site.</p></section></div><button class="button primary ap-wide" type="button" data-nav="home">Explore games</button>`;
  }
  function rebateInfo() {
    const used = todayGames(state()).reduce((sum, item) => sum + Math.max(0, number(item.stake)), 0);
    const due = Math.min(100, Math.floor(used) / 100);
    const rebate = state().practiceRebate || {};
    const claimed = rebate.day === indiaDay() ? number(rebate.claimed) : 0;
    return { used, due, claimed, available: Math.max(0, Math.round((due - claimed) * 100) / 100) };
  }
  function renderRebate() {
    const info = rebateInfo();
    return `${heading('Practice rebate', 'Your activity overview', 'activity')}<section class="ap-rebate-hero"><span>${ico('wallet', 44)}</span><h2>Small rewards.<br>More play.</h2><p>Daily practice rebate</p><small>FREE VIRTUAL CREDITS</small></section><div class="ap-rebate-metrics"><div><span>Eligible credits played</span><strong>${money(info.used)}</strong></div><div><span>Already collected today</span><strong>${money(info.claimed)}</strong></div><div><span>Available to collect</span><strong>${money(info.available)}</strong></div></div><button class="button primary ap-wide" type="button" data-action="collect-rebate" ${info.available <= 0 ? 'disabled' : ''}>${info.available > 0 ? `Collect ${money(info.available)} credits` : 'No rebate available yet'}</button><section class="panel ap-rebate-rules"><h3>Practice rebate rules</h3><p>Completed local game rounds are eligible. Wallet additions and rewards do not count as play. Collect 1% of eligible credits played, up to 100 credits per India calendar day.</p><p>Only new eligible play increases the amount you can collect.</p></section><button class="ap-text-button ap-centered" type="button" data-nav="history">View game history</button>${demoNote('Practice rewards use free credits with no cash value.')}`;
  }
  function renderVip() {
    const rounds = completedGames(state()).length, level = Math.min(5, Math.floor(rounds / 10)), progress = Math.min(100, (rounds % 10) * 10);
    return `${heading('VIP Club', 'Your demo milestones')}<section class="ap-vip-card"><span class="ap-vip-emblem">${ico('trophy', 59)}</span><div><small>AURUM PLAY CLUB</small><h2>VIP ${level}</h2><p>${level === 5 ? 'Highest demo milestone reached' : `${10 - rounds % 10} more rounds to your next level`}</p></div><div class="ap-progress" role="progressbar" aria-valuenow="${level === 5 ? 100 : progress}" aria-valuemin="0" aria-valuemax="100" aria-label="VIP level progress"><span style="width:${level === 5 ? 100 : progress}%"></span></div></section>${section('Practice milestones')}<div class="ap-vip-levels">${[0, 1, 2, 3, 4, 5].map((n) => `<div class="ap-vip-level ${level >= n ? 'unlocked' : ''}"><span>${ico(level >= n ? 'star' : 'shield', 24)}</span><div><strong>VIP ${n}</strong><small>${n * 10} completed rounds</small></div><b>${level >= n ? 'Reached' : 'Locked'}</b></div>`).join('')}</div>${demoNote('Milestones are presentation features based on local play, not a paid membership.')}`;
  }

  const renderers = { activity: renderActivity, promotion: renderPromotion, account: renderAccount, wallet: renderWallet, history: renderHistory, settings: renderSettings, support: renderSupport, notifications: renderNotifications, rewards: renderRewards, attendance: renderAttendance, gifts: renderGifts, 'bonus-details': renderBonusDetails, invitation: renderInvitation, team: renderTeam, commission: renderCommission, rules: renderRules, rebate: renderRebate, vip: renderVip };
  function render() {
    if (!active) return;
    const renderer = renderers[page];
    container.innerHTML = `<div class="pages-page" data-page="${esc(page)}">${renderer ? renderer() : `${heading('Coming into focus', 'This section is still taking shape', 'home')}${empty('Choose your next destination', 'The lobby, rewards and account pages are ready to explore.', 'Return home')}`}</div>`;
  }

  function editProfile() {
    const s = state();
    openModal({ title: 'Edit demo profile', html: `<form id="ap-profile-form"><label class="field" for="ap-profile-name">Nickname<input class="input" id="ap-profile-name" name="name" maxlength="32" autocomplete="off" value="${esc(s.profile?.name || 'Player One')}" required></label><fieldset class="ap-avatar-choices"><legend>Avatar</legend>${[['orbit', 'account', 'Orbit'], ['crown', 'trophy', 'Champion'], ['spark', 'star', 'Spark']].map(([value, glyph, label]) => `<label><input type="radio" name="avatar" value="${value}" ${s.profile?.avatar === value || (!s.profile?.avatar && value === 'orbit') ? 'checked' : ''}><span>${ico(glyph, 26)}<small>${label}</small></span></label>`).join('')}</fieldset><p class="ap-form-error" id="ap-profile-error" role="alert"></p><p class="muted">This changes your local demo profile only.</p></form>`, onMount(dialog) { dialog.querySelector('form')?.addEventListener('submit', event => event.preventDefault()); dialog.querySelector('input')?.focus(); }, actions: [{ label: 'Cancel', onClick: close => close() }, { label: 'Save profile', primary: true, onClick(close) { const form = document.getElementById('ap-profile-form'); const values = new FormData(form); const name = String(values.get('name') || '').trim(); if (name.length < 2 || name.length > 32) { form.querySelector('#ap-profile-error').textContent = 'Use a nickname between 2 and 32 characters.'; return; } const avatar = String(values.get('avatar') || 'orbit'); updateState(old => ({ ...old, profile: { ...old.profile, name, avatar } })); close(); render(); toast('Demo profile updated'); } }] });
  }
  function showHistoryDetail(id) {
    const item = (state().history || []).find(x => x.id === id);
    if (!item) return;
    openModal({ title: item.title || 'Activity details', html: `<dl class="ap-detail-list"><div><dt>Time</dt><dd>${when(item.at)} IST</dd></div><div><dt>Result</dt><dd>${esc(String(item.result || item.status || 'Completed'))}</dd></div><div><dt>Credits played</dt><dd>${money(item.stake)}</dd></div><div><dt>Credits returned</dt><dd>${money(item.reward)}</dd></div><div><dt>Net change</dt><dd>${money(number(item.reward) - number(item.stake))}</dd></div><div><dt>Record ID</dt><dd class="ap-record-id">${esc(item.id)}</dd></div></dl><p class="muted">Local demo record · Virtual credits only</p>`, actions: [{ label: 'Done', primary: true, onClick: close => close() }] });
  }
  function resetBalance() {
    openModal({ title: 'Reset practice balance?', html: '<p>Your demo wallet will return to 10,000 virtual credits. Your profile, game history, rewards and settings will be kept.</p>', actions: [{ label: 'Cancel', onClick: close => close() }, { label: 'Reset balance', primary: true, onClick(close) { updateState(old => ({ ...old, balance: 10000, history: [{ id: recordId('reset'), game: 'wallet', title: 'Practice balance reset', at: new Date().toISOString(), stake: 0, reward: 10000 - number(old.balance), result: 'Balance set to 10,000', status: 'wallet' }, ...(old.history || [])].slice(0, 1000) })); close(); render(); toast('Practice balance reset to 10,000'); } }] });
  }
  function showEvent(id) {
    if (id === 'rebate') return nav('rebate');
    if (id === 'invitation') return nav('invitation');
    if (id === 'weekly') return nav('attendance');
    if (id === 'explore') {
      const played = [...new Set(todayGames(state()).map(x => x.game))];
      const claimed = (state().rewardTasks || []).includes(`explore:${indiaDay()}`);
      openModal({ title: 'Daily Game Challenge', html: `<p>Complete practice rounds in three different game families today.</p><div class="ap-challenge-progress"><strong>${Math.min(3, played.length)} / 3</strong><span>game families explored</span></div><p>Reward: <strong>150 virtual credits</strong></p>${claimed ? '<p class="muted">Today’s challenge reward is already collected.</p>' : ''}`, actions: [{ label: claimed ? 'Done' : played.length >= 3 ? 'Collect 150 credits' : 'Explore games', primary: true, onClick(close) { if (!claimed && played.length >= 3) { let didClaim = false; updateState(old => { const key = `explore:${indiaDay()}`; if ((old.rewardTasks || []).includes(key)) return old; didClaim = true; return credit({ ...old, rewardTasks: [...(old.rewardTasks || []), key] }, 150, 'Daily Game Challenge', 'challenge'); }); if (didClaim) toast('150 demo credits collected'); close(); render(); } else { close(); if (!claimed) nav('home'); } } }] });
      return;
    }
    const event = ACTIVITY_EVENTS.find(x => x.id === id);
    if (event) modalInfo(event.title, event.detail);
  }
  function spin() {
    if (wheelBusy || state().rewardWheel?.lastClaim === indiaDay()) return;
    wheelBusy = true;
    const random = new Uint32Array(1);
    crypto.getRandomValues(random);
    const index = random[0] % REWARDS.length, reward = REWARDS[index];
    let didClaim = false;
    updateState(old => { if (old.rewardWheel?.lastClaim === indiaDay()) return old; didClaim = true; return credit({ ...old, rewardWheel: { lastClaim: indiaDay(), lastReward: reward, total: number(old.rewardWheel?.total) + reward } }, reward, 'Daily Lucky Wheel', 'wheel'); });
    if (!didClaim) { wheelBusy = false; render(); return; }
    const wheel = container.querySelector('[data-wheel]'), button = container.querySelector('[data-action="spin"]'), result = container.querySelector('[data-wheel-result]');
    if (button) { button.disabled = true; button.textContent = 'Spinning…'; }
    if (result) result.innerHTML = '<p>Finding your daily surprise…</p>';
    const reduced = !!state().preferences?.reducedMotion;
    if (wheel) { wheel.style.transitionDuration = reduced ? '0.08s' : '3.5s'; wheel.style.transform = `rotate(${1800 + 360 - (index * 45 + 22.5)}deg)`; }
    schedule(() => { wheelBusy = false; if (button) button.textContent = 'Today’s reward collected'; if (result) result.innerHTML = `<strong>+${reward} credits</strong><p>Added to your demo wallet. Come back tomorrow!</p>`; toast(`${reward} demo credits collected`); }, reduced ? 120 : 3600);
  }
  function claimAttendance() {
    let amount = 0;
    updateState(old => {
      const step = attendanceStep(old.attendance);
      if (step.already) return old;
      amount = step.reward;
      return credit({ ...old, attendance: step.afterClaim }, amount, `Attendance · Day ${step.next + 1}`, 'attendance');
    });
    render();
    if (amount) toast(`${amount} demo credits collected. See you tomorrow!`);
  }
  function claimRebate() {
    let amount = 0;
    updateState(old => {
      const used = todayGames(old).reduce((sum, item) => sum + Math.max(0, number(item.stake)), 0), due = Math.min(100, Math.floor(used) / 100);
      const claimed = old.practiceRebate?.day === indiaDay() ? number(old.practiceRebate.claimed) : 0;
      amount = Math.max(0, Math.round((due - claimed) * 100) / 100);
      if (!amount) return old;
      return credit({ ...old, practiceRebate: { day: indiaDay(), claimed: due } }, amount, 'Daily practice rebate', 'rebate');
    });
    render(); if (amount) toast(`${money(amount)} demo rebate credits collected`);
  }
  function exportHistory() {
    const payload = { product: 'Aurum Play', mode: 'local-demo', exportedAt: new Date().toISOString(), profile: { name: state().profile?.name, id: state().profile?.id }, history: state().history || [] };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = `aurum-play-history-${indiaDay()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); toast('Demo history exported');
  }

  function exportBackup() {
    try {
      const payload=createLocalBackup(state());
      const url=URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)],{type:'application/json'}));
      const a=document.createElement('a');a.href=url;a.download=`aurum-play-backup-${indiaDay()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      toast('Full local preview backup exported');
    } catch (error) {toast(error.message || 'Backup could not be exported');}
  }
  async function handleBackupFile(file) {
    if (!file) return;
    try {
      if (file.size>2_000_000) throw new Error('Choose a backup JSON file smaller than 2 MB.');
      const restored=parseLocalBackup(await file.text());
      if (!active) return;
      openModal({title:'Restore local preview?',html:'<p class="muted">This will replace your current practice balance, history, favourites, rewards and saved rooms on this browser. Export your current backup first if you want to keep it. This does not log you in or connect to other devices.</p>',actions:[{label:'Cancel'},{label:'Replace local progress',primary:true,onClick(close){updateState(()=>restored);close();render();toast('Preview backup restored. Sign in locally to play.');}}]});
    } catch(error){if(active)toast(error.message||'This backup could not be read');}
  }
  on(container,'change',event=>{
    if(event.target?.id!=='ap-backup-file')return;
    const file=event.target.files?.[0];event.target.value='';
    void handleBackupFile(file);
  });
  on(container, 'click', event => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    if (button.dataset.nav) { nav(button.dataset.nav, button.dataset.navParams ? { focus: button.dataset.navParams } : {}); return; }
    if (button.dataset.event) { showEvent(button.dataset.event); return; }
    if (button.dataset.historyId) { showHistoryDetail(button.dataset.historyId); return; }
    if (button.dataset.amount) { const input = container.querySelector('#ap-topup-amount'); if (input) input.value = button.dataset.amount; container.querySelectorAll('[data-amount]').forEach(b => { const selected = b === button; b.classList.toggle('selected', selected); b.setAttribute('aria-pressed', String(selected)); }); return; }
    if (button.dataset.historyFilter) { historyFilter = button.dataset.historyFilter; historyLimit = 20; container.querySelectorAll('[data-history-filter]').forEach(b => { b.classList.toggle('selected', b === button); b.setAttribute('aria-selected', String(b === button)); }); container.querySelector('[data-history-results]').innerHTML = renderHistoryRows(); return; }
    if (button.dataset.teamFilter) { container.querySelectorAll('[data-team-filter]').forEach(b => { b.classList.toggle('selected', b === button); b.setAttribute('aria-selected', String(b === button)); }); container.querySelector('[data-team-result]').innerHTML = empty(button.dataset.teamFilter === 'team' ? 'No team members connected' : 'Your team starts here', 'Members will appear here when they join.', 'View invitation', 'invitation', 'promotion'); return; }
    switch (button.dataset.action) {
      case 'copy-code': copyText(state().referralCode || 'AURUM1001', 'Invitation code copied'); break;
      case 'copy-link': copyText(invitationLink(), 'Local demo invitation link copied'); break;
      case 'copy-id': copyText(state().profile?.id || 'AP100001', 'Demo profile ID copied'); break;
      case 'edit-profile': editProfile(); break;
      case 'sign-in': ctx.requestSignIn?.('account'); break;
      case 'sign-out': ctx.signOut?.(); break;
      case 'refresh-balance': toast(`Your local balance is ${money(state().balance)} credits`); break;
      case 'reset-balance': resetBalance(); break;
      case 'spin': spin(); break;
      case 'attendance-claim': claimAttendance(); break;
      case 'collect-rebate': claimRebate(); break;
      case 'export-history': exportHistory(); break;
      case 'export-backup': exportBackup(); break;
      case 'import-backup': container.querySelector('#ap-backup-file')?.click(); break;
      case 'more-history': historyLimit += 20; container.querySelector('[data-history-results]').innerHTML = renderHistoryRows(); break;
      case 'use-gift-code': { const input = container.querySelector('#ap-gift-code'); if (input) { input.value = 'AURUM2026'; input.focus(); } break; }
    }
  });
  on(container, 'submit', event => {
    const form = event.target.closest('form');
    if (!form?.dataset.form) return;
    event.preventDefault();
    const values = new FormData(form), error = form.querySelector('[data-form-error]');
    if (form.dataset.form === 'topup') {
      const amount = Number(values.get('amount'));
      if (!Number.isSafeInteger(amount) || amount < 1 || amount > 100000) { if (error) error.textContent = 'Enter a whole number from 1 to 100,000.'; return; }
      if (number(state().balance) + amount > 1000000) { if (error) error.textContent = 'The demo wallet limit is 1,000,000 credits. Reset your practice balance to continue.'; return; }
      updateState(old => ({ ...old, balance: number(old.balance) + amount, history: [{ id: recordId('wallet'), game: 'wallet', title: 'Demo credits added', at: new Date().toISOString(), stake: 0, reward: amount, result: `${amount.toLocaleString('en-IN')} virtual credits added`, status: 'wallet' }, ...(old.history || [])].slice(0, 1000) })); render(); toast(`${amount.toLocaleString('en-IN')} demo credits added`);
    }
    if (form.dataset.form === 'gift') {
      const code = String(values.get('code') || '').trim().toUpperCase();
      if (code !== 'AURUM2026') { if (error) error.textContent = 'That demo code was not found. Try AURUM2026.'; return; }
      if ((state().giftCodes || []).includes(code)) { if (error) error.textContent = 'This welcome code has already been redeemed.'; return; }
      let didClaim = false;
      updateState(old => { if ((old.giftCodes || []).includes(code)) return old; didClaim = true; return credit({ ...old, giftCodes: [...(old.giftCodes || []), code] }, 250, 'Welcome gift', 'gift'); });
      render(); if (didClaim) toast('Welcome gift received · +250 demo credits');
    }
  });
  on(container, 'input', event => {
    const target = event.target;
    if (target.matches('[data-history-search]')) { historyQuery = target.value.slice(0, 100); historyLimit = 20; container.querySelector('[data-history-results]').innerHTML = renderHistoryRows(); }
    if (target.matches('[data-help-search]')) { const query = target.value.trim().toLowerCase(); let visible = 0; container.querySelectorAll('[data-faq-index]').forEach(el => { const match = FAQ[Number(el.dataset.faqIndex)].join(' ').toLowerCase().includes(query); el.hidden = !match; if (match) visible++; }); container.querySelector('[data-help-empty]').hidden = visible > 0; }
    if (target.matches('[data-team-search]')) { const query = target.value.trim(); container.querySelector('[data-team-result]').innerHTML = empty(query ? 'No matching members' : 'Your team starts here', query ? `No local demo member matches “${query.slice(0, 50)}”.` : 'Members will appear here when they join.', query ? '' : 'View invitation', 'invitation', 'promotion'); }
    if (target.id === 'ap-topup-amount') container.querySelectorAll('[data-amount]').forEach(b => { const selected = b.dataset.amount === target.value; b.classList.toggle('selected', selected); b.setAttribute('aria-pressed', String(selected)); });
  });
  on(container, 'change', event => {
    const target = event.target;
    if (target.dataset.setting) {
      const key = target.dataset.setting;
      if (!['sound', 'reducedMotion', 'language'].includes(key)) return;
      const value = key === 'language' ? (target.value === 'hi' ? 'hi' : 'en') : target.checked;
      updateState(old => ({ ...old, preferences: { ...old.preferences, [key]: value } }));
      if (key === 'reducedMotion') document.documentElement.classList.toggle('reduce-motion', !!value);
      if (key === 'language') { const note = container.querySelector('.ap-setting-note'); if (note) note.textContent = value === 'hi' ? 'हिन्दी preference सेव है। इस preview में game labels English में हैं।' : 'Preference is saved locally. This preview uses English game labels.'; }
      toast('Preference saved');
    }
    if (target.matches('[data-commission-period]')) { container.querySelector('[data-commission-empty]').innerHTML = empty(`No commissions · ${target.value.toLowerCase()}`, 'Your commission activity will appear here when available.', 'View promotion', 'promotion', 'wallet'); }
  });

  render();
  if (page === 'wallet' && params.focus === 'topup') schedule(() => container.querySelector('#ap-topup-amount')?.focus(), 50);
  return () => { active = false; controller.abort(); for (const timer of timers) clearTimeout(timer); timers.clear(); };
}
