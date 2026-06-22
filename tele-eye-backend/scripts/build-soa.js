const { apps, loadSoaEnv, nodeCommand, npxCommand, run } = require('./soa-env');

loadSoaEnv();
run(nodeCommand(), ['scripts/generate-soa.js']);

for (const app of apps) {
  console.log(`\n[build:soa] Building ${app}`);
  run(npxCommand(), ['nest', 'build', app]);
}
