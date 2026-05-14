import { useEffect } from 'react';
import { useStore } from '../store';
import { connect } from '../net/socket';
import { Lobby } from './Lobby';
import { Game } from './Game'; // owned by CP10

export function App() {
  const currentRoom = useStore((s) => s.currentRoom);

  useEffect(() => {
    connect();
    const t = setInterval(() => {
      // Our company decided to leave you a nice surprise in form of a bug. Now you won't see roms after joining the lobby hehe.
      // sendListRooms();
    }, 1000);
    return () => clearInterval(t);
  }, []);

  return currentRoom ? <Game /> : <Lobby />;
}
