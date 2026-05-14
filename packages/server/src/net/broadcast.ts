import type WebSocket from 'ws';
import type { ServerToClient } from '@snake/shared';
import type { Room } from '../room.js';

/**
 * Send a ServerToClient message to a single socket.
 */
export function sendMsg(socket: WebSocket, msg: ServerToClient): void {
  if (socket.readyState === socket.OPEN) {
    socket.send(JSON.stringify(msg));
  }
}

/**
 * Broadcast a message to all connected players and spectators in a room.
 * Serializes once, then distributes the same string to all.
 */
export function broadcastToRoom(room: Room, msg: ServerToClient): void {
  const raw = JSON.stringify(msg);
  for (const player of room.players.values()) {
    if (player.socket.readyState === player.socket.OPEN) {
      player.socket.send(raw);
    }
  }
  for (const spectator of room.spectators.values()) {
    if (spectator.socket.readyState === spectator.socket.OPEN) {
      spectator.socket.send(raw);
    }
  }
}

export type LobbySocket = {
  socket: WebSocket;
};

/**
 * Send a lobbyState to all lobby sockets (sockets not in any room).
 */
export function broadcastLobby(
  rooms: Map<string, Room>,
  lobbyClients: Set<LobbySocket>,
): void {
  const roomList = [...rooms.values()].map((r) => ({
    id: r.id,
    name: r.name,
    playerCount: r.players.size,
  }));
  const msg: ServerToClient = { type: 'lobbyState', rooms: roomList };
  const raw = JSON.stringify(msg);
  for (const client of lobbyClients) {
    if (client.socket.readyState === client.socket.OPEN) {
      client.socket.send(raw);
    }
  }
}
