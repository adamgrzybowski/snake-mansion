import { create } from 'zustand';
import type { GameState, RoomSettings } from '@snake/shared';

export type Standing = { snakeId: string; name: string; length: number; place: number };

export type RoomSummary = { id: string; name: string; playerCount: number };

export type ConnectionStatus = 'connecting' | 'open' | 'closed';

export type Store = {
  // identity
  name: string;
  setName: (n: string) => void;

  // connection
  connection: ConnectionStatus;
  setConnection: (c: ConnectionStatus) => void;

  // lobby
  rooms: RoomSummary[];
  setRooms: (rooms: RoomSummary[]) => void;

  // current room
  currentRoom: { id: string; name: string } | null;
  mySnakeId: string | null;
  isRoomAdmin: boolean;
  enterRoom: (id: string, name: string, mySnakeId: string | null, isAdmin?: boolean) => void;
  exitRoom: () => void;

  // game snapshot
  lastSnapshot: GameState | null;
  setSnapshot: (s: GameState) => void;

  // game-over
  youDied: { finalLength: number; place: number } | null;
  setYouDied: (d: { finalLength: number; place: number } | null) => void;

  // room settings
  roomSettings: RoomSettings | null;
  setRoomSettings: (s: RoomSettings | null) => void;

  // timer
  timeLeftMs: number | null;
  setTimeLeftMs: (ms: number | null) => void;

  // round-over standings
  roundOver: Standing[] | null;
  setRoundOver: (s: Standing[] | null) => void;

  // mute
  muted: boolean;
  toggleMute: () => void;
};

export const useStore = create<Store>((set) => ({
  // identity
  name: '',
  setName: (n) => set({ name: n }),

  // connection
  connection: 'closed',
  setConnection: (c) => set({ connection: c }),

  // lobby
  rooms: [],
  setRooms: (rooms) => set({ rooms }),

  // current room
  currentRoom: null,
  mySnakeId: null,
  isRoomAdmin: false,
  enterRoom: (id, name, mySnakeId, isAdmin = false) => set({ currentRoom: { id, name }, mySnakeId, isRoomAdmin: isAdmin, roundOver: null }),
  exitRoom: () => set({ currentRoom: null, mySnakeId: null, isRoomAdmin: false, lastSnapshot: null, youDied: null, roomSettings: null, timeLeftMs: null, roundOver: null }),

  // game snapshot
  lastSnapshot: null,
  setSnapshot: (s) => set({ lastSnapshot: s }),

  // game-over
  youDied: null,
  setYouDied: (d) => set({ youDied: d }),

  // room settings
  roomSettings: null,
  setRoomSettings: (s) => set({ roomSettings: s }),

  // timer
  timeLeftMs: null,
  setTimeLeftMs: (ms) => set({ timeLeftMs: ms }),

  // round-over standings
  roundOver: null,
  setRoundOver: (s) => set({ roundOver: s }),

  // mute
  muted: localStorage.getItem('muted') === 'true',
  toggleMute: () =>
    set((state) => {
      const next = !state.muted;
      localStorage.setItem('muted', String(next));
      return { muted: next };
    }),
}));
