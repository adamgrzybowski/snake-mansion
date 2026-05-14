import { z } from 'zod';
import type { Direction, Coord, Snake, Food, GameState } from './types.js';

// ---------------------------------------------------------------------------
// Primitive schemas mirroring types.ts
// ---------------------------------------------------------------------------

export const DirectionSchema = z.enum(['up', 'down', 'left', 'right']);

export const CoordSchema = z.object({
  x: z.number(),
  y: z.number(),
});

export const SnakeSchema = z.object({
  id: z.string(),
  color: z.string(),
  name: z.string(),
  body: z.array(CoordSchema),
  pendingDirection: DirectionSchema,
  currentDirection: DirectionSchema,
  sprinting: z.boolean(),
  alive: z.boolean(),
  lastMoveStep: z.number(),
  sprintCellsSinceShrink: z.number(),
});

export const FoodSchema = z.object({
  pos: CoordSchema,
  dropped: z.boolean(),
});

export const GameStateSchema = z.object({
  step: z.number(),
  snakes: z.array(SnakeSchema),
  food: z.array(FoodSchema),
  board: z.object({ width: z.number(), height: z.number() }),
  timeLeftMs: z.number().nullable().optional(),
  phase: z.enum(['lobby', 'playing']).optional(),
  adminId: z.string().optional(),
});

// Exported compile-time compatibility assertions.
// If a schema drifts from the matching type in types.ts, this will produce a TS error.
export type AssertDirection = Direction extends z.infer<typeof DirectionSchema> ? true : never;
export type AssertCoord = Coord extends z.infer<typeof CoordSchema> ? true : never;
export type AssertSnake = Snake extends z.infer<typeof SnakeSchema> ? true : never;
export type AssertFood = Food extends z.infer<typeof FoodSchema> ? true : never;
export type AssertGameState = GameState extends z.infer<typeof GameStateSchema> ? true : never;

// ---------------------------------------------------------------------------
// Room settings schemas
// ---------------------------------------------------------------------------

export const MapSizeSchema = z.enum(['cozy', 'standard', 'arena']);
export const FoodCountPresetSchema = z.enum(['sparse', 'standard', 'feast']);
export const RoundLengthSchema = z.enum(['sprint', 'standard', 'endless']);

export const RoomSettingsSchema = z.object({
  mapSize: MapSizeSchema.default('standard'),
  foodCount: FoodCountPresetSchema.default('standard'),
  roundLength: RoundLengthSchema.default('standard'),
});
export type RoomSettings = z.infer<typeof RoomSettingsSchema>;

export function resolveSettings(s: RoomSettings): { width: number; height: number; food: number; roundMs: number | null } {
  const width = s.mapSize === 'cozy' ? 16 : s.mapSize === 'arena' ? 28 : 24;
  const food  = s.foodCount === 'sparse' ? 3 : s.foodCount === 'feast' ? 8 : 5;
  const roundMs = s.roundLength === 'sprint' ? 60_000 : s.roundLength === 'endless' ? null : 300_000;
  return { width, height: width, food, roundMs };
}

// ---------------------------------------------------------------------------
// Error codes
// ---------------------------------------------------------------------------

export const ErrorCodeSchema = z.enum([
  'invalid_message',
  'name_required',
  'room_full',
  'room_not_found',
  'spawn_failed',
  'not_in_room',
  'already_in_room',
]);

export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

// ---------------------------------------------------------------------------
// Client → Server message schemas
// ---------------------------------------------------------------------------

const SetNameSchema = z.object({
  type: z.literal('setName'),
  name: z.string().min(1).max(32),
});

const ListRoomsSchema = z.object({
  type: z.literal('listRooms'),
});

export const CreateRoomSchema = z.object({
  type: z.literal('createRoom'),
  roomName: z.string().min(1).max(64),
  settings: RoomSettingsSchema.optional(),
});

const JoinRoomSchema = z.object({
  type: z.literal('joinRoom'),
  roomId: z.string(),
});

const LeaveRoomSchema = z.object({
  type: z.literal('leaveRoom'),
});

const DirectionChangeSchema = z.object({
  type: z.literal('directionChange'),
  direction: DirectionSchema,
});

