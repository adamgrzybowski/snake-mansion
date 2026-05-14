export type Direction = 'up' | 'down' | 'left' | 'right';

export type Coord = { x: number; y: number };

export type Snake = {
  /** Server-generated stable slot id, stable across respawn. */
  id: string;
  /** Hex color from SNAKE_COLORS. */
  color: string;
  name: string;
  /** [head, ..., tail] */
  body: Coord[];
  pendingDirection: Direction;
  currentDirection: Direction;
  sprinting: boolean;
  alive: boolean;
  /** Step index of the last step on which this snake moved. */
  lastMoveStep: number;
  sprintCellsSinceShrink: number;
};

export type Food = { pos: Coord; dropped: boolean };

export type GameState = {
  /** Monotonic step counter. */
  step: number;
  snakes: Snake[];
  food: Food[];
  board: { width: number; height: number };
  timeLeftMs?: number | null;
  phase?: 'lobby' | 'playing';
  adminId?: string;
};
