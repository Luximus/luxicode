#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';

function printHelp() {
  const help = `
Luxicode Codex CLI

Usage:
  luxicode-codex init [--page <path>] [--agent-url <url>] [--force]
  luxicode-codex debian-nginx --domain <domain> [--upstream <url>] [--output <path>]
  luxicode-codex debian-apache --domain <domain> [--upstream <url>] [--output <path>]

Examples:
  npx @luxicode/codex-frontend init
  npx @luxicode/codex-frontend init --page src/pages/panel/index.astro --force
  npx @luxicode/codex-frontend debian-nginx --domain panel.midominio.com
  npx @luxicode/codex-frontend debian-apache --domain panel.midominio.com --upstream http://127.0.0.1:4321
`.trim();
  console.log(help);
}

function parseArgs(argv) {
  const positional = [];
  const flags = {};

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) {
      positional.push(token);
      continue;
    }

    const key = token.slice(2);
    const maybeValue = argv[i + 1];
    if (!maybeValue || maybeValue.startsWith('--')) {
      flags[key] = true;
      continue;
    }

    flags[key] = maybeValue;
    i += 1;
  }

  return { positional, flags };
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function fileExists(filePath) {
  try {
    return fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
}

function directoryExists(dirPath) {
  try {
    return fs.statSync(dirPath).isDirectory();
  } catch {
    return false;
  }
}

function writeFileSafe(filePath, content, force = false) {
  if (!force && fileExists(filePath)) {
    throw new Error(`File already exists: ${filePath}. Use --force to overwrite.`);
  }
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, content, 'utf8');
}

function resolveDefaultAstroPage(cwd) {
  const candidates = [
    path.join(cwd, 'src/pages/luxicode-panel.astro'),
    path.join(cwd, 'src/pages/panel/index.astro'),
    path.join(cwd, 'apps/web/src/pages/luxicode-panel.astro'),
    path.join(cwd, 'apps/frontend/src/pages/luxicode-panel.astro')
  ];

  for (const candidate of candidates) {
    const parent = path.dirname(candidate);
    if (directoryExists(parent)) {
      return candidate;
    }
  }

  return candidates[0];
}

function ensureEnvExample(cwd, agentUrl) {
  const envExamplePath = path.join(cwd, '.env.example');
  const envLine = `PUBLIC_CODEX_AGENT_URL=${agentUrl}`;

  if (!fileExists(envExamplePath)) {
    fs.writeFileSync(envExamplePath, `${envLine}\n`, 'utf8');
    return envExamplePath;
  }

  const current = fs.readFileSync(envExamplePath, 'utf8');
  if (current.includes('PUBLIC_CODEX_AGENT_URL=')) {
    return envExamplePath;
  }

  const separator = current.endsWith('\n') ? '' : '\n';
  fs.writeFileSync(envExamplePath, `${current}${separator}${envLine}\n`, 'utf8');
  return envExamplePath;
}

function buildAstroPage(agentUrl) {
  return `---
import { CodexPanelShell } from '@luxicode/codex-frontend';

const agentBaseUrl = import.meta.env.PUBLIC_CODEX_AGENT_URL ?? '${agentUrl}';
---

<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Luxicode Codex Panel</title>
  </head>
  <body>
    <CodexPanelShell agentBaseUrl={agentBaseUrl} />
  </body>
</html>
`;
}

function initCommand(cwd, flags) {
  const agentUrl = typeof flags['agent-url'] === 'string' ? flags['agent-url'] : 'http://127.0.0.1:4872';
  const forced = Boolean(flags.force);
  const pagePath = typeof flags.page === 'string' ? path.resolve(cwd, flags.page) : resolveDefaultAstroPage(cwd);
  const pageSource = buildAstroPage(agentUrl);
  writeFileSafe(pagePath, pageSource, forced);
  const envPath = ensureEnvExample(cwd, agentUrl);

  console.log(`Created Astro page: ${pagePath}`);
  console.log(`Updated env example: ${envPath}`);
  console.log('\nNext steps:');
  console.log('1) Ensure dependencies: npm i @luxicode/codex-frontend @luxicode/codex-shared');
  console.log('2) Run your frontend dev server');
  console.log('3) Open the route you created in the browser');
}

