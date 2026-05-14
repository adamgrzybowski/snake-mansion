import {
  FOOD_COUNT,
  MIN_SPRINT_LENGTH,
  MOVE_INTERVAL_NORMAL_STEPS,
  MOVE_INTERVAL_SPRINT_STEPS,
  SPRINT_SHRINK_PER_FIELDS,
  type Coord,
  type Direction,
  type Food,
  type GameState,
  type Snake,
} from '@snake/shared';
import { resolveCollisions } from './collisions.js';
import { liveFood, placeFood } from './food.js';

export type StepInput = {
  pendingDirection?: Direction;
  sprinting?: boolean;
};

export type StepInputs = Record<string, StepInput>;

export type StepContext = {
  random: () => number;
  constants?: Partial<{
    FOOD_COUNT: number;
    BOARD_WIDTH: number;
    BOARD_HEIGHT: number;
  }>;
};

type Plan = {
  snake: Snake;
  isMover: boolean;
  effectiveSprint: boolean;
  willEat: boolean;
  willShrink: boolean;
  willRetract: number;
};

const isReverse = (a: Direction, b: Direction): boolean =>
  (a === 'up' && b === 'down') ||
  (a === 'down' && b === 'up') ||
  (a === 'left' && b === 'right') ||
  (a === 'right' && b === 'left');

const moveHead = (head: Coord, dir: Direction): Coord => {
  switch (dir) {
    case 'up':
      return { x: head.x, y: head.y - 1 };
    case 'down':
      return { x: head.x, y: head.y + 1 };
    case 'left':
      return { x: head.x - 1, y: head.y };
    case 'right':
      return { x: head.x + 1, y: head.y };
  }
};

/**
 * Resolve what direction this snake will actually move this step,
 * applying the reverse-onto-self guard. Used by both phase 1 (peek for willEat)
 * and phase 2 (apply direction).
 */
const resolveMoveDirection = (snake: Snake): Direction => {
  let dir = snake.pendingDirection;
  if (snake.body.length >= 2 && isReverse(snake.currentDirection, dir)) {
    dir = snake.currentDirection;
  }
  return dir;
};

/**
 * Pure step function. Advances the game by exactly one step (`STEP_MS`).
 *
 * Phase order is the contract referenced by all later checkpoints:
 *   1. Resolve movers and length changes (willEat / willShrink / willRetract).
 *   2. Apply pending directions for movers (drop reverse-onto-self).
 *   3. Move heads — extend body by new head; tail retraction deferred.
 *   4. Resolve collisions (CP4).
 *   5. Apply eats and retract tails.
 *   6. Drop dead bodies (CP4).
 *   7. Replenish food (CP3).
 *   8. Update bookkeeping (lastMoveStep, sprintCellsSinceShrink).
 */
