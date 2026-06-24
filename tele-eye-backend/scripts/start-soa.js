const { spawn } = require('child_process');
const { apps, loadSoaEnv, npxCommand, nodeCommand } = require('./soa-env');

loadSoaEnv();
const isProd = process.argv.includes('--prod');
const startOrder = apps.filter((app) => app !== 'api-gateway').concat('api-gateway');

if (isProd) {
  console.log('[start:soa] Running in production mode (using pre-compiled dist/ files to save RAM)');
} else {
  console.log('[start:soa] Running in development mode with watch/reload');
}

const children = startOrder.map((app) => {
  const cmd = isProd ? 'node' : npxCommand();
  const args = isProd 
    ? [`dist/apps/${app}/src/main.js`] 
    : ['nest', 'start', app, '--watch'];

  const child = spawn(cmd, args, {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env },
  });

  child.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.error(`[start:soa] ${app} exited with code ${code}`);
    }
  });

  return child;
});

function shutdown() {
  for (const child of children) {
    child.kill();
  }
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
