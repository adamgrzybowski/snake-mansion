import { startServer } from './server.js';

const port = parseInt(
  process.argv.find((_a, i, arr) => arr[i - 1] === '--port') ?? '8080',
  10,
);

const server = await startServer({ port });
console.log(`Snake server listening on port ${server.port}`);

process.on('SIGINT', async () => {
  await server.close();
  process.exit(0);
});
