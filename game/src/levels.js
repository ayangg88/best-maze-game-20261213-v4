// ROTATE THE WORLD — six hand-built paper mazes.
// Legend: # wall   . floor   S start   E EXIT   K gold key   G locked gate
//         I ice (you keep sliding)   P/Q linked portals   ^ spikes   * star
// Every maze is solvable by nudging, but the fast line is to rotate the
// world and let gravity roll you down a corridor in one move. The EXIT
// always sits behind its gate, so the key is never optional.

export const LEVELS = [
  {
    name: 'First Tilt',
    hint: 'Press E: the world turns, gravity does the walking.',
    par: 6,
    map: [
      '###############',
      '#S....#...*##E#',
      '#.##..#..####G#',
      '#.....#.......#',
      '#.#####.#####.#',
      '#.....#.....#.#',
      '#####.#.###.#.#',
      '#...#...#...#.#',
      '#.#.#####.#.#.#',
      '#.#.....#.#...#',
      '#.#####.#.#####',
      '#K....#.......#',
      '###############',
    ],
  },
  {
    name: 'Key and Gate',
    hint: 'The gold key opens the barred gate. Spikes send you home.',
    par: 10,
    map: [
      '###############',
      '#S..#.....*##E#',
      '#.#.#.####.##G#',
      '#.#...#....#..#',
      '#.#####.####..#',
      '#.....#.....#.#',
      '#.###.#.####..#',
      '#...#...#..##.#',
      '###.#.###..#..#',
      '#K..#.....##..#',
      '#.#######.....#',
      '#.....*..^^...#',
      '###############',
    ],
  },
  {
    name: 'Ice Corridors',
    hint: 'Ice keeps you sliding — rotate to choose where you stop.',
    par: 9,
    map: [
      '###############',
      '#S..IIII..*##E#',
      '#.#######.#.#G#',
      '#.#.....#.#.#.#',
      '#.#.###.#.#.#.#',
      '#...#K#...#.#.#',
      '####..#.###.#.#',
      '#IIIII#.....#.#',
      '#.#########.#.#',
      '#.#...........#',
      '#.#.#####.#####',
      '#...IIIII.....#',
      '###############',
    ],
  },
  {
    name: 'Portal Paper',
    hint: 'Violet rings are twins: roll into one, pop out of the other.',
    par: 11,
    map: [
      '###############',
      '#S....#..P*##E#',
      '#.##..#....##G#',
      '#..#..#####...#',
      '#..#.......#..#',
      '#..######..#..#',
      '#K.....#...#..#',
      '#.####.#.###..#',
      '#....#.#...#..#',
      '####.#.###.#..#',
      '#Q...#...#....#',
      '#.######.^^####',
      '###############',
    ],
  },
  {
    name: 'Spike Garden',
    hint: 'Every spike costs five seconds. Gravity is brave; be braver.',
    par: 13,
    map: [
      '###############',
      '#S..#....#..#E#',
      '#.#.#.##.#.##G#',
      '#.#...#....#..#',
      '#.#####.####..#',
      '#.....#....#^##',
      '#.###.#.##.#..#',
      '#...#...#..##.#',
      '#.#.#####.....#',
      '#.#.....#^#####',
      '#.#####.#.....#',
      '#K..^^..#.*.P.#',
      '###############',
    ],
  },
  {
    name: 'The Whole World',
    hint: 'Key, ice, portals, spikes — everything, one last tilt.',
    par: 16,
    map: [
      '#################',
      '#S...#.....#.*#E#',
      '#.##.#.###.#.##G#',
      '#....#...#.#....#',
      '#.########.#.##.#',
      '#.#......#.#....#',
      '#.#.####.#.####.#',
      '#...#..#...#..#.#',
      '#####.K#.###.#..#',
      '#IIIII#...#.#.#.#',
      '#.#######.#.#...#',
      '#P......#...^^#.#',
      '#.#####.#######.#',
      '#Q....*.........#',
      '#################',
    ],
  },
];

export function parseLevel(index) {
  const def = LEVELS[index % LEVELS.length];
  const rows = def.map.length;
  const cols = def.map[0].length;
  const cells = [];
  let start = { x: 1, y: 1 };
  let exit = { x: cols - 2, y: 1 };
  const portals = {};
  for (let y = 0; y < rows; y++) {
    const row = [];
    for (let x = 0; x < cols; x++) {
      const ch = def.map[y][x] || '#';
      row.push(ch);
      if (ch === 'S') start = { x, y };
      if (ch === 'E') exit = { x, y };
      if (ch === 'P' || ch === 'Q') portals[ch] = { x, y };
    }
    cells.push(row);
  }
  return { def, rows, cols, cells, start, exit, portals };
}
