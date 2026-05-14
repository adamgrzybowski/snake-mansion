import {
  ClientToServerSchema,
  ServerToClientSchema,
  type ClientToServer,
  type ServerToClient,
} from '@snake/shared';
import { useStore } from '../store';

let socket: WebSocket | null = null;

export function connect(
  url = (import.meta.env.VITE_WS_URL as string | undefined) ??
    `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`,
) {
  socket = new WebSocket(url);
  useStore.getState().setConnection('connecting');
  socket.onopen = () => {
    useStore.getState().setConnection('open');
  };
  socket.onclose = () => {
    useStore.getState().setConnection('closed');
  };
  socket.onmessage = (ev: MessageEvent) => {
    let raw: unknown;
    try {
      raw = JSON.parse(ev.data as string);
    } catch {
      throw new Error(`socket: non-JSON message: ${ev.data as string}`);
    }
    const parsed = ServerToClientSchema.safeParse(raw);
    if (!parsed.success) throw new Error(`socket: schema failure: ${parsed.error.message}`);
    handleMessage(parsed.data);
  };
}

function handleMessage(msg: ServerToClient) {
  const s = useStore.getState();
  switch (msg.type) {
    case 'lobbyState':
      s.setRooms(msg.rooms);
      break;
    case 'roomJoined':
      s.enterRoom(msg.roomId, msg.roomName, msg.mySnakeId, msg.isAdmin);
      s.setYouDied(null);
      s.setRoomSettings(msg.settings);
      s.setRoundOver(null);
      break;
    case 'gameState':
      s.setSnapshot(msg.state);
      s.setTimeLeftMs(msg.state.timeLeftMs ?? null);
      break;
    case 'roundOver':
      s.setRoundOver(msg.standings);
      break;
    case 'youDied':
      s.setYouDied({ finalLength: msg.finalLength, place: msg.place });
      break;
    case 'error':
      console.error('[server error]', msg.code, msg.message);
      break;
  }
}

function send(msg: ClientToServer) {
  if (!socket || socket.readyState !== WebSocket.OPEN) {
    console.warn('socket not open; dropping message', msg);
    return;
  }
  socket.send(JSON.stringify(msg));
}

export const sendSetName = (name: string) => send({ type: 'setName', name });
export const sendListRooms = () => send({ type: 'listRooms' });
export const sendCreateRoom = (roomName: string, settings?: import('@snake/shared').RoomSettings) =>
  send({ type: 'createRoom', roomName, ...(settings ? { settings } : {}) });
export const sendJoinRoom = (roomId: string) => send({ type: 'joinRoom', roomId });
export const sendSpectateRoom = (roomId: string) => send({ type: 'spectateRoom', roomId });
export const sendCreateRoomAsSpectator = (
  roomName: string,
  settings?: import('@snake/shared').RoomSettings,
) => send({ type: 'createRoomAsSpectator', roomName, ...(settings ? { settings } : {}) });
export const sendLeaveRoom = () => send({ type: 'leaveRoom' });
export const sendDirectionChange = (direction: 'up' | 'down' | 'left' | 'right') =>
  send({ type: 'directionChange', direction });
export const sendSprintStart = () => send({ type: 'sprintStart' });
export const sendSprintEnd = () => send({ type: 'sprintEnd' });
export const sendRespawn = () => send({ type: 'respawn' });
export const sendStartNewRound = () => send({ type: 'startNewRound' });
export const sendStartGame = () => send({ type: 'startGame' });

// Validate outbound message shapes at compile time
const _assertClientToServer: typeof ClientToServerSchema = ClientToServerSchema;
void _assertClientToServer;
