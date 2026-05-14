import { randomUUID } from 'crypto';
import type WebSocket from 'ws';
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  FOOD_COUNT,
  MAX_PLAYERS_PER_ROOM,
  SNAKE_COLORS,
  STEP_MS,
  type Direction,
  type GameState,
  type RoomSettings,
  resolveSettings,
} from '@snake/shared';
import { step } from './game/step.js';
import { spawn } from './game/spawn.js';
import type { StepInputs } from './game/step.js';
import { broadcastToRoom } from './net/broadcast.js';

export type Player = {
  id: string;
  name: string;
  socket: WebSocket;
  joinedAt: number;
};

export type Spectator = {
  id: string;
  socket: WebSocket;
  joinedAt: number;
};

export type RoomConstants = Partial<{
  BOARD_WIDTH: number;
  BOARD_HEIGHT: number;
  STARTING_LENGTH: number;
  FOOD_COUNT: number;
  MAX_PLAYERS_PER_ROOM: number;
  STEP_MS: number;
  TICK_MS: number;
  SPRINT_SHRINK_PER_FIELDS: number;
  MIN_SPRINT_LENGTH: number;
  MOVE_INTERVAL_NORMAL_STEPS: number;
  MOVE_INTERVAL_SPRINT_STEPS: number;
}>;

export type RoomOptions = {
  id: string;
  name: string;
  settings?: RoomSettings;
  constants?: RoomConstants;
  random?: () => number;
  /** Called when the room is empty and should be destroyed. */
  onEmpty?: () => void;
};

export class Room {
  readonly id: string;
  name: string;
  readonly settings: RoomSettings;
  players: Map<string, Player>;
  spectators: Map<string, Spectator>;
  state: GameState;
  pendingInputs: StepInputs;
  intervalHandle: ReturnType<typeof setInterval> | null;

  private constants: RoomConstants;
  private random: () => number;
  private onEmpty: (() => void) | undefined;
  private directionQueues: Map<string, Direction[]>;
  private roundMs: number | null;
  private roundStartAt: number = Date.now();
  private roundOver: boolean = false;
  private adminPlayerId: string | null = null;
  private spectatorAdminId: string | null = null;

  private static isOpposite(a: Direction, b: Direction): boolean {
    return (
      (a === 'up' && b === 'down') || (a === 'down' && b === 'up') ||
      (a === 'left' && b === 'right') || (a === 'right' && b === 'left')
    );
  }

  constructor(opts: RoomOptions) {
    this.id = opts.id;
    this.name = opts.name;
    this.constants = opts.constants ?? {};
    this.random = opts.random ?? Math.random;
    this.onEmpty = opts.onEmpty;
    this.players = new Map();
    this.spectators = new Map();
    this.pendingInputs = {};
    this.directionQueues = new Map();
    this.intervalHandle = null;

    // Resolve settings to derive board dimensions, food count, and round timer.
    const defaultSettings: RoomSettings = { mapSize: 'standard', foodCount: 'standard', roundLength: 'endless' };
    this.settings = opts.settings ?? defaultSettings;
    const resolved = opts.settings
      ? resolveSettings(opts.settings)
      : { width: BOARD_WIDTH, height: BOARD_HEIGHT, food: FOOD_COUNT, roundMs: null };

    const width = this.constants.BOARD_WIDTH ?? resolved.width;
    const height = this.constants.BOARD_HEIGHT ?? resolved.height;

    // Allow constants to override resolved food count; also allow ROUND_MS override.
    if (this.constants.FOOD_COUNT === undefined && opts.settings) {
      this.constants = { ...this.constants, FOOD_COUNT: resolved.food };
    }
    this.roundMs = (this.constants as { ROUND_MS?: number }).ROUND_MS !== undefined
      ? (this.constants as { ROUND_MS?: number }).ROUND_MS!
      : resolved.roundMs;

    this.state = {
      step: 0,
      snakes: [],
      food: [],
      board: { width, height },
      phase: 'lobby',
    };
  }

