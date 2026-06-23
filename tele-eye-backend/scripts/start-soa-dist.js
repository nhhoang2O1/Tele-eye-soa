const { spawn } = require('child_process');
const path = require('path');
const { apps, loadSoaEnv, nodeCommand } = require('./soa-env');

loadSoaEnv();

const startOrder = apps.filter((app) => app !== 'api-gateway').concat('api-gateway');

const children = startOrder.map((app) => {
  const mainFile = path.join('dist', 'apps', app, 'src', 'main.js');
  const child = spawn(nodeCommand(), [mainFile], {
    stdio: 'inherit',
    shell: false,
    env: { ...process.env },
  });

  child.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.error(`[start:soa:dist] ${app} exited with code ${code}`);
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
