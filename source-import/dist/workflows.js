const WORKFLOW_RETURN_NAMES = new Set(['home', 'game', 'account', 'wallet', 'match-rooms', 'tasks', 'compound']);
const WORKFLOW_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function workflowDisplayName(value) {
  const name = String(value || '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
  if (name.length < 2 || name.length > 32) throw new Error('Use a display name between 2 and 32 characters.');
  return name;
}

export function workflowReturnRoute(params = {}, gameList = []) {
  const name = WORKFLOW_RETURN_NAMES.has(params.next) ? params.next : 'home';
  if (name === 'game') {
    const game = gameList.find(item => item.id === params.id);
    if (!game) return { name: 'home', params: {} };
    const duration = Number(params.duration);
    return { name, params: { id: game.id, duration: game.durations.includes(duration) ? duration : game.durations[0] } };
  }
  if (name === 'match-rooms') {
    const safe = {};
    if (['create', 'join'].includes(params.action)) safe.action = params.action;
    if (typeof params.code === 'string' && /^[A-Z2-9]{6}$/.test(params.code.toUpperCase().trim())) safe.code = params.code.toUpperCase().trim();
    return { name, params: safe };
  }
  return { name, params: {} };
}

export function workflowRoomRecords(raw, gameIds = []) {
  if (!Array.isArray(raw)) return [];
  const seenIds = new Set();
  const seenCodes = new Set();
  return raw.filter(item => {
    if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !item.id || item.id.length > 100) return false;
    if (typeof item.code !== 'string' || !/^[A-Z2-9]{6}$/.test(item.code) || !gameIds.includes(item.gameId)) return false;
    if (!['active', 'closed'].includes(item.status) || typeof item.createdAt !== 'string' || !Number.isFinite(Date.parse(item.createdAt))) return false;
    if (seenIds.has(item.id) || seenCodes.has(item.code)) return false;
    seenIds.add(item.id);
    seenCodes.add(item.code);
    return true;
  }).sort((a, b) => Number(a.status === 'closed') - Number(b.status === 'closed')).slice(0, 20).map(item => ({
    id: item.id,
    code: item.code,
    name: typeof item.name === 'string' && item.name.trim() ? item.name.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 40) : 'Practice room',
    gameId: item.gameId,
    status: item.status,
    createdAt: new Date(item.createdAt).toISOString(),
    updatedAt: Number.isFinite(Date.parse(item.updatedAt)) ? new Date(item.updatedAt).toISOString() : new Date(item.createdAt).toISOString()
  }));
}

function workflowRandomCode(randomBytes) {
  const bytes = randomBytes ? randomBytes(6) : new Uint8Array(6);
  if (!randomBytes) {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(bytes);
    else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes).slice(0, 6).map(value => WORKFLOW_CODE_ALPHABET[Number(value) % WORKFLOW_CODE_ALPHABET.length]).join('');
}