  /**
   * Advance the game by one step and broadcast to all players.
   */
  step(): void {
    const inputs: StepInputs = { ...this.pendingInputs };
    this.pendingInputs = {};

    for (const [playerId, queue] of this.directionQueues) {
      if (queue.length === 0) { this.directionQueues.delete(playerId); continue; }
      const snake = this.state.snakes.find((s) => s.id === playerId && s.alive);
      if (!snake) { this.directionQueues.delete(playerId); continue; }
      // Only feed next direction once the snake has consumed its pending turn.
      if (snake.pendingDirection === snake.currentDirection) {
        const dir = queue.shift()!;
        if (queue.length === 0) this.directionQueues.delete(playerId);
        inputs[playerId] = { ...(inputs[playerId] ?? {}), pendingDirection: dir };
      }
    }

    this.state = step(this.state, inputs, {
      random: this.random,
      constants: {
        FOOD_COUNT: this.constants.FOOD_COUNT ?? FOOD_COUNT,
      },
    });

    // Detect deaths this step and notify affected players.
    for (const player of this.players.values()) {
      const snake = this.state.snakes.find((s) => s.id === player.id);
      if (snake && !snake.alive) {
        // Check if snake was alive before (we just transitioned to dead).
        // Since step() is called synchronously and we checked after, we
        // send youDied when the snake appears dead in the new state.
        // To avoid re-notifying on subsequent steps, track alive state.
        const prevAlive = (player as Player & { _wasAlive?: boolean })._wasAlive;
        if (prevAlive !== false) {
          (player as Player & { _wasAlive?: boolean })._wasAlive = false;
          if (player.socket.readyState === player.socket.OPEN) {
            const aliveCount = this.state.snakes.filter((s) => s.alive).length;
            player.socket.send(
              JSON.stringify({
                type: 'youDied',
                finalLength: snake.body.length,
                place: aliveCount + 1,
              }),
            );
          }
        }
      } else if (snake && snake.alive) {
        (player as Player & { _wasAlive?: boolean })._wasAlive = true;
      }
    }

    // Timer logic.
    if (this.roundMs !== null) {
      const elapsed = Date.now() - this.roundStartAt;
      const timeLeftMs = Math.max(0, this.roundMs - elapsed);
      this.state = { ...this.state, timeLeftMs };
      if (timeLeftMs === 0 && !this.roundOver) {
        this.roundOver = true;
        this.endRound();
        return;
      }
    }

    broadcastToRoom(this, { type: 'gameState', state: this.state });
  }

  private endRound(): void {
    this.stopInterval();
    const standings = [...this.state.snakes]
      .sort((a, b) => b.body.length - a.body.length)
      .map((s, i) => ({ snakeId: s.id, name: s.name, length: s.body.length, place: i + 1 }));
    broadcastToRoom(this, { type: 'roundOver', standings });
  }

  startGame(): void {
    if (this.intervalHandle !== null) return;
    this.state = { ...this.state, phase: 'playing' };
    this.startInterval();
    broadcastToRoom(this, { type: 'gameState', state: this.state });
  }

  restartRound(): void {
    this.stopInterval();
    const colorMap = new Map(this.state.snakes.map((s) => [s.id, s.color]));
    this.state = { ...this.state, snakes: [], food: [], step: 0, timeLeftMs: this.roundMs, phase: 'playing' };
    this.roundOver = false;
    for (const player of this.players.values()) {
      (player as Player & { _wasAlive?: boolean })._wasAlive = true;
      const result = spawn(this.state, player.id, { random: this.random });
      if (result.ok) {
        const color = colorMap.get(player.id) ?? SNAKE_COLORS[0]!;
        const snake = { ...result.snake, color, name: player.name };
        this.state = { ...this.state, snakes: [...this.state.snakes, snake] };
      }
    }
    this.startInterval();
  }

  startInterval(): void {
    if (this.intervalHandle !== null) return;
    this.roundStartAt = Date.now();
    const ms = this.constants.STEP_MS ?? STEP_MS;
    this.intervalHandle = setInterval(() => this.step(), ms);
  }

