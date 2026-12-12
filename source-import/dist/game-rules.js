// Independent, local practice rules. These are not the reference site's server rules.
export const GAME_CONFIG = Object.freeze({
  wingo: { title: 'Win Go', subtitle: 'Color & number studio', durations: [30, 60, 180, 300], accent: '#e6bd68' },
  k3: { title: 'K3', subtitle: 'Three dice. One result.', durations: [60, 180, 300, 600], accent: '#81d7b5' },
  fived: { title: '5D', subtitle: 'Five positions to explore', durations: [60, 180, 300, 600], accent: '#c0a7f4' },
  trx: { title: 'Trx Win Go', subtitle: 'Local number simulation', durations: [60, 180, 300, 600], accent: '#85c9ef' },
  motorace: { title: 'MotoRace', subtitle: 'Five riders. One finish line.', durations: [60], accent: '#ef9b72' },
});

const round2 = value => Math.round((value + Number.EPSILON) * 100) / 100;
const integer = (rng, max) => Math.min(max - 1, Math.max(0, Math.floor(rng() * max)));

export function secureRandom() {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    return crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
  }
  return Math.random();
}

export function digitColors(number) {
  return [number % 2 ? 'green' : 'red', ...([0, 5].includes(number) ? ['violet'] : [])];
}

export function createOutcome(game, rng = secureRandom) {
  if (!GAME_CONFIG[game]) throw new Error('Unknown game');
  if (game === 'k3') {
    const dice = Array.from({ length: 3 }, () => integer(rng, 6) + 1);
    const sum = dice.reduce((total, face) => total + face, 0);
    return { dice, sum, display: dice.join(' + ') + ' = ' + sum, number: sum };
  }
  if (game === 'fived') {
    const digits = Array.from({ length: 5 }, () => integer(rng, 10));
    return { digits, sum: digits.reduce((sum, n) => sum + n, 0), display: digits.join(' · '), number: digits[0] };
  }
  if (game === 'motorace') {
    const ranking = [1, 2, 3, 4, 5];
    for (let i = ranking.length - 1; i > 0; i--) {
      const swap = integer(rng, i + 1);
      [ranking[i], ranking[swap]] = [ranking[swap], ranking[i]];
    }
    return { ranking, winner: ranking[0], number: ranking[0], display: `Rider ${ranking[0]} wins` };
  }
  const number = integer(rng, 10);
  const outcome = { number, colors: digitColors(number), size: number >= 5 ? 'big' : 'small', display: String(number) };
  if (game === 'trx') outcome.hash = 'local:' + Array.from({ length: 31 }, () => integer(rng, 16).toString(16)).join('') + number;
  return outcome;
}

export function validateStake(raw, balance) {
  if ((typeof raw !== 'string' && typeof raw !== 'number') || String(raw).trim() === '') return { ok: false, message: 'Enter a practice amount.' };
  const stake = Number(raw);
  if (!Number.isFinite(stake) || stake <= 0) return { ok: false, message: 'Enter an amount greater than zero.' };
  if (stake < 1) return { ok: false, message: 'The minimum is 1 practice credit.' };
  if (Math.abs(stake * 100 - Math.round(stake * 100)) > 0.000001) return { ok: false, message: 'Use no more than two decimal places.' };
  if (stake > 10000) return { ok: false, message: 'The practice limit is 10,000 credits per round.' };
  if (!Number.isFinite(balance) || balance < stake) return { ok: false, message: 'Your practice balance is too low.' };
  return { ok: true, stake: round2(stake) };
}