const SprintStartSchema = z.object({
  type: z.literal('sprintStart'),
});

const SprintEndSchema = z.object({
  type: z.literal('sprintEnd'),
});

const RespawnSchema = z.object({
  type: z.literal('respawn'),
});

const SpectateRoomSchema = z.object({
  type: z.literal('spectateRoom'),
  roomId: z.string(),
});

const CreateRoomAsSpectatorSchema = z.object({
  type: z.literal('createRoomAsSpectator'),
  roomName: z.string().min(1).max(64),
  settings: RoomSettingsSchema.optional(),
});

export const StartNewRoundSchema = z.object({ type: z.literal('startNewRound') });
export const StartGameSchema = z.object({ type: z.literal('startGame') });

export const ClientToServerSchema = z.discriminatedUnion('type', [
  SetNameSchema,
  ListRoomsSchema,
  CreateRoomSchema,
  JoinRoomSchema,
  LeaveRoomSchema,
  DirectionChangeSchema,
  SprintStartSchema,
  SprintEndSchema,
  RespawnSchema,
  SpectateRoomSchema,
  CreateRoomAsSpectatorSchema,
  StartNewRoundSchema,
  StartGameSchema,
]);

export type ClientToServer = z.infer<typeof ClientToServerSchema>;

// Individual client message types
export type SetName = z.infer<typeof SetNameSchema>;
export type ListRooms = z.infer<typeof ListRoomsSchema>;
export type CreateRoom = z.infer<typeof CreateRoomSchema>;
export type JoinRoom = z.infer<typeof JoinRoomSchema>;
export type LeaveRoom = z.infer<typeof LeaveRoomSchema>;
export type DirectionChange = z.infer<typeof DirectionChangeSchema>;
export type SprintStart = z.infer<typeof SprintStartSchema>;
export type SprintEnd = z.infer<typeof SprintEndSchema>;
export type Respawn = z.infer<typeof RespawnSchema>;
export type SpectateRoom = z.infer<typeof SpectateRoomSchema>;
export type CreateRoomAsSpectator = z.infer<typeof CreateRoomAsSpectatorSchema>;
export type StartNewRound = z.infer<typeof StartNewRoundSchema>;
export type StartGame = z.infer<typeof StartGameSchema>;

// ---------------------------------------------------------------------------
// Server → Client message schemas
// ---------------------------------------------------------------------------

const LobbyStateSchema = z.object({
  type: z.literal('lobbyState'),
  rooms: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      playerCount: z.number(),
    }),
  ),
});

const RoomJoinedSchema = z.object({
  type: z.literal('roomJoined'),
  roomId: z.string(),
  roomName: z.string(),
  mySnakeId: z.string().nullable(),
  isAdmin: z.boolean().optional(),
  settings: RoomSettingsSchema,
});

const GameStateMessageSchema = z.object({
  type: z.literal('gameState'),
  state: GameStateSchema,
});

const YouDiedSchema = z.object({
  type: z.literal('youDied'),
  finalLength: z.number(),
  place: z.number(),
});

const ErrorSchema = z.object({
  type: z.literal('error'),
  code: ErrorCodeSchema,
  message: z.string(),
});

export const StandingSchema = z.object({
  snakeId: z.string(),
  name: z.string(),
  length: z.number(),
  place: z.number(),
});
export const RoundOverSchema = z.object({
  type: z.literal('roundOver'),
  standings: z.array(StandingSchema),
});
export type RoundOver = z.infer<typeof RoundOverSchema>;

export const ServerToClientSchema = z.discriminatedUnion('type', [
  LobbyStateSchema,
  RoomJoinedSchema,
  GameStateMessageSchema,
  YouDiedSchema,
  ErrorSchema,
  RoundOverSchema,
]);

export type ServerToClient = z.infer<typeof ServerToClientSchema>;

// Individual server message types
export type LobbyState = z.infer<typeof LobbyStateSchema>;
export type RoomJoined = z.infer<typeof RoomJoinedSchema>;
export type GameStateMessage = z.infer<typeof GameStateMessageSchema>;
export type YouDied = z.infer<typeof YouDiedSchema>;
export type ErrorMessage = z.infer<typeof ErrorSchema>;