  stopInterval(): void {
    if (this.intervalHandle !== null) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = null;
    }
  }

  destroy(): void {
    this.stopInterval();
  }

  /**
   * Add a player to the room. Returns ok=false with code if the room is full
   * or the spawn fails.
   */
  addPlayer(
    socket: WebSocket,
    name: string,
  ): { ok: true; playerId: string; snakeId: string } | { ok: false; code: string } {
    const maxPlayers = this.constants.MAX_PLAYERS_PER_ROOM ?? MAX_PLAYERS_PER_ROOM;
    if (this.players.size >= maxPlayers) {
      return { ok: false, code: 'room_full' };
    }

    const playerId = randomUUID();
    // snakeId equals playerId — stable across respawn per spec.
    const snakeId = playerId;

    const usedColors = new Set(this.state.snakes.map((s) => s.color));
    const available = SNAKE_COLORS.filter((c) => !usedColors.has(c));
    const pool = available.length > 0 ? available : [...SNAKE_COLORS];
    const color = pool[Math.floor(this.random() * pool.length)]!;

    const spawnResult = spawn(this.state, snakeId, { random: this.random });
    if (!spawnResult.ok) {
      return { ok: false, code: 'spawn_failed' };
    }

    const snake = { ...spawnResult.snake, color, name };

    this.state = {
      ...this.state,
      snakes: [...this.state.snakes, snake],
    };

    const player: Player & { _wasAlive?: boolean } = {
      id: playerId,
      name,
      socket,
      joinedAt: Date.now(),
      _wasAlive: true,
    };
    this.players.set(playerId, player);

    if (this.adminPlayerId === null && this.spectatorAdminId === null) {
      this.adminPlayerId = snakeId;
      this.state = { ...this.state, adminId: snakeId };
    }

    return { ok: true, playerId, snakeId };
  }

  /**
   * Remove a player (leave or disconnect). Drops their snake body as food.
   */
  removePlayer(playerId: string): void {
    this.directionQueues.delete(playerId);
    const player = this.players.get(playerId);
    if (!player) return;

    const snake = this.state.snakes.find((s) => s.id === playerId);
    if (snake) {
      // Drop body cells as food (dropped: true).
      const existingPositions = new Set(
        this.state.food.map((f) => `${f.pos.x},${f.pos.y}`),
      );
      // Also avoid positions occupied by other living snakes.
      for (const s of this.state.snakes) {
        if (s.id === playerId) continue;
        for (const cell of s.body) {
          existingPositions.add(`${cell.x},${cell.y}`);
        }
      }

      const droppedFood = snake.body
        .filter((cell) => !existingPositions.has(`${cell.x},${cell.y}`))
        .map((cell) => ({ pos: { x: cell.x, y: cell.y }, dropped: true as const }));

      this.state = {
        ...this.state,
        snakes: this.state.snakes.filter((s) => s.id !== playerId),
        food: [...this.state.food, ...droppedFood],
      };
    } else {
      this.state = {
        ...this.state,
        snakes: this.state.snakes.filter((s) => s.id !== playerId),
      };
    }

    this.players.delete(playerId);

    if (this.players.size === 0) {
      this.stopInterval();
      if (this.spectators.size === 0) {
        this.onEmpty?.();
      }
    }
  }

  addSpectator(socket: WebSocket): { spectatorId: string } {
    const spectatorId = randomUUID();
    this.spectators.set(spectatorId, { id: spectatorId, socket, joinedAt: Date.now() });
    if (this.spectatorAdminId === null && this.adminPlayerId === null) {
      this.spectatorAdminId = spectatorId;
    }
    return { spectatorId };
  }

  isAdmin(id: string): boolean {
    return id === this.adminPlayerId || id === this.spectatorAdminId;
  }

  removeSpectator(spectatorId: string): void {
    this.spectators.delete(spectatorId);
    if (this.players.size === 0 && this.spectators.size === 0) {
      this.onEmpty?.();
    }
  }

  setDirection(playerId: string, direction: Direction): void {
    const snake = this.state.snakes.find((s) => s.id === playerId);
    const queue = this.directionQueues.get(playerId) ?? [];
    const refDir = queue.length > 0 ? queue[queue.length - 1]! : snake?.pendingDirection;
    if (refDir && (Room.isOpposite(refDir, direction) || refDir === direction)) return;
    if (queue.length < 2) {
      queue.push(direction);
    } else {
      // Queue full: most recent intent wins for the second slot.
      queue[1] = direction;
    }
    this.directionQueues.set(playerId, queue);
  }

  setSprinting(playerId: string, sprinting: boolean): void {
    const existing = this.pendingInputs[playerId] ?? {};
    this.pendingInputs[playerId] = { ...existing, sprinting };
  }

  respawn(playerId: string): { ok: true } | { ok: false; code: string } {
    this.directionQueues.delete(playerId);
    const player = this.players.get(playerId);
    if (!player) return { ok: false, code: 'not_in_room' };

    // Remove dead snake if exists.
    this.state = {
      ...this.state,
      snakes: this.state.snakes.filter((s) => s.id !== playerId),
    };

    const spawnResult = spawn(this.state, playerId, { random: this.random });
    if (!spawnResult.ok) {
      return { ok: false, code: 'spawn_failed' };
    }

    // Reset alive tracking.
    (player as Player & { _wasAlive?: boolean })._wasAlive = true;

    const snake = { ...spawnResult.snake, name: player.name };
    this.state = {
      ...this.state,
      snakes: [...this.state.snakes, snake],
    };

    return { ok: true };
  }
}
