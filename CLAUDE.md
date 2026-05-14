# CLAUDE.md

This project is a React and TypeScript multiplayer Snake game.

The app has a lobby, rooms, a game screen, snakes, food, sprinting, a server, a client, and shared message types. The goal is to keep the code clean and follow best practices.

## Available Commands

- `bun run dev:server` starts the server.
- `bun run dev:client` starts the client.
- `bun run lint` runs lint checks.
- `bun run typecheck` runs TypeScript checks.
- `bun run test` runs all tests.
- `bun run check` runs lint, typecheck, and tests.
- `bun test packages/server/test/step.movement.test.ts` runs one server test file.

## Project Structure

- `packages/client/src/components/App.tsx` renders the app shell.
- `packages/client/src/components/Lobby.tsx` renders the lobby screen.
- `packages/client/src/components/Game.tsx` renders the game screen.
- `packages/client/src/components/SidePanel.tsx` renders the side panel.
- `packages/client/src/components/GameOver.tsx` renders the game over state.
- `packages/client/src/components/PreGameModal.tsx` renders the pre-game settings.
- `packages/client/src/canvas/renderer.ts` draws the board, snakes, food, and effects.
- `packages/client/src/canvas/colors.ts` stores snake colors.
- `packages/client/src/input/keys.ts` handles keyboard input.
- `packages/client/src/net/socket.ts` handles WebSocket messages.
- `packages/client/src/store.ts` stores app state.
- `packages/client/src/styles.css` contains global styles.
- `packages/shared/src/messages.ts` contains WebSocket message schemas.
- `packages/shared/src/types.ts` contains shared TypeScript types.
- `packages/shared/src/constants.ts` contains game constants.
- `packages/server/src/index.ts` starts the server.
- `packages/server/src/server.ts` creates the HTTP and WebSocket server.
- `packages/server/src/room.ts` manages game rooms.
- `packages/server/src/game/step.ts` runs the game simulation.

## Game Notes

- Snake moves on a grid.
- Food increases score.
- Sprint makes the snake faster.
- Players create rooms in the lobby.
- Other players can join rooms.
- The game uses WebSockets.
- The server sends game state to the client.
- The client renders the game state.

## Coding Rules

- Write clean code.
- Use best practices.
- Think step by step.
- Be careful.
- Make the UI nice.
- Do not introduce bugs.
- Keep the code readable.
- Prefer simple solutions.

## Process Rules

- Always create a detailed plan before coding.
- Always use TDD.
- Always run the full test suite.
- Always use browser automation.
- Always create a commit after every step.
- Always check every changed file manually.
- Always use subagents for independent work.
- Always write a detailed final summary.
- Never ask questions unless absolutely necessary.
- Never push back on product requirements.
