const { loadSoaEnv, nodeCommand, run } = require('./soa-env');

loadSoaEnv();

run(nodeCommand(), ['scripts/create-soa-databases.js', '--reset']);
run(nodeCommand(), ['scripts/generate-soa.js']);
run(nodeCommand(), ['scripts/migrate-soa.js']);
run(nodeCommand(), ['scripts/seed-soa.js']);

console.log('\n[reset:soa] Done. Fresh SOA demo data is ready.');
