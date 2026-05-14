# AI Fest Workshop App

This repository contains a small React and TypeScript application prepared for AI coding workshops. The app is intentionally scoped for hands-on exercises: participants can inspect an existing codebase, make frontend changes with an AI agent, and verify the result locally.

## Requirements

- [Bun](https://bun.sh/)

Install Bun:

```sh
curl -fsSL https://bun.sh/install | bash
```

After installation, restart your terminal or follow the Bun installer instructions to add Bun to your shell path.

## Install Dependencies

From the repository root:

```sh
bun install
```

## Run The Client

To run the client against the workshop backend:

```sh
bun run dev:client:prod
```

To run the client against a local backend at `ws://localhost:8080/ws`:

```sh
bun run dev:client:local
```

Vite will print the local URL in the terminal, usually `http://localhost:5173`.