function requireDomain(flags) {
  const domain = flags.domain;
  if (typeof domain !== 'string' || domain.trim().length === 0) {
    throw new Error('Missing required flag: --domain <domain>');
  }
  return domain.trim();
}

function resolveUpstream(flags) {
  if (typeof flags.upstream === 'string' && flags.upstream.trim().length > 0) {
    return flags.upstream.trim();
  }
  return 'http://127.0.0.1:4321';
}

function nginxConfig(domain, upstream) {
  return `# /etc/nginx/sites-available/${domain}.conf
server {
  listen 80;
  listen [::]:80;
  server_name ${domain};

  location /.well-known/acme-challenge/ {
    root /var/www/html;
  }

  location / {
    return 301 https://$host$request_uri;
  }
}

server {
  listen 443 ssl http2;
  listen [::]:443 ssl http2;
  server_name ${domain};

  ssl_certificate /etc/letsencrypt/live/${domain}/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/${domain}/privkey.pem;

  location / {
    proxy_pass ${upstream};
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
  }
}
`;
}

function apacheConfig(domain, upstream) {
  return `# /etc/apache2/sites-available/${domain}.conf
<VirtualHost *:80>
  ServerName ${domain}
  RewriteEngine On
  RewriteCond %{HTTPS} off
  RewriteRule ^/(.*)$ https://%{HTTP_HOST}/$1 [R=301,L]
</VirtualHost>

<VirtualHost *:443>
  ServerName ${domain}

  SSLEngine On
  SSLCertificateFile /etc/letsencrypt/live/${domain}/fullchain.pem
  SSLCertificateKeyFile /etc/letsencrypt/live/${domain}/privkey.pem

  ProxyPreserveHost On
  ProxyPass / ${upstream}/
  ProxyPassReverse / ${upstream}/

  RequestHeader set X-Forwarded-Proto "https"
  RequestHeader set X-Forwarded-For "%{REMOTE_ADDR}s"
</VirtualHost>
`;
}

function writeDebianConfig(cwd, server, flags) {
  const domain = requireDomain(flags);
  const upstream = resolveUpstream(flags);
  const defaultOut =
    server === 'nginx'
      ? path.join(cwd, 'deploy/nginx', `${domain}.conf`)
      : path.join(cwd, 'deploy/apache', `${domain}.conf`);
  const output = typeof flags.output === 'string' ? path.resolve(cwd, flags.output) : defaultOut;
  const content = server === 'nginx' ? nginxConfig(domain, upstream) : apacheConfig(domain, upstream);
  writeFileSafe(output, content, true);

  console.log(`Generated ${server} config: ${output}`);
  if (server === 'nginx') {
    console.log('\nDebian commands:');
    console.log('sudo apt update && sudo apt install -y nginx certbot python3-certbot-nginx');
    console.log(`sudo cp ${output} /etc/nginx/sites-available/${domain}.conf`);
    console.log(`sudo ln -sf /etc/nginx/sites-available/${domain}.conf /etc/nginx/sites-enabled/${domain}.conf`);
    console.log('sudo nginx -t && sudo systemctl reload nginx');
    console.log(`sudo certbot --nginx -d ${domain}`);
  } else {
    console.log('\nDebian commands:');
    console.log('sudo apt update && sudo apt install -y apache2 certbot python3-certbot-apache');
    console.log('sudo a2enmod proxy proxy_http headers rewrite ssl');
    console.log(`sudo cp ${output} /etc/apache2/sites-available/${domain}.conf`);
    console.log(`sudo a2ensite ${domain}.conf`);
    console.log('sudo apachectl configtest && sudo systemctl reload apache2');
    console.log(`sudo certbot --apache -d ${domain}`);
  }
}

function main() {
  const cwd = process.cwd();
  const { positional, flags } = parseArgs(process.argv.slice(2));
  const command = positional[0];

  if (!command || command === 'help' || flags.help) {
    printHelp();
    return;
  }

  if (command === 'init') {
    initCommand(cwd, flags);
    return;
  }

  if (command === 'debian-nginx') {
    writeDebianConfig(cwd, 'nginx', flags);
    return;
  }

  if (command === 'debian-apache') {
    writeDebianConfig(cwd, 'apache', flags);
    return;
  }

  throw new Error(`Unknown command: ${command}`);
}

try {
  main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[luxicode-codex] ${message}`);
  process.exit(1);
}
