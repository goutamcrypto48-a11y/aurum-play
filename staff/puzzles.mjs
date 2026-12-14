import { card, esc, when, list } from './shared.mjs';
const names = {
  jigsaw:'Jigsaw Puzzle', sudoku:'Sudoku', 'word-search':'Word Search', crossword:'Crossword',
  slide: 'Tile Shift',
  sokoban: 'Sokoban',
  nonogram: 'Nonogram',
  'maze-escape': 'Maze Escape',
};
export function openClub(root, state) {
  root.innerHTML =
    card(
      'Reports for review',
      '<p>Two or more distinct reporters in seven days, open reports only. Review the original tickets in Support before taking any action.</p>' +
        list(
          state.flags,
          (r) =>
            '<b>Player ' +
            esc(r.code) +
            '</b><p>' +
            Number(r.reports) +
            ' open reports from ' +
            Number(r.reporters) +
            ' accounts</p><small>Last reported ' +
            when(r.last_at) +
            '</small>',
          'No repeated open reports.',
        ),
    ) +
    card(
      'Puzzle progress',
      '<p>Unique players with saves and solved levels across all time. Recent counts cover levels updated in seven days.</p>' +
        list(
          state.summary,
          (r) =>
            '<b>' +
            esc(names[r.game]) +
            '</b><p>' +
            Number(r.players) +
            ' players · ' +
            Number(r.solved) +
            ' solved · ' +
            Number(r.recent) +
            ' recent</p>',
        ) +
        '<button id="puzzle-export">Export puzzle report</button>',
    );
  root.querySelector('#puzzle-export').onclick = () => {
    const lines = [
      'game,players,solved_levels,recent_levels',
      ...state.summary
        .filter((r) => Object.hasOwn(names, r.game))
        .map((r) => [r.game, +r.players, +r.solved, +r.recent].join(',')),
    ];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob([lines.join('\n')], { type: 'text/csv' }),
    );
    a.download = 'puzzle-progress.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
}
