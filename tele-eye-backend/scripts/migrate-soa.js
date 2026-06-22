const { loadSoaEnv, npxCommand, run, schemaPath, services } = require('./soa-env');

loadSoaEnv();
for (const service of services) {
  console.log(`\n[migrate:soa] Applying schema for ${service.name}`);
  run(npxCommand(), [
    'prisma',
    'db',
    'push',
    '--schema',
    schemaPath(service.name),
    '--skip-generate',
  ]);
}
