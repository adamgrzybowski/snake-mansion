import { type Coord, type Food, type GameState } from '@snake/shared';

/**
 * Enumerate all unoccupied cells (not occupied by any snake body or any food —
 * live or dropped), then pick one uniformly at random.
 *
 * Returns null if no unoccupied cell exists (board is full).
 */
export function placeFood(state: GameState, random: () => number): Coord | null {
  const occupied = new Set<string>();

  for (const snake of state.snakes) {
    for (const cell of snake.body) {
      occupied.add(`${cell.x},${cell.y}`);
    }
  }

  for (const food of state.food) {
    occupied.add(`${food.pos.x},${food.pos.y}`);
  }

  const unoccupied: Coord[] = [];
  for (let y = 0; y < state.board.height; y++) {
    for (let x = 0; x < state.board.width; x++) {
      if (!occupied.has(`${x},${y}`)) {
        unoccupied.push({ x, y });
      }
    }
  }

  if (unoccupied.length === 0) return null;

  const idx = Math.floor(random() * unoccupied.length);
  return unoccupied[idx]!;
}

/**
 * Count live (non-dropped) food items.
 */
export function liveFood(food: Food[]): number {
  return food.filter((f) => !f.dropped).length;
}