export function step(
  state: GameState,
  inputs: StepInputs,
  ctx: StepContext,
): GameState {
  // Apply incoming inputs to a working copy of each snake.
  const working: Snake[] = state.snakes.map((s) => {
    const input = inputs[s.id];
    if (!input) return { ...s };
    return {
      ...s,
      pendingDirection: input.pendingDirection ?? s.pendingDirection,
      sprinting: input.sprinting ?? s.sprinting,
    };
  });

  // Working food list — will be mutated through phases.
  let workingFood: Food[] = state.food.map((f) => ({ ...f }));

  // ---- Phase 1: resolve movers and length changes.
  const plans: Plan[] = working.map((snake) => {
    if (!snake.alive) {
      return {
        snake,
        isMover: false,
        effectiveSprint: false,
        willEat: false,
        willShrink: false,
        willRetract: 0,
      };
    }
    // Sprint is suppressed below MIN_SPRINT_LENGTH. The flag stays as the
    // user requested; effectiveSprint reflects what actually applies this step.
    const effectiveSprint =
      snake.sprinting && snake.body.length >= MIN_SPRINT_LENGTH;
    const interval = effectiveSprint
      ? MOVE_INTERVAL_SPRINT_STEPS
      : MOVE_INTERVAL_NORMAL_STEPS;
    const isMover = state.step - snake.lastMoveStep >= interval;

    let willEat = false;
    if (isMover) {
      // Peek at what direction will be resolved in phase 2 (same guard).
      const resolvedDir = resolveMoveDirection(snake);
      const head = snake.body[0];
      if (head) {
        const dest = moveHead(head, resolvedDir);
        // willEat if destination matches any food cell (live or dropped).
        // Both kinds are edible: dropped food just doesn't count toward the
        // FOOD_COUNT replenishment threshold (phase 7).
        willEat = workingFood.some(
          (f) => f.pos.x === dest.x && f.pos.y === dest.y,
        );
      }
    }

    // willShrink fires only on a sprint-move that hits the threshold. The +1
    // accounts for the increment that will happen in phase 8 for this move.
    const willShrink =
      isMover &&
      effectiveSprint &&
      snake.sprintCellsSinceShrink + 1 >= SPRINT_SHRINK_PER_FIELDS;
    // willRetract = 0 if eating (tail stays), 1 if not eating, +1 if shrinking.
    const willRetract = isMover ? (willEat ? 0 : 1) + (willShrink ? 1 : 0) : 0;

    return {
      snake,
      isMover,
      effectiveSprint,
      willEat,
      willShrink,
      willRetract,
    };
  });

  // ---- Phase 2: apply pending directions for movers.
  for (const plan of plans) {
    if (!plan.isMover) continue;
    const s = plan.snake;
    const dir = resolveMoveDirection(s);
    plan.snake = { ...s, currentDirection: dir, pendingDirection: dir };
  }

  // ---- Phase 3: move heads. Tail retraction deferred to phase 5.
  for (const plan of plans) {
    if (!plan.isMover) continue;
    const s = plan.snake;
    const head = s.body[0];
    if (!head) continue;
    const newHead = moveHead(head, s.currentDirection);
    plan.snake = { ...s, body: [newHead, ...s.body] };
  }

  // ---- Phase 4: collisions.
  const deadIds = resolveCollisions(
    plans.map((p) => ({
      snake: p.snake,
      isMover: p.isMover,
      willRetract: p.willRetract,
    })),
    { board: state.board },
  );
  if (deadIds.size > 0) {
    for (const plan of plans) {
      if (deadIds.has(plan.snake.id)) {
        plan.snake = { ...plan.snake, alive: false };
      }
    }
  }

  // ---- Phase 5: apply eats and retract tails.
  for (const plan of plans) {
    if (!plan.isMover) continue;

    // Retract tails even for snakes that just died — the tail would have left
    // this step regardless of the collision outcome, so skipping it inflates
    // body.length by 1 (the new head with no matching retraction).
    if (!plan.snake.alive) {
      if (plan.willRetract > 0) {
        const body = plan.snake.body;
        plan.snake = {
          ...plan.snake,
          body: body.slice(0, body.length - plan.willRetract),
        };
      }
      continue;
    }

    // Remove eaten food.
    if (plan.willEat) {
      const head = plan.snake.body[0];
      if (head) {
        workingFood = workingFood.filter(
          (f) => !(f.pos.x === head.x && f.pos.y === head.y),
        );
      }
    }

    // Retract tail.
    if (plan.willRetract > 0) {
      const body = plan.snake.body;
      const newBody = body.slice(0, body.length - plan.willRetract);
      plan.snake = { ...plan.snake, body: newBody };
    }
  }

  // ---- Phase 6: drop dead bodies.
  // For each snake newly killed this step, every in-bounds cell of its body
  // (post-phase-5: head moved, tail already retracted) becomes dropped food.
  //
  // Dedupe: skip cells already occupied by existing food or a living snake.
  // Also skip out-of-bounds cells — the new head of a wall-hitting snake is
  // outside the board and must not become a food entry.
  const boardWidth = ctx.constants?.BOARD_WIDTH ?? state.board.width;
  const boardHeight = ctx.constants?.BOARD_HEIGHT ?? state.board.height;
  if (deadIds.size > 0) {
    const blocked = new Set<string>(
      workingFood.map((f) => `${f.pos.x},${f.pos.y}`),
    );
    for (const plan of plans) {
      if (!plan.snake.alive) continue;
      for (const cell of plan.snake.body) {
        blocked.add(`${cell.x},${cell.y}`);
      }
    }
    const drops: Food[] = [];
    for (const plan of plans) {
      if (!deadIds.has(plan.snake.id)) continue;
      for (const cell of plan.snake.body) {
        if (cell.x < 0 || cell.x >= boardWidth || cell.y < 0 || cell.y >= boardHeight) continue;
        const key = `${cell.x},${cell.y}`;
        if (blocked.has(key)) continue;
        blocked.add(key);
        drops.push({ pos: { x: cell.x, y: cell.y }, dropped: true });
      }
    }
    if (drops.length > 0) {
      workingFood = [...workingFood, ...drops];
    }
  }

  // ---- Phase 7: replenish food — spawn until live food count >= FOOD_COUNT.
  // Build a transient state snapshot for placeFood to enumerate occupied cells.
  const targetFood = ctx.constants?.FOOD_COUNT ?? FOOD_COUNT;
  while (liveFood(workingFood) < targetFood) {
    const snapState: GameState = {
      ...state,
      snakes: plans.map((p) => p.snake),
      food: workingFood,
    };
    const pos = placeFood(snapState, ctx.random);
    if (pos === null) break; // Board full — stop.
    workingFood = [...workingFood, { pos, dropped: false }];
  }

  // ---- Phase 8: bookkeeping.
  // Update lastMoveStep for every mover. For sprint-movers, advance the
  // sprintCellsSinceShrink counter — or reset it if this step shrank.
  for (const plan of plans) {
    if (!plan.isMover) continue;
    let next: Snake = { ...plan.snake, lastMoveStep: state.step };
    if (plan.effectiveSprint) {
      next = {
        ...next,
        sprintCellsSinceShrink: plan.willShrink
          ? 0
          : plan.snake.sprintCellsSinceShrink + 1,
      };
    }
    plan.snake = next;
  }

  return {
    ...state,
    step: state.step + 1,
    snakes: plans.map((p) => p.snake),
    food: workingFood,
  };
}
