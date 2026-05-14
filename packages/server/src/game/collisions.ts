import { type Snake } from '@snake/shared';

export type CollisionContext = {
  board: { width: number; height: number };
};

export type CollisionPlan = {
  snake: Snake;
  /** True if this snake moved this step (head was extended in phase 3). */
  isMover: boolean;
  /** Per-snake retract count from phase 1. Used to exclude trailing cells from
   * self-body collision (those cells leave the body in phase 5). */
  willRetract: number;
};

const cellKey = (x: number, y: number): string => `${x},${y}`;

/**
 * Pure collision resolution. Inspects the post-phase-3 plans (heads moved,
 * tails not yet retracted) and returns the set of snake ids that die this step.
 *
 * Rules:
 *  - Wall: head outside [0, width) x [0, height) → dies.
 *  - Self-body: head equals any cell of own body[1..length-1-willRetract] → dies.
 *    (willRetract trailing cells leave this step, so they don't count.)
 *  - Other-snake body: head equals any cell of any *other* live snake's body
 *    (post-phase-3 body, including their new head cell) → dies. EXCEPT when
 *    that "collision" is in fact a head-on (both snakes' new heads share that
 *    cell) — head-on is handled separately and supersedes this check.
 *  - Head-on: any two (or more) movers with the same new head position → all
 *    such snakes die.
 *
 * Deaths are computed atomically: each snake's `dies` is decided against the
 * pre-collision configuration, then all deaths are returned together. No
 * order-dependence.
 */
export function resolveCollisions(
  plans: CollisionPlan[],
  ctx: CollisionContext,
): Set<string> {
  const dead = new Set<string>();

  // ---- Head-on detection: group movers by new head position.
  const headGroups = new Map<string, string[]>();
  for (const plan of plans) {
    if (!plan.isMover) continue;
    if (!plan.snake.alive) continue;
    const head = plan.snake.body[0];
    if (!head) continue;
    const key = cellKey(head.x, head.y);
    const list = headGroups.get(key) ?? [];
    list.push(plan.snake.id);
    headGroups.set(key, list);
  }

  // Cells where a head-on occurred (≥ 2 mover heads on the same cell).
  const headOnCells = new Set<string>();
  for (const [key, ids] of headGroups) {
    if (ids.length >= 2) {
      headOnCells.add(key);
      for (const id of ids) dead.add(id);
    }
  }

  // ---- For each mover snake, evaluate wall / self / other-body checks.
  // Use the pre-collision (post-phase-3) snake list as the obstacle source.
  for (const plan of plans) {
    if (!plan.isMover) continue;
    if (!plan.snake.alive) continue;
    const head = plan.snake.body[0];
    if (!head) continue;

    // Wall.
    if (
      head.x < 0 ||
      head.x >= ctx.board.width ||
      head.y < 0 ||
      head.y >= ctx.board.height
    ) {
      dead.add(plan.snake.id);
      continue;
    }

    // If a head-on already killed this snake, skip the body checks
    // (they would double-count; head-on rule supersedes).
    if (headOnCells.has(cellKey(head.x, head.y))) {
      continue;
    }

    // Self-body: skip head (index 0) and the trailing willRetract cells.
    const body = plan.snake.body;
    const selfEnd = body.length - plan.willRetract; // exclusive
    let selfHit = false;
    for (let i = 1; i < selfEnd; i++) {
      const cell = body[i]!;
      if (cell.x === head.x && cell.y === head.y) {
        selfHit = true;
        break;
      }
    }
    if (selfHit) {
      dead.add(plan.snake.id);
      continue;
    }

    // Other-snake body: any cell of any *other* live snake's post-phase-3 body.
    let otherHit = false;
    for (const other of plans) {
      if (other.snake.id === plan.snake.id) continue;
      if (!other.snake.alive) continue;
      for (const cell of other.snake.body) {
        if (cell.x === head.x && cell.y === head.y) {
          otherHit = true;
          break;
        }
      }
      if (otherHit) break;
    }
    if (otherHit) {
      dead.add(plan.snake.id);
    }
  }

  return dead;
}
