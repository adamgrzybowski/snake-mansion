import { useState } from 'react';
import { useStore } from '../store';
import { canOpenRoom, getAvailableRooms } from '../lobby/roomAvailability';
import {
  sendSetName,
  sendCreateRoom,
  sendJoinRoom,
  sendSpectateRoom,
  sendCreateRoomAsSpectator,
} from '../net/socket';
import { BrandMark } from './BrandMark';
import type { RoomSettings } from '@snake/shared';
import { MAX_PLAYERS_PER_ROOM } from '@snake/shared';

type SegmentedToggleProps<T extends string> = {
  label: string;
  unitLabel: string;
  options: { value: T; display: string }[];
  value: T;
  onChange: (v: T) => void;
};

function SegmentedToggle<T extends string>({ label, unitLabel, options, value, onChange }: SegmentedToggleProps<T>) {
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-dim)' }}>
          {label}
        </span>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-faint)' }}>
          {unitLabel}
        </span>
      </div>
      <div style={{ display: 'flex', gap: 4 }}>
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChange(opt.value)}
              className={`seg-btn${active ? ' active' : ''}`}
            >
              {opt.display}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function Lobby() {
  const name = useStore((s) => s.name);
  const setName = useStore((s) => s.setName);
  const rooms = useStore((s) => s.rooms);
  const connection = useStore((s) => s.connection);
  const isConnected = connection === 'open';
  const [roomNameInput, setRoomNameInput] = useState('');
  const [spectatorMode, setSpectatorMode] = useState(false);
  const [mapSize, setMapSize] = useState<RoomSettings['mapSize']>('standard');
  const [foodCount, setFoodCount] = useState<RoomSettings['foodCount']>('standard');
  const [roundLength, setRoundLength] = useState<RoomSettings['roundLength']>('standard');

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const n = e.target.value;
    setName(n);
    sendSetName(n);
  };

  const handleCreateRoom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomNameInput.trim()) return;
    if (!spectatorMode && !name.trim()) return;
    if (spectatorMode) {
      sendCreateRoomAsSpectator(roomNameInput.trim(), { mapSize, foodCount, roundLength });
    } else {
      sendCreateRoom(roomNameInput.trim(), { mapSize, foodCount, roundLength });
    }
    setRoomNameInput('');
  };

  const handleJoinRoom = (roomId: string) => {
    if (spectatorMode) {
      sendSpectateRoom(roomId);
    } else {
      if (!name.trim()) return;
      sendJoinRoom(roomId);
    }
  };

  const nameEmpty = name.trim() === '';
  const roomVisibility = {
    mode: spectatorMode ? 'spectator' : 'player',
    hasDisplayName: !nameEmpty,
  } as const;
  const availableRooms = getAvailableRooms(rooms, roomVisibility);

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)', display: 'flex', flexDirection: 'column' }}>
      {/* Top bar */}
      <header style={{ padding: '22px 28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <BrandMark size={16} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <span className={`status-dot${isConnected ? '' : ' status-dot--disconnected'}`} />
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-dim)' }}>
            {isConnected ? 'connected' : connection === 'connecting' ? 'connecting…' : 'disconnected'}
          </span>
        </div>
      </header>

      {/* Centered card */}
      <main style={{ flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '0 16px 40px' }}>
        <div
          style={{
            width: '100%',
            maxWidth: 400,
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-lg)',
            padding: 28,
            display: 'flex',
            flexDirection: 'column',
            gap: 20,
          }}
        >
          {/* Title block */}
          <div>
            <div style={{ fontSize: 22, fontWeight: 600, color: 'var(--text)', marginBottom: 4 }}>
              🐍 Snake Mansion
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-dim)' }}>
              real-time multiplayer
            </div>
          </div>

          {/* Divider */}
          <div style={{ borderTop: '1px solid var(--hairline)' }} />

          {/* Mode toggle */}
          <div style={{ display: 'flex', gap: 6 }}>
            {(['player', 'spectator'] as const).map((mode) => {
              const active = spectatorMode ? mode === 'spectator' : mode === 'player';
              return (
                <button
                  key={mode}
                  onClick={() => setSpectatorMode(mode === 'spectator')}
                  className={`mode-btn${active ? ' active' : ''}`}
                >
                  {mode}
                </button>
              );
            })}
          </div>

          {/* Display name — hidden in spectator mode */}
          {!spectatorMode && (
            <div>
              <label className="field-label" htmlFor="display-name">Display name</label>
              <input
                id="display-name"
                type="text"
                value={name}
                onChange={handleNameChange}
                maxLength={16}
                placeholder="your handle"
                className="lobby-input"
              />
            </div>
          )}

          {/* Create a room */}
          <div>
            <label className="field-label" htmlFor="room-name">Create a room</label>
            <form onSubmit={handleCreateRoom} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  id="room-name"
                  type="text"
                  value={roomNameInput}
                  onChange={(e) => setRoomNameInput(e.target.value)}
                  maxLength={24}
                  placeholder="room name"
                  className="lobby-input"
                  style={{ flex: 1 }}
                />
                <button
                  type="submit"
                  className="btn primary"
                  disabled={(!spectatorMode && nameEmpty) || !roomNameInput.trim()}
                >
                  Create
                </button>
              </div>
              <div
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius)',
                  padding: '12px 12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                }}
              >
                <SegmentedToggle
                  label="Map size"
                  unitLabel="cells"
                  value={mapSize}
                  onChange={setMapSize}
                  options={[
                    { value: 'cozy', display: '16×16\ncozy' },
                    { value: 'standard', display: '24×24\nstandard' },
                    { value: 'arena', display: '28×28\narena' },
                  ]}
                />
                <SegmentedToggle
                  label="Food on board"
                  unitLabel="pellets"
                  value={foodCount}
                  onChange={setFoodCount}
                  options={[
                    { value: 'sparse', display: '3\nsparse' },
                    { value: 'standard', display: '5\nstandard' },
                    { value: 'feast', display: '8\nfeast' },
                  ]}
                />
                <SegmentedToggle
                  label="Round length"
                  unitLabel="duration"
                  value={roundLength}
                  onChange={setRoundLength}
                  options={[
                    { value: 'sprint', display: '1m\nsprint' },
                    { value: 'standard', display: '5m\nstandard' },
                    { value: 'endless', display: '∞\nendless' },
                  ]}
                />
              </div>
            </form>
          </div>

          {/* Open rooms */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <span className="field-label" style={{ marginBottom: 0 }}>Open rooms</span>
              <span style={{ fontSize: 11, color: 'var(--text-faint)', fontFamily: 'var(--font-mono)' }}>
                {rooms.length} active · live
              </span>
            </div>
            <div
              style={{
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius)',
                overflow: 'hidden',
              }}
            >
              {availableRooms.length === 0 ? (
                <div style={{ padding: '10px 12px', fontSize: 13, color: 'var(--text-faint)' }}>
                  No available rooms — create one above.
                </div>
              ) : (
                availableRooms.map((room) => {
                  const canJoin = canOpenRoom(room, roomVisibility);
                  return (
                    <div
                      key={room.id}
                      onClick={() => canJoin && handleJoinRoom(room.id)}
                      className={`room-row${canJoin ? ' can-join' : ''}`}
                      style={{
                        cursor: canJoin ? 'pointer' : 'not-allowed',
                        opacity: canJoin ? 1 : 0.4,
                      }}
                    >
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--text)' }}>
                        {room.name}
                      </span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <span className="status-dot" />
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-dim)' }}>
                          {room.playerCount}/{MAX_PLAYERS_PER_ROOM}
                        </span>
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Name required hint */}
          {!spectatorMode && nameEmpty && (
            <div style={{ fontSize: 12, color: 'var(--text-faint)', textAlign: 'center', marginTop: -8 }}>
              Set a display name to join or create a room.
            </div>
          )}

          {/* Footer keyboard hints */}
          <div style={{ borderTop: '1px solid var(--hairline)', paddingTop: 14, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11, color: 'var(--text-faint)' }}>
              <span className="kbd">↵</span> join room
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}
