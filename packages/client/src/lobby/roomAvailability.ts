import { MAX_PLAYERS_PER_ROOM } from '@snake/shared';
import type { RoomSummary } from '../store';

export type LobbyMode = 'player' | 'spectator';

export type RoomAvailabilityContext = {
  mode: LobbyMode;
  hasDisplayName: boolean;
};

export function getAvailableRooms(rooms: RoomSummary[], context: RoomAvailabilityContext): RoomSummary[] {
  return rooms.filter((room) => canOpenRoom(room, context));
}

export function canOpenRoom(room: RoomSummary, context: RoomAvailabilityContext): boolean {
  if (context.mode === 'spectator') return true;

  const hasFreeSlot = room.playerCount < MAX_PLAYERS_PER_ROOM;
  return context.hasDisplayName && hasFreeSlot;
}
