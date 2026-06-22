const { spawn } = require('child_process');
const { apps, loadSoaEnv, npxCommand } = require('./soa-env');

loadSoaEnv();
const startOrder = apps.filter((app) => app !== 'api-gateway').concat('api-gateway');

const children = startOrder.map((app) => {
  const child = spawn(npxCommand(), ['nest', 'start', app, '--watch'], {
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
