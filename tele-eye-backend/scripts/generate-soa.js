const { loadSoaEnv, npxCommand, run, schemaPath, services } = require('./soa-env');

loadSoaEnv();

for (const service of services) {
  console.log(`\n[generate:soa] Generating Prisma client for ${service.name}`);
  run(npxCommand(), ['prisma', 'generate', '--schema', schemaPath(service.name)]);
}
