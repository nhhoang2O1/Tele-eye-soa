const { loadSoaEnv, nodeCommand, run } = require('./soa-env');

loadSoaEnv();

run(nodeCommand(), ['scripts/create-soa-databases.js']);
run(nodeCommand(), ['scripts/generate-soa.js']);
run(nodeCommand(), ['scripts/migrate-soa.js']);
run(nodeCommand(), ['scripts/seed-soa.js']);

console.log('\n[setup:soa] Done. Run npm run start:soa to start Gateway + services.');