export function evaluateSelection(game, selection, outcome) {
  if (!selection || !outcome) return { won: false, multiplier: 0 };
  let won = false;
  let multiplier = 0;
  const kind = selection.kind;
  const value = selection.value;
  if (game === 'motorace') {
    if (kind !== 'rider' || ![1, 2, 3, 4, 5].includes(Number(value))) return { won: false, multiplier: 0 };
    won = outcome.winner === Number(value); multiplier = 4;
  } else if (game === 'k3') {
    if (kind === 'sum' && Number.isInteger(Number(value)) && Number(value) >= 3 && Number(value) <= 18) { won = outcome.sum === Number(value); multiplier = 6; }
    else if (kind === 'size' && ['big', 'small'].includes(value)) { won = (outcome.sum >= 11 ? 'big' : 'small') === value; multiplier = 1.8; }
    else if (kind === 'parity' && ['odd', 'even'].includes(value)) { won = (outcome.sum % 2 ? 'odd' : 'even') === value; multiplier = 1.8; }
  } else if (game === 'fived') {
    const position = selection.position;
    if (![0, 1, 2, 3, 4, 'sum'].includes(position)) return { won: false, multiplier: 0 };
    const target = position === 'sum' ? outcome.sum : outcome.digits[position];
    if (kind === 'number' && position !== 'sum' && Number.isInteger(Number(value)) && Number(value) >= 0 && Number(value) <= 9) { won = target === Number(value); multiplier = 9; }
    else if (kind === 'size' && ['big', 'small'].includes(value)) { won = (target >= (position === 'sum' ? 23 : 5) ? 'big' : 'small') === value; multiplier = 1.8; }
    else if (kind === 'parity' && ['odd', 'even'].includes(value)) { won = (target % 2 ? 'odd' : 'even') === value; multiplier = 1.8; }
  } else if (['wingo', 'trx'].includes(game)) {
    if (kind === 'number' && Number.isInteger(Number(value)) && Number(value) >= 0 && Number(value) <= 9) { won = outcome.number === Number(value); multiplier = 9; }
    else if (kind === 'color' && ['red', 'green', 'violet'].includes(value)) { won = outcome.colors.includes(value); multiplier = value === 'violet' ? 4 : 1.8; }
    else if (kind === 'size' && ['big', 'small'].includes(value)) { won = outcome.size === value; multiplier = 1.8; }
  }
  return { won, multiplier };
}

export function reserveRound(state, round) {
  if ((state.history || []).some(entry => entry.id === round.id)) return state;
  const valid = validateStake(round.stake, state.balance);
  if (!valid.ok) throw new Error(valid.message);
  const entry = { id: round.id, game: round.game, title: round.title, at: round.at || new Date().toISOString(), stake: valid.stake, reward: 0, result: 'Round in progress', selection: round.selection, status: 'pending' };
  if (Number.isFinite(round.start) && Number.isFinite(round.seconds) && round.seconds > 0) {
    entry.recoveryAfter = round.start + round.seconds * 1000 + 15000;
  }
  return { ...state, balance: round2(state.balance - valid.stake), history: [entry, ...(state.history || [])].slice(0, 250) };
}

export function settleRound(state, id, outcome) {
  const entry = (state.history || []).find(item => item.id === id);
  if (!entry || entry.status !== 'pending') return state;
  const evaluation = evaluateSelection(entry.game, entry.selection, outcome);
  const reward = evaluation.won ? round2(entry.stake * evaluation.multiplier) : 0;
  return {
    ...state,
    balance: round2(state.balance + reward),
    history: state.history.map(item => item.id !== id ? item : { ...item, result: outcome.display, outcome, reward, status: evaluation.won ? 'won' : 'lost' }),
  };
}

export function cancelRound(state, id) {
  const entry = (state.history || []).find(item => item.id === id);
  if (!entry || entry.status !== 'pending') return state;
  return { ...state, balance: round2(state.balance + entry.stake), history: state.history.map(item => item.id !== id ? item : { ...item, status: 'cancelled', result: 'Practice round cancelled; credits returned', reward: entry.stake }) };
}

// Safe at startup and during a periodic check: a live round in another tab retains
// its reservation until the advertised end time plus a 15-second grace period.
// Normal navigation cancels in mountGame.cleanup; browser crashes can skip it.
export function recoverInterruptedRounds(state, now = Date.now()) {
  const canRecover = entry => entry.status === 'pending' && (entry.recoveryAfter == null || (Number.isFinite(entry.recoveryAfter) && entry.recoveryAfter <= now));
  const pending = (state.history || []).filter(canRecover);
  if (!pending.length) return state;
  const refundedIds = new Set();
  let refund = 0;
  const history = state.history.map(entry => {
    if (!canRecover(entry)) return entry;
    const refundable = !refundedIds.has(entry.id) && typeof entry.stake === 'number' && Number.isFinite(entry.stake) && entry.stake >= 1 && entry.stake <= 10000;
    const reward = refundable ? round2(entry.stake) : 0;
    refundedIds.add(entry.id);
    refund += reward;
    return { ...entry, status: 'cancelled', reward, result: refundable ? 'Interrupted practice round; credits returned' : 'Interrupted practice round cleared' };
  });
  return { ...state, balance: round2(state.balance + refund), history };
}

export function selectionLabel(selection) {
  if (!selection) return 'Choose a result';
  const prefix = selection.position === 'sum' ? 'Sum · ' : Number.isInteger(selection.position) ? `${'ABCDE'[selection.position]} · ` : '';
  if (selection.kind === 'rider') return `Rider ${selection.value}`;
  if (selection.kind === 'sum') return `Sum ${selection.value}`;
  return prefix + String(selection.value).replace(/^./, c => c.toUpperCase());
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;
}
