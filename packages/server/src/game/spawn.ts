import {
  MIN_SPRINT_LENGTH,
  MOVE_INTERVAL_NORMAL_STEPS,
  SNAKE_COLORS,
  STARTING_LENGTH,
  type Coord,
  type Direction,
  type GameState,
  type Snake,
} from '@snake/shared';

export type SpawnResult = { ok: true; snake: Snake } | { ok: false; error: 'spawn_failed' };

export type SpawnContext = {
  random: () => number;
};

const DIRECTIONS: Direction[] = ['up', 'down', 'left', 'right'];

const dirDelta: Record<Direction, Coord> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

function inBounds(c: Coord, width: number, height: number): boolean {
  return c.x >= 0 && c.x < width && c.y >= 0 && c.y < height;
}

function addCoord(a: Coord, b: Coord): Coord {
  return { x: a.x + b.x, y: a.y + b.y };
}

function subCoord(a: Coord, b: Coord): Coord {
  return { x: a.x - b.x, y: a.y - b.y };
}

/** Fisher-Yates shuffle using the provided random source. */
function shuffle<T>(arr: T[], random: () => number): T[] {
  const result = [...arr];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const tmp = result[i]!;
    result[i] = result[j]!;
    result[j] = tmp;
  }
  return result;
}

/**
 * Build the set of occupied cell keys from snakes and food.
 */
function buildOccupied(state: GameState): Set<string> {
  const occupied = new Set<string>();
  for (const snake of state.snakes) {
    for (const cell of snake.body) {
      occupied.add(`${cell.x},${cell.y}`);
    }
  }
  for (const food of state.food) {
    occupied.add(`${food.pos.x},${food.pos.y}`);
  }
  return occupied;
}

/**
 * Collect all snake body cells (threat sources for distance scoring).
 */
function snakeCells(state: GameState): Coord[] {
  const cells: Coord[] = [];
  for (const snake of state.snakes) {
    for (const cell of snake.body) {
      cells.push(cell);
    }
  }
  return cells;
}

/**
 * Manhattan distance from c to the nearest cell in threats.
 * Returns Infinity when threats is empty.
 */
function minManhattanDistance(c: Coord, threats: Coord[]): number {
  let min = Infinity;
  for (const t of threats) {
    const d = Math.abs(c.x - t.x) + Math.abs(c.y - t.y);
    if (d < min) min = d;
  }
  return min;
}

/**
 * Try to find a valid direction and body for the given head cell.
 *
 * Returns { dir, body } where body is STARTING_LENGTH cells (head first),
 * or null if no direction works at all.
 *
 * Prefers directions where STARTING_LENGTH cells ahead (forward) are also clear.
 * Falls back to any direction where only the body fits.
 */
function tryFitDirection(
  head: Coord,
  occupied: Set<string>,
  width: number,
  height: number,
  random: () => number,
): { dir: Direction; body: Coord[] } | null {
  const orderedDirs = shuffle(DIRECTIONS, random);

  let fallback: { dir: Direction; body: Coord[] } | null = null;

  for (const dir of orderedDirs) {
    const delta = dirDelta[dir];

    // Build body: head, head - delta, head - 2*delta, ...
    const body: Coord[] = [];
    let valid = true;
    for (let i = 0; i < STARTING_LENGTH; i++) {
      const cell = subCoord(head, { x: delta.x * i, y: delta.y * i });
      if (!inBounds(cell, width, height) || occupied.has(`${cell.x},${cell.y}`)) {
        valid = false;
        break;
      }
      body.push(cell);
    }

    if (!valid) continue;

    // Check STARTING_LENGTH cells ahead (in the direction of travel).
    let aheadClear = true;
    for (let i = 1; i <= STARTING_LENGTH; i++) {
      const cell = addCoord(head, { x: delta.x * i, y: delta.y * i });
      if (!inBounds(cell, width, height) || occupied.has(`${cell.x},${cell.y}`)) {
        aheadClear = false;
        break;
      }
    }

    if (aheadClear) {
      // Ideal — body fits and ahead is clear.
      return { dir, body };
    }

    // Body fits but ahead is not clear — store as fallback.
    if (fallback === null) {
      fallback = { dir, body };
    }
  }

  return fallback;
}

/**
 * Spawn a new snake into the game state.
 *
 * Pure function — does not mutate state.
 */
export function spawn(state: GameState, snakeId: string, ctx: SpawnContext): SpawnResult {
  const { random } = ctx;
  const { width, height } = state.board;

  const occupied = buildOccupied(state);

  // Enumerate all unoccupied cells.
  const unoccupied: Coord[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!occupied.has(`${x},${y}`)) {
        unoccupied.push({ x, y });
      }
    }
  }

  if (unoccupied.length === 0) {
    return { ok: false, error: 'spawn_failed' };
  }

  // Sort unoccupied cells by distance to the nearest threat, descending.
  // Threats = all snake body cells + the 4 board corners (dead-end danger).
  // Shuffle ties so the same spot isn't always preferred.
  const threats = [
    ...snakeCells(state),
    { x: 0, y: 0 },
    { x: width - 1, y: 0 },
    { x: 0, y: height - 1 },
    { x: width - 1, y: height - 1 },
  ];
  const candidates = unoccupied
    .map((c) => ({ c, d: minManhattanDistance(c, threats) }))
    .sort((a, b) => b.d - a.d || random() - 0.5);

  const maxAttempts = Math.min(50, candidates.length);

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const head = candidates[attempt]!.c;

    const fit = tryFitDirection(head, occupied, width, height, random);
    if (fit !== null) {
      // Pick color.
      const colorIdx = Math.floor(random() * SNAKE_COLORS.length);
      const color = SNAKE_COLORS[colorIdx]!;

      const snake: Snake = {
        id: snakeId,
        color,
        name: '',
        body: fit.body,
        currentDirection: fit.dir,
        pendingDirection: fit.dir,
        sprinting: false,
        alive: true,
        lastMoveStep: state.snakes
          .filter((s) => s.alive && !(s.sprinting && s.body.length >= MIN_SPRINT_LENGTH))
          .reduce((max, s) => Math.max(max, s.lastMoveStep), state.step - MOVE_INTERVAL_NORMAL_STEPS),
        sprintCellsSinceShrink: 0,
      };

      return { ok: true, snake };
    }
  }

  return { ok: false, error: 'spawn_failed' };
}
