import { randomUUID } from 'crypto';
import type WebSocket from 'ws';
import { ClientToServerSchema, RoomSettingsSchema } from '@snake/shared';
import type { ServerToClient } from '@snake/shared';
import { Room, type RoomConstants } from '../room.js';
import { broadcastLobby, broadcastToRoom, sendMsg } from './broadcast.js';

export type ClientState = {
  socket: WebSocket;
  /** Undefined until setName has been called. */
  name?: string;
  /** Undefined while in lobby. */
  roomId?: string;
  /** Player's id within the room (= snakeId). Undefined for spectators. */
  playerId?: string;
  /** True when the client joined as spectator. */
  isSpectator?: boolean;
};

export type ServerContext = {
  rooms: Map<string, Room>;
  clients: Set<ClientState>;
  constants?: RoomConstants;
  random?: () => number;
};

function sendError(
  socket: WebSocket,
  code: import('@snake/shared').ErrorCode,
  message: string,
): void {
  const msg: ServerToClient = { type: 'error', code, message };
  sendMsg(socket, msg);
}

function getLobbyState(ctx: ServerContext): ServerToClient {
  return {
    type: 'lobbyState',
    rooms: [...ctx.rooms.values()].map((r) => ({
      id: r.id,
      name: r.name,
      playerCount: r.players.size,
    })),
  };
}

export function sendLobbyState(ctx: ServerContext, socket: WebSocket): void {
  sendMsg(socket, getLobbyState(ctx));
}

function broadcastLobbyUpdate(ctx: ServerContext): void {
  const lobbyClients = new Set(
    [...ctx.clients]
      .filter((c) => c.roomId === undefined)
      .map((c) => ({ socket: c.socket })),
  );
  broadcastLobby(ctx.rooms, lobbyClients);
}

