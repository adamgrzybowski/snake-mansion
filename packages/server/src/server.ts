import http from 'http';
import express from 'express';
import { WebSocketServer } from 'ws';
import type { RoomConstants } from './room.js';
import { createHandler, handleDisconnect, sendLobbyState } from './net/handlers.js';
import type { ClientState, ServerContext } from './net/handlers.js';
import type { Room } from './room.js';

export type StartServerOptions = {
  port: number;
  constants?: RoomConstants;
  random?: () => number;
};

export type Server = {
  port: number;
  close(): Promise<void>;
  /** Test-only: get a room by id for direct step() calls. */
  getRoom(roomId: string): Room | undefined;
};

export async function startServer(options: StartServerOptions): Promise<Server> {
  const app = express();
  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  const ctx: ServerContext = {
    rooms: new Map(),
    clients: new Set(),
    constants: options.constants,
    random: options.random,
  };

  const handler = createHandler(ctx);

  wss.on('connection', (socket) => {
    const client: ClientState = { socket };
    ctx.clients.add(client);

    sendLobbyState(ctx, socket);

    socket.on('message', (data) => {
      handler(client, data.toString());
    });

    socket.on('close', () => {
      handleDisconnect(ctx, client);
    });

    socket.on('error', () => {
      handleDisconnect(ctx, client);
    });
  });

  // Start listening and resolve actual port.
  await new Promise<void>((resolve) => {
    httpServer.listen(options.port, resolve);
  });

  const addr = httpServer.address();
  const port = typeof addr === 'object' && addr !== null ? addr.port : options.port;

  return {
    port,

    close(): Promise<void> {
      return new Promise((resolve, reject) => {
        for (const ws of wss.clients) {
          try { ws.close(); } catch {}
        }
        wss.close();
        httpServer.closeAllConnections?.();
        if (!httpServer.listening) {
          resolve();
          return;
        }
        httpServer.close((httpErr) => {
          if (httpErr) reject(httpErr);
          else resolve();
        });
      });
    },

    getRoom(roomId: string): Room | undefined {
      return ctx.rooms.get(roomId);
    },
  };
}
