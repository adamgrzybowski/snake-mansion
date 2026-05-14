import { useStore } from '../store';

export function MuteToggle() {
  const muted = useStore((s) => s.muted);
  const toggleMute = useStore((s) => s.toggleMute);

  return (
    <button
      onClick={toggleMute}
      title={muted ? 'Unmute' : 'Mute'}
      style={{
        background: 'none',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius)',
        color: 'var(--text-dim)',
        cursor: 'pointer',
        fontSize: 14,
        width: 32,
        height: 32,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        padding: 0,
      }}
    >
      {muted ? '🔇' : '🔊'}
    </button>
  );
}
