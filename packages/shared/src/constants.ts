export const BOARD_WIDTH = 24;
export const BOARD_HEIGHT = 24;
export const STARTING_LENGTH = 3;
export const FOOD_COUNT = 5;

/** Wall-clock time per cell at normal pace (the user-facing knob). */
export const TICK_MS = 300;

/**
 * Scheduler granularity and sprint-cell duration.
 * Derived from TICK_MS — not independently tunable.
 * The scheduler runs at STEP_MS, not TICK_MS.
 */
export const STEP_MS = TICK_MS / 2; // = 150

/** Non-sprinting snakes move every 2 steps. */
export const MOVE_INTERVAL_NORMAL_STEPS = 2;

/** Sprinting snakes move every step. */
export const MOVE_INTERVAL_SPRINT_STEPS = 1;

export const MAX_PLAYERS_PER_ROOM = 16;

/** −1 length per 2 sprint-cells traveled. */
export const SPRINT_SHRINK_PER_FIELDS = 2;

/** Sprint refuses to fire if it would shrink the snake below starting size. */
export const MIN_SPRINT_LENGTH = STARTING_LENGTH + 1;

export const PULSE_PERIOD_MS = 1000;

export const SNAKE_COLORS = [
  '#FF2222', // red        (  0°)
  '#FF7700', // orange     ( 23°)
  '#FFD700', // gold       ( 45°)
  '#AADD00', // chartreuse ( 68°)
  '#22CC22', // green      ( 90°)
  '#00BB77', // spring     (113°)
  '#00CCCC', // teal       (135°)
  '#00AAFF', // sky        (158°)
  '#0044FF', // blue       (180°)
  '#5500FF', // indigo     (203°)
  '#9900EE', // violet     (225°)
  '#CC00BB', // purple     (248°)
  '#FF0088', // magenta    (270°)
  '#FF3366', // rose       (293°)
  '#FF6633', // vermilion  (315°)
  '#FFAA22', // amber      (338°)
] as const;