export function workflowCreateRoom(existing, input, gameIds, options = {}) {
  const rooms = workflowRoomRecords(existing, gameIds);
  const name = String(input?.name || '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
  if (name.length < 2 || name.length > 40) throw new Error('Use a room name between 2 and 40 characters.');
  if (!gameIds.includes(input?.gameId)) throw new Error('Choose one of the available games.');
  if (rooms.filter(item => item.status === 'active').length >= 20) throw new Error('Your preview has 20 active rooms. Close a room before creating another.');
  let code = '';
  for (let attempt = 0; attempt < 32; attempt += 1) {
    const candidate = workflowRandomCode(options.randomBytes);
    if (/^[A-Z2-9]{6}$/.test(candidate) && !rooms.some(item => item.code === candidate)) { code = candidate; break; }
  }
  if (!code) throw new Error('A room code could not be created. Please try again.');
  const createdAt = new Date(options.now || Date.now()).toISOString();
  return { id: 'room-' + Date.parse(createdAt) + '-' + code, code, name, gameId: input.gameId, createdAt, updatedAt: createdAt, status: 'active' };
}

export function workflowFindRoom(existing, value, gameIds) {
  const code = String(value || '').replace(/[\s-]/g, '').toUpperCase();
  if (!/^[A-Z2-9]{6}$/.test(code)) return null;
  return workflowRoomRecords(existing, gameIds).find(item => item.code === code && item.status === 'active') || null;
}

export function mountWorkflow(container, route, ctx) {
  const { esc, icon, getState, updateState, navigate, openModal, toast } = ctx;
  const params = route.params || {};
  const gameList = ctx.games || [];
  const gameIds = gameList.map(item => item.id);
  let disposed = false;
  let roomTab = 'active';
  let roomSelection = null;
  let taskTab = 'today';
  let compoundTab = ['overview', 'tasks', 'history'].includes(params.tab) ? params.tab : 'overview';

  const signedIn = () => typeof ctx.isSignedIn === 'function' ? ctx.isSignedIn() : getState().previewSession?.active === true;
  const roomState = () => workflowRoomRecords(getState().rooms, gameIds);
  const gameTitle = id => gameList.find(item => item.id === id)?.title || 'Practice game';
  const art = kind => '<div class="wf-orbit wf-orbit-' + kind + '" aria-hidden="true"><i></i><i></i><i></i><b></b></div>';
  const button = (label, action, primary = false, glyph = '') => '<button class="button' + (primary ? ' primary' : '') + '" data-wf-action="' + action + '">' + (glyph ? icon(glyph, 19) : '') + esc(label) + '</button>';
  const crumb = label => '<div class="wf-breadcrumb"><button data-wf-action="account">' + icon('back', 17) + 'Account</button><span aria-hidden="true">/</span><span>' + esc(label) + '</span></div>';
  const empty = (glyph, title, copy, actions = '') => '<div class="wf-empty"><span class="wf-empty-symbol">' + icon(glyph, 40) + '</span><h2>' + esc(title) + '</h2><p>' + esc(copy) + '</p>' + (actions ? '<div class="wf-empty-actions">' + actions + '</div>' : '') + '</div>';
  const prettyTime = value => new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });

  function navigateTo(name, nextParams = {}) { if (!disposed) navigate(name, nextParams); }
  function requireProfile(nextParams = {}) {
    if (signedIn()) return true;
    ctx.requestSignIn('match-rooms', nextParams);
    return false;
  }
  function handleTabs(attribute, selected, onSelect) {
    const tabs = [...container.querySelectorAll('[' + attribute + ']')];
    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => onSelect(tab.getAttribute(attribute)));
      tab.addEventListener('keydown', event => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length;
        onSelect(tabs[nextIndex].getAttribute(attribute));
      });
      tab.tabIndex = tab.getAttribute(attribute) === selected ? 0 : -1;
    });
  }
  function focusTab(attribute, value) { container.querySelector('[' + attribute + '="' + value + '"]')?.focus({ preventScroll: true }); }
  function bindActions(actions = {}) {
    container.querySelectorAll('[data-wf-action]').forEach(element => element.addEventListener('click', () => {
      const key = element.dataset.wfAction;
      if (actions[key]) actions[key]();
      else if (['account', 'home', 'tasks', 'compound', 'match-rooms'].includes(key)) navigateTo(key);
    }));
  }

  function renderAuth() {
    const signup = route.name === 'signup';
    const initialName = signup ? '' : getState().profile?.name || '';
    const destination = workflowReturnRoute(params, gameList);
    container.innerHTML = [
      '<section class="workflow-page wf-auth-page">',
      '<div class="wf-auth-head"><button class="wf-text-link" data-wf-action="home">', icon('back', 18), 'Back to games</button><span class="wf-pill">LOCAL PREVIEW</span></div>',
      '<div class="wf-auth-layout"><div class="wf-auth-aside"><span class="wf-eyebrow">YOUR SPACE TO PLAY</span><h1>', signup ? 'Make it<br>your space.' : 'Welcome<br>back.', '</h1>',
      '<p class="wf-lead">', signup ? 'A name. A favourite game.<br>A little time for yourself.' : 'Your games, favourites and<br>next round are waiting.', '</p>', art('auth'),
      '<div class="wf-auth-note">', icon('shield', 20), '<span>A local profile for this preview.<br>No email or password needed.</span></div></div>',
      '<div class="wf-auth-card"><span class="wf-eyebrow">AURUM PLAY</span><h2>', signup ? 'Create your preview profile' : 'Continue with your profile', '</h2>',
      '<p class="wf-muted">Choose how your name appears in the app.</p>',
      '<form id="wf-auth-form" class="wf-form"><label class="field" for="wf-display-name">Display name<input class="input" id="wf-display-name" name="displayName" autocomplete="nickname" minlength="2" maxlength="32" value="', esc(initialName), '" placeholder="Your name" required aria-describedby="wf-profile-note wf-auth-error"></label>',
      '<p id="wf-profile-note" class="wf-form-note">Saved in this browser. This does not create an online account.</p>',
      '<p id="wf-auth-error" class="wf-form-error" role="alert"></p>',
      '<button type="submit" class="button primary full">Continue in preview</button></form>',
      '<div class="wf-auth-switch">', signup ? 'Already have a preview profile?' : 'New to Aurum?', ' <button data-wf-action="switch-auth">', signup ? 'Log in' : 'Create a profile', '</button></div>',
      '<div class="wf-auth-guest"><button class="wf-text-link" data-wf-action="home">Continue as guest</button></div>',
      '<div class="wf-form-footnote">', icon('play', 16), '<span>Practice credits have no cash value.</span></div></div></div></section>'
    ].join('');
    const form = container.querySelector('#wf-auth-form');
    form.addEventListener('submit', event => {
      event.preventDefault();
      const error = container.querySelector('#wf-auth-error');
      error.textContent = '';
      try {
        const name = workflowDisplayName(new FormData(form).get('displayName'));
        ctx.signIn(name);
        navigateTo(destination.name, destination.params);
      } catch (failure) {
        error.textContent = failure instanceof Error ? failure.message : 'Your preview profile could not be opened. Please try again.';
        container.querySelector('#wf-display-name').focus();
      }
    });
    bindActions({ 'switch-auth': () => navigateTo(signup ? 'login' : 'signup', { next: destination.name, ...destination.params }) });
  }

  function openRoomForm() {
    if (!requireProfile({ action: 'create' })) return;
    const defaultName = ((getState().profile?.name || 'My') + '’s room').slice(0, 40);
    openModal({
      title: 'Create a practice room',
      html: [
        '<form id="wf-create-room" class="wf-form workflow-dialog">',
        '<label class="field" for="wf-room-name">Room name<input class="input" id="wf-room-name" name="roomName" value="', esc(defaultName), '" minlength="2" maxlength="40" autocomplete="off" required></label>',
        '<fieldset class="wf-game-choices"><legend>Choose a game</legend>',
        gameList.map((game, index) => '<label class="wf-game-choice"><input type="radio" name="gameId" value="' + esc(game.id) + '"' + (index === 0 ? ' checked' : '') + '><span>' + icon(game.id === 'motorace' ? 'trophy' : game.id === 'k3' ? 'grid' : game.id === 'fived' ? 'layers' : 'sparkles', 20) + '<strong>' + esc(game.title) + '</strong></span></label>').join(''),
        '</fieldset><p class="wf-form-note">Room setup is saved on this browser. Other players are not connected in this preview.</p>',
        '<p class="wf-form-error" id="wf-room-error" role="alert"></p>',
        '<div class="wf-form-actions"><button type="button" class="button" id="wf-cancel-room">Cancel</button><button type="submit" class="button primary">Create room</button></div></form>'
      ].join(''),
      onMount(dialog, close) {
        const form = dialog.querySelector('#wf-create-room');
        dialog.querySelector('#wf-cancel-room').addEventListener('click', close);
        form.addEventListener('submit', event => {
          event.preventDefault();
          const error = dialog.querySelector('#wf-room-error');
          error.textContent = '';
          try {
            const values = new FormData(form);
            const room = workflowCreateRoom(roomState(), { name: values.get('roomName'), gameId: values.get('gameId') }, gameIds);
            updateState(old => ({ ...old, rooms: workflowRoomRecords([room, ...(Array.isArray(old.rooms) ? old.rooms : [])], gameIds) }));
            roomSelection = room.id;
            roomTab = 'active';
            close();
            if (!disposed) {
              renderRooms();
              container.querySelector('#wf-room-details')?.focus({ preventScroll: true });
              toast('Practice room created on this browser');
            }
          } catch (failure) {
            error.textContent = failure instanceof Error ? failure.message : 'The room could not be created. Please try again.';
          }
        });
        dialog.querySelector('#wf-room-name').focus();
        dialog.querySelector('#wf-room-name').select();
      }
    });
  }

  async function copyRoom(code) {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(code);
      if (!disposed) toast('Room code copied');
    } catch {
      if (disposed) return;
      openModal({
        title: 'Copy room code',
        html: '<label class="field" for="wf-copy-code">Select and copy<input class="input" id="wf-copy-code" value="' + esc(code) + '" readonly></label><p class="wf-form-note">This code opens a room saved on this browser.</p>',
        onMount(dialog) { const input = dialog.querySelector('#wf-copy-code'); input.focus(); input.select(); },
        actions: [{ label: 'Done', primary: true }]
      });
    }
  }

  function changeRoomStatus(room, status) {
    if (!requireProfile()) return;
    updateState(old => ({ ...old, rooms: workflowRoomRecords(old.rooms, gameIds).map(item => item.id === room.id ? { ...item, status, updatedAt: new Date().toISOString() } : item) }));
    roomSelection = room.id;
    roomTab = status === 'active' ? 'active' : 'history';
    renderRooms();
    container.querySelector('#wf-room-details')?.focus({ preventScroll: true });
    toast(status === 'active' ? 'Practice room reopened' : 'Room moved to history');
  }

  function renderRoomDetails(room) {
    const active = room.status === 'active';
    return [
      '<section class="wf-room-details" id="wf-room-details" tabindex="-1" aria-labelledby="wf-room-detail-title">',
      '<div class="wf-detail-heading"><div><span class="wf-eyebrow">', active ? 'YOUR PRACTICE ROOM' : 'SAVED ROOM', '</span><h2 id="wf-room-detail-title">', esc(room.name), '</h2></div><span class="wf-pill', active ? '' : ' is-muted', '">', active ? 'Open locally' : 'Closed', '</span></div>',
      '<div class="wf-detail-grid"><div class="wf-room-code"><span>Room code</span><div><strong>', esc(room.code), '</strong><button class="icon-button" data-wf-copy="', esc(room.code), '" aria-label="Copy room code">', icon('copy', 22), '</button></div><small>Works on this browser only</small></div>',
      '<div class="wf-room-game"><span class="wf-room-icon">', icon('play', 26), '</span><div><small>Selected game</small><strong>', esc(gameTitle(room.gameId)), '</strong><span>Free practice</span></div></div></div>',
      '<div class="wf-room-person">', icon('account', 24), '<div><strong>', esc(getState().profile?.name || 'Player One'), '</strong><span>You · Preview profile</span></div></div>',
      '<p class="wf-muted">This is a room setup preview. Live multiplayer is not connected.</p>',
      '<div class="wf-room-detail-actions">', active ? '<button class="button primary" data-wf-practice="' + esc(room.gameId) + '">' + icon('play', 18) + 'Practice this game</button><button class="button" data-wf-close="' + esc(room.id) + '">Close room</button>' : '<button class="button primary" data-wf-reopen="' + esc(room.id) + '">Reopen room</button>',
      '</div>', active ? '<p class="wf-form-note">Practice opens a solo round with virtual credits.</p>' : '', '</section>'
    ].join('');
  }

  function renderRooms() {
    const rooms = roomState();
    const activeRooms = rooms.filter(item => item.status === 'active');
    const closedRooms = rooms.filter(item => item.status === 'closed');
    const shown = roomTab === 'active' ? activeRooms : closedRooms;
    const selected = rooms.find(item => item.id === roomSelection);
    container.innerHTML = [
      '<section class="workflow-page wf-friends-page"><div class="wf-room-hero"><div><span class="wf-pill">PRACTICE ROOMS</span><h1>Play with<br>friends.</h1><p class="wf-lead">One room. Your people.</p><div class="wf-hero-actions">',
      button('Create room', 'create-room', true, 'plus'), button('Join with code', 'focus-join', false, 'friends'),
      '</div></div>', art('friends'), '</div>',
      '<div class="wf-preview-note">', icon('shield', 20), '<p><strong>Room setup preview.</strong> Codes work on this browser only. Live multiplayer is not connected.</p></div>',
      '<form class="wf-join-form" id="wf-join-form"><div class="wf-join-input"><label for="wf-join-code">Room code</label><input class="input" id="wf-join-code" name="code" placeholder="Enter 6-character code" maxlength="10" minlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" required value="', esc(params.code || ''), '" aria-describedby="wf-join-error"></div><button class="button primary" type="submit">Join room</button><p id="wf-join-error" class="wf-form-error" role="alert"></p></form>',
      selected ? renderRoomDetails(selected) : '',
      '<section class="wf-room-collection" aria-labelledby="wf-room-collection-title"><div class="wf-section-heading"><h2 id="wf-room-collection-title">My rooms</h2><span>', activeRooms.length, ' active</span></div>',
      '<div class="wf-tabs" role="tablist" aria-label="My rooms"><button id="wf-rooms-active" role="tab" aria-controls="wf-rooms-panel" aria-selected="', roomTab === 'active', '" data-wf-room-tab="active">Active <span>', activeRooms.length, '</span></button><button id="wf-rooms-history" role="tab" aria-controls="wf-rooms-panel" aria-selected="', roomTab === 'history', '" data-wf-room-tab="history">History <span>', closedRooms.length, '</span></button></div>',
      '<div id="wf-rooms-panel" role="tabpanel" aria-labelledby="wf-rooms-', roomTab, '">',
      shown.length ? '<div class="wf-room-list">' + shown.map(room => '<button class="wf-room-card' + (room.id === roomSelection ? ' is-selected' : '') + '" data-wf-open="' + esc(room.id) + '"><span class="wf-room-icon">' + icon('friends', 24) + '</span><span class="wf-room-card-copy"><strong>' + esc(room.name) + '</strong><span>' + esc(gameTitle(room.gameId)) + ' · ' + esc(room.code) + '</span><small>' + (room.status === 'active' ? 'Created ' : 'Closed ') + prettyTime(room.status === 'active' ? room.createdAt : room.updatedAt) + '</small></span><span class="wf-room-open-label">Open</span></button>').join('') + '</div>' : empty('friends', roomTab === 'active' ? 'Your next match starts here.' : 'No saved room history.', roomTab === 'active' ? 'Create a practice room or open a room saved on this browser.' : 'Rooms you close will appear here.', roomTab === 'active' ? button('Create a room', 'create-room', true) : ''),
      '</div></section>',
      '<div class="wf-community-link"><span>', icon('friends', 24), '</span><div><h2>Your community</h2><p>Invitation code, team overview and community activity.</p></div><button class="button" data-wf-action="promotion">Open community</button></div></section>'
    ].join('');
    bindActions({
      'create-room': openRoomForm,
      'focus-join': () => { const input = container.querySelector('#wf-join-code'); input.focus(); input.scrollIntoView({ block: 'center', behavior: getState().preferences.reducedMotion ? 'instant' : 'smooth' }); },
      promotion: () => navigateTo('promotion')
    });
    handleTabs('data-wf-room-tab', roomTab, value => { roomTab = value; roomSelection = null; renderRooms(); focusTab('data-wf-room-tab', value); });
    container.querySelector('#wf-join-form').addEventListener('submit', event => {
      event.preventDefault();
      const error = container.querySelector('#wf-join-error');
      error.textContent = '';
      const code = String(new FormData(event.currentTarget).get('code') || '');
      if (!requireProfile({ action: 'join', code: code.replace(/[\s-]/g, '').toUpperCase() })) return;
      const room = workflowFindRoom(roomState(), code, gameIds);
      if (!room) { error.textContent = 'No open room with that code is saved on this browser.'; container.querySelector('#wf-join-code').focus(); return; }
      roomSelection = room.id;
      roomTab = 'active';
      renderRooms();
      container.querySelector('#wf-room-details')?.focus({ preventScroll: true });
      container.querySelector('#wf-room-details')?.scrollIntoView({ block: 'center', behavior: getState().preferences.reducedMotion ? 'instant' : 'smooth' });
      toast('Saved practice room opened');
    });
    container.querySelectorAll('[data-wf-open]').forEach(element => element.addEventListener('click', () => {
      roomSelection = element.dataset.wfOpen;
      renderRooms();
      container.querySelector('#wf-room-details')?.focus({ preventScroll: true });
    }));
    container.querySelectorAll('[data-wf-copy]').forEach(element => element.addEventListener('click', () => copyRoom(element.dataset.wfCopy)));
    container.querySelectorAll('[data-wf-close]').forEach(element => element.addEventListener('click', () => { const room = roomState().find(item => item.id === element.dataset.wfClose); if (room) changeRoomStatus(room, 'closed'); }));
    container.querySelectorAll('[data-wf-reopen]').forEach(element => element.addEventListener('click', () => { const room = roomState().find(item => item.id === element.dataset.wfReopen); if (room) changeRoomStatus(room, 'active'); }));
    container.querySelectorAll('[data-wf-practice]').forEach(element => element.addEventListener('click', () => { const game = gameList.find(item => item.id === element.dataset.wfPractice); if (game) navigateTo('game', { id: game.id, duration: game.durations[0] }); }));
  }

  function renderTasks() {
    const titles = { today: 'Your tasks will appear here.', completed: 'No completed tasks yet.', history: 'No task activity yet.' };
    const descriptions = { today: 'There are no tasks available right now.', completed: 'Completed tasks will be collected in this view.', history: 'Your task activity will appear here when available.' };
    container.innerHTML = [
      '<section class="workflow-page wf-tasks-page">', crumb('Tasks'), '<div class="wf-page-heading"><span class="wf-eyebrow">A LITTLE FOCUS</span><h1>Your tasks</h1><p class="wf-lead">Everything to do, in one place.</p></div>',
      '<div class="wf-task-summary"><div>', icon('check', 22), '<span>Completed today</span></div><strong>—</strong></div>',
      '<div class="wf-tabs" role="tablist" aria-label="Task views">',
      [['today', 'Today'], ['completed', 'Completed'], ['history', 'History']].map(([value, label]) => '<button role="tab" id="wf-tasks-' + value + '" aria-controls="wf-task-panel" aria-selected="' + (taskTab === value) + '" data-wf-task-tab="' + value + '">' + label + '</button>').join(''),
      '</div><div id="wf-task-panel" role="tabpanel" aria-labelledby="wf-tasks-', taskTab, '">',
      empty(taskTab === 'history' ? 'history' : 'activity', titles[taskTab], descriptions[taskTab], taskTab === 'today' ? button('View history', 'task-history') : ''),
      '</div><button class="wf-link-card" data-wf-action="compound"><span class="wf-link-symbol">', icon('layers', 30), '</span><span><strong>Compound</strong><small>Open your overview</small></span>', icon('chevron', 20), '</button></section>'
    ].join('');
    handleTabs('data-wf-task-tab', taskTab, value => { taskTab = value; renderTasks(); focusTab('data-wf-task-tab', value); });
    bindActions({ 'task-history': () => { taskTab = 'history'; renderTasks(); focusTab('data-wf-task-tab', taskTab); } });
  }

  function renderCompound() {
    let content;
    if (compoundTab === 'overview') {
      content = [
        '<div class="wf-compound-grid"><section class="wf-compound-overview"><div class="wf-status-label"><span>Status</span><strong>Not active</strong></div><h2>Your Compound<br>overview.</h2><p class="wf-muted">Tasks and activity will appear here when available.</p>',
        '<dl class="wf-compound-metrics"><div><dt>Balance</dt><dd>—</dd></div><div><dt>Today’s activity</dt><dd>—</dd></div></dl>',
        '<div class="wf-compound-actions">', button('View tasks', 'tasks', true), button('View history', 'compound-history'), '</div>',
        '<p class="wf-form-note">Compound is not active in this preview.</p></section>',
        '<section class="wf-compound-empty">', empty('history', 'No activity yet.', 'Your completed activity will appear here.'), '</section></div>'
      ].join('');
    } else if (compoundTab === 'tasks') {
      content = empty('activity', 'Your tasks will appear here.', 'There are no Compound tasks available right now.', button('Open task hub', 'tasks', true));
    } else {
      content = empty('history', 'No Compound activity yet.', 'Your activity history will appear here when available.', button('Back to overview', 'compound-overview'));
    }
    container.innerHTML = [
      '<section class="workflow-page wf-compound-page">', crumb('Compound'),
      '<div class="wf-compound-heading"><div><span class="wf-eyebrow">YOUR PERSONAL SPACE</span><h1>Compound</h1><p class="wf-lead">Your tasks. Your activity.</p></div>', art('compound'), '</div>',
      '<div class="wf-tabs" role="tablist" aria-label="Compound views">',
      [['overview', 'Overview'], ['tasks', 'Tasks'], ['history', 'History']].map(([value, label]) => '<button role="tab" id="wf-compound-' + value + '" aria-controls="wf-compound-panel" aria-selected="' + (compoundTab === value) + '" data-wf-compound-tab="' + value + '">' + label + '</button>').join(''),
      '</div><div id="wf-compound-panel" role="tabpanel" aria-labelledby="wf-compound-', compoundTab, '">', content, '</div>',
      '<div class="wf-back-row"><button class="wf-text-link" data-wf-action="account">Back to account</button></div></section>'
    ].join('');
    handleTabs('data-wf-compound-tab', compoundTab, value => { compoundTab = value; renderCompound(); focusTab('data-wf-compound-tab', value); });
    bindActions({
      'compound-history': () => { compoundTab = 'history'; renderCompound(); focusTab('data-wf-compound-tab', compoundTab); },
      'compound-overview': () => { compoundTab = 'overview'; renderCompound(); focusTab('data-wf-compound-tab', compoundTab); }
    });
  }

  if (route.name === 'login' || route.name === 'signup') renderAuth();
  else if (route.name === 'match-rooms') {
    renderRooms();
    if (params.action === 'create' || params.action === 'join') queueMicrotask(() => {
      if (disposed) return;
      if (params.action === 'create') openRoomForm();
      else container.querySelector('#wf-join-code')?.focus({ preventScroll: true });
    });
  } else if (route.name === 'tasks') renderTasks();
  else if (route.name === 'compound') renderCompound();
  else {
    container.innerHTML = '<section class="workflow-page">' + empty('help', 'This page is not available.', 'Return to the game collection.', button('Back to Home', 'home', true)) + '</section>';
    bindActions();
  }
  return () => { disposed = true; };
}
