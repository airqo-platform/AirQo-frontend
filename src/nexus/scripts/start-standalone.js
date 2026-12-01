const { spawn } = require('node:child_process');
const { cpSync, existsSync, mkdirSync } = require('node:fs');
const { isIP } = require('node:net');
const path = require('node:path');
const { loadEnvConfig } = require('@next/env');

const projectRoot = process.cwd();
const standaloneRoot = path.join(projectRoot, '.next', 'standalone');
const serverPath = path.join(standaloneRoot, 'server.js');
const staticSource = path.join(projectRoot, '.next', 'static');
const publicSource = path.join(projectRoot, 'public');

if (!existsSync(serverPath)) {
  console.error(
    'No standalone build found. Run "yarn build" before "yarn start".'
  );
  process.exit(1);
}

if (!existsSync(staticSource)) {
  console.error(
    'Next.js static assets are missing. Run "yarn build" before "yarn start".'
  );
  process.exit(1);
}

mkdirSync(path.join(standaloneRoot, '.next'), { recursive: true });
cpSync(staticSource, path.join(standaloneRoot, '.next', 'static'), {
  recursive: true,
  force: true,
});

if (existsSync(publicSource)) {
  cpSync(publicSource, path.join(standaloneRoot, 'public'), {
    recursive: true,
    force: true,
  });
}

process.env.NODE_ENV = 'production';
loadEnvConfig(projectRoot);

const configuredHostname = process.env.HOSTNAME?.trim();
const hostname =
  configuredHostname &&
  (configuredHostname === 'localhost' || isIP(configuredHostname) !== 0)
    ? configuredHostname
    : 'localhost';

const server = spawn(process.execPath, [serverPath], {
  cwd: projectRoot,
  // Shells can set HOSTNAME to the workstation name, which may bind Next.js
  // to a LAN interface and make localhost unavailable. Accept explicit IP
  // bind addresses (including 0.0.0.0) and otherwise use loopback.
  env: { ...process.env, HOSTNAME: hostname },
  stdio: 'inherit',
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.kill(signal));
}

server.on('error', error => {
  console.error('Unable to start the Next.js standalone server:', error);
  process.exitCode = 1;
});

server.on('exit', (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});
