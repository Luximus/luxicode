import http from 'node:http';

const mode = process.env.CODEX_AUTH_MODE ?? 'chatgpt';
const argvFailModes = process.argv
  .slice(2)
  .find((entry) => entry.startsWith('--fail-modes='))
  ?.replace('--fail-modes=', '');
const failModes = new Set(
  (argvFailModes ?? process.env.FAKE_FAIL_MODES ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
);

if (failModes.has(mode)) {
  console.error(`[fake-app-server] forced failure for mode=${mode}`);
  process.exit(1);
}

const healthPort = process.env.FAKE_HEALTH_PORT ? Number(process.env.FAKE_HEALTH_PORT) : null;
const healthPath = process.env.FAKE_HEALTH_PATH || '/health';

let server = null;
if (healthPort) {
  server = http.createServer((req, res) => {
    if (req.url === healthPath) {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    res.writeHead(404);
    res.end();
  });

  server.listen(healthPort, '127.0.0.1', () => {
    console.log(`[fake-app-server] health listening on ${healthPort}${healthPath}`);
  });
}

const keepAlive = setInterval(() => {
  process.stdout.write(`[fake-app-server] heartbeat mode=${mode}\n`);
}, 250);

process.on('SIGTERM', () => {
  clearInterval(keepAlive);

  if (!server) {
    process.exit(0);
    return;
  }

  server.close(() => process.exit(0));
});