export function createHandler(ctx: ServerContext) {
  return (client: ClientState, raw: string) => {
    let parsed: ReturnType<typeof ClientToServerSchema.safeParse>;
    try {
      parsed = ClientToServerSchema.safeParse(JSON.parse(raw));
    } catch {
      sendError(client.socket, 'invalid_message', 'failed to parse JSON');
      return;
    }
    if (!parsed.success) {
      sendError(client.socket, 'invalid_message', parsed.error.message);
      return;
    }
    const msg = parsed.data;

    // Most messages require a name; spectator actions do not.
    const spectatorMessages = new Set(['spectateRoom', 'createRoomAsSpectator']);
    if (
      msg.type !== 'setName' &&
      msg.type !== 'listRooms' &&
      !spectatorMessages.has(msg.type) &&
      client.name === undefined
    ) {
      sendError(client.socket, 'name_required', 'please set a name first');
      return;
    }

    switch (msg.type) {
      case 'setName': {
        client.name = msg.name;
        // Send current lobby state.
        sendMsg(client.socket, getLobbyState(ctx));
        break;
      }

      case 'listRooms': {
        sendMsg(client.socket, getLobbyState(ctx));
        break;
      }

      case 'createRoom': {
        if (client.roomId !== undefined) {
          sendError(client.socket, 'already_in_room', 'already in a room');
          return;
        }
        const roomId = randomUUID();
        const settings = RoomSettingsSchema.parse(msg.settings ?? {});
        const room = new Room({
          id: roomId,
          name: msg.roomName,
          settings,
          constants: ctx.constants,
          random: ctx.random,
          onEmpty: () => {
            ctx.rooms.delete(roomId);
            broadcastLobbyUpdate(ctx);
          },
        });
        ctx.rooms.set(roomId, room);

        const result = room.addPlayer(client.socket, client.name!);
        if (!result.ok) {
          ctx.rooms.delete(roomId);
          sendError(client.socket, result.code as import('@snake/shared').ErrorCode, result.code);
          return;
        }

        client.roomId = roomId;
        client.playerId = result.playerId;

        const joined: ServerToClient = {
          type: 'roomJoined',
          roomId,
          roomName: msg.roomName,
          mySnakeId: result.snakeId,
          settings: room.settings,
        };
        sendMsg(client.socket, joined);
        sendMsg(client.socket, { type: 'gameState', state: room.state });

        // Broadcast updated lobby.
        broadcastLobbyUpdate(ctx);
        break;
      }

      case 'joinRoom': {
        if (client.roomId !== undefined) {
          sendError(client.socket, 'already_in_room', 'already in a room');
          return;
        }
        const room = ctx.rooms.get(msg.roomId);
        if (!room) {
          sendError(client.socket, 'room_not_found', 'room not found');
          return;
        }
        const result = room.addPlayer(client.socket, client.name!);
        if (!result.ok) {
          sendError(client.socket, result.code as import('@snake/shared').ErrorCode, result.code);
          return;
        }

        client.roomId = msg.roomId;
        client.playerId = result.playerId;

        const joined: ServerToClient = {
          type: 'roomJoined',
          roomId: msg.roomId,
          roomName: room.name,
          mySnakeId: result.snakeId,
          settings: room.settings,
        };
        sendMsg(client.socket, joined);

        // Broadcast updated lobby.
        broadcastLobbyUpdate(ctx);

        // Send initial gameState to all in the room.
        broadcastToRoom(room, { type: 'gameState', state: room.state });
        break;
      }

      case 'spectateRoom': {
        if (client.roomId !== undefined) {
          sendError(client.socket, 'already_in_room', 'already in a room');
          return;
        }
        const room = ctx.rooms.get(msg.roomId);
        if (!room) {
          sendError(client.socket, 'room_not_found', 'room not found');
          return;
        }
        const { spectatorId } = room.addSpectator(client.socket);
        client.roomId = msg.roomId;
        client.playerId = spectatorId;
        client.isSpectator = true;

        const joined: ServerToClient = {
          type: 'roomJoined',
          roomId: msg.roomId,
          roomName: room.name,
          mySnakeId: null,
          settings: room.settings,
        };
        sendMsg(client.socket, joined);
        sendMsg(client.socket, { type: 'gameState', state: room.state });
        break;
      }

      case 'createRoomAsSpectator': {
        if (client.roomId !== undefined) {
          sendError(client.socket, 'already_in_room', 'already in a room');
          return;
        }
        const roomId = randomUUID();
        const settings = RoomSettingsSchema.parse(msg.settings ?? {});
        const room = new Room({
          id: roomId,
          name: msg.roomName,
          settings,
          constants: ctx.constants,
          random: ctx.random,
          onEmpty: () => {
            ctx.rooms.delete(roomId);
            broadcastLobbyUpdate(ctx);
          },
        });
        ctx.rooms.set(roomId, room);

        const { spectatorId } = room.addSpectator(client.socket);
        client.roomId = roomId;
        client.playerId = spectatorId;
        client.isSpectator = true;

        sendMsg(client.socket, {
          type: 'roomJoined',
          roomId,
          roomName: msg.roomName,
          mySnakeId: null,
          isAdmin: true,
          settings: room.settings,
        });
        sendMsg(client.socket, { type: 'gameState', state: room.state });
        broadcastLobbyUpdate(ctx);
        break;
      }

      case 'leaveRoom': {
        if (client.roomId === undefined || client.playerId === undefined) {
          sendError(client.socket, 'not_in_room', 'not in a room');
          return;
        }
        const room = ctx.rooms.get(client.roomId);
        if (room) {
          if (client.isSpectator) {
            room.removeSpectator(client.playerId);
          } else {
            room.removePlayer(client.playerId);
          }
        }
        client.roomId = undefined;
        client.playerId = undefined;
        client.isSpectator = undefined;

        // Send lobby state back to the now-lobby client.
        sendMsg(client.socket, getLobbyState(ctx));
        broadcastLobbyUpdate(ctx);
        break;
      }

      case 'directionChange': {
        if (client.roomId === undefined || client.playerId === undefined) {
          sendError(client.socket, 'not_in_room', 'not in a room');
          return;
        }
        const room = ctx.rooms.get(client.roomId);
        if (room) {
          room.setDirection(client.playerId, msg.direction);
        }
        break;
      }

      case 'sprintStart': {
        if (client.roomId === undefined || client.playerId === undefined) {
          sendError(client.socket, 'not_in_room', 'not in a room');
          return;
        }
        const room = ctx.rooms.get(client.roomId);
        if (room) {
          room.setSprinting(client.playerId, true);
        }
        break;
      }

      case 'sprintEnd': {
        if (client.roomId === undefined || client.playerId === undefined) {
          sendError(client.socket, 'not_in_room', 'not in a room');
          return;
        }
        const room = ctx.rooms.get(client.roomId);
        if (room) {
          room.setSprinting(client.playerId, false);
        }
        break;
      }

      case 'respawn': {
        if (client.roomId === undefined || client.playerId === undefined) {
          sendError(client.socket, 'not_in_room', 'not in a room');
          return;
        }
        const room = ctx.rooms.get(client.roomId);
        if (room) {
          const result = room.respawn(client.playerId);
          if (!result.ok) {
            sendError(client.socket, result.code as import('@snake/shared').ErrorCode, result.code);
            return;
          }
          // Broadcast updated state.
          for (const player of room.players.values()) {
            sendMsg(player.socket, { type: 'gameState', state: room.state });
          }
        }
        break;
      }

      case 'startGame': {
        if (client.roomId === undefined || client.playerId === undefined) {
          sendError(client.socket, 'not_in_room', 'not in a room');
          return;
        }
        const room = ctx.rooms.get(client.roomId);
        if (room) {
          if (!room.isAdmin(client.playerId)) {
            sendError(client.socket, 'not_in_room', 'only the room admin can start the game');
            return;
          }
          room.startGame();
        }
        break;
      }

      case 'startNewRound': {
        if (client.roomId === undefined || client.playerId === undefined) {
          sendError(client.socket, 'not_in_room', 'not in a room');
          return;
        }
        const room = ctx.rooms.get(client.roomId);
        if (room) {
          room.restartRound();
        }
        break;
      }
    }
  };
}

/**
 * Handle client disconnection — remove from room if applicable.
 */
export function handleDisconnect(ctx: ServerContext, client: ClientState): void {
  if (client.roomId !== undefined && client.playerId !== undefined) {
    const room = ctx.rooms.get(client.roomId);
    if (room) {
      if (client.isSpectator) {
        room.removeSpectator(client.playerId);
      } else {
        room.removePlayer(client.playerId);
        // Broadcast updated gameState to remaining players.
        if (room.players.size > 0) {
          for (const player of room.players.values()) {
            sendMsg(player.socket, { type: 'gameState', state: room.state });
          }
        }
        // Broadcast lobby update (room may have disappeared or playerCount changed).
        broadcastLobbyUpdate(ctx);
      }
    }
  }
  ctx.clients.delete(client);
}
