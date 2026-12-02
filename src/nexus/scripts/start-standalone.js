const { spawn } = require('node:child_process');
const { cpSync, existsSync, mkdirSync } = require('node:fs');
const path = require('node:path');
const { loadEnvConfig } = require('@next/env');
const { selectStandaloneHostname } = require('./standalone-hostname');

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

selectStandaloneHostname(configuredHostname, {
  authUrl: process.env.NEXTAUTH_URL,
})
  .then(hostname => {
    const server = spawn(process.execPath, [serverPath], {
      cwd: projectRoot,
      // Keep explicit IPs and loopback aliases scoped. Use IPv6 wildcard
      // binding when supported, with IPv4 as the compatibility fallback.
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
  })
  .catch(error => {
    console.error(
      'Unable to determine the standalone server bind host:',
      error
    );
    process.exitCode = 1;
  });
