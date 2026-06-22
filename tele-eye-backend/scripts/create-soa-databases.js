const {
  loadSoaEnv,
  maintenanceDatabaseUrl,
  npxCommand,
  run,
  services,
} = require('./soa-env');

loadSoaEnv();

const reset = process.argv.includes('--reset');
const maintenanceUrl = maintenanceDatabaseUrl();

for (const service of services) {
  const dbName = quoteIdentifier(service.dbName);

  if (reset) {
    console.log(`\n[database:soa] Resetting ${service.dbName}`);
    executeSql(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${service.dbName}' AND pid <> pg_backend_pid();`,
      true,
    );
    executeSql(`DROP DATABASE IF EXISTS ${dbName};`);
    executeSql(`CREATE DATABASE ${dbName};`);
  } else {
    console.log(`\n[database:soa] Creating ${service.dbName} if needed`);
    const result = executeSql(`CREATE DATABASE ${dbName};`, true);
    const output = `${result.stdout || ''}${result.stderr || ''}`;
    if (result.status !== 0 && !output.includes('already exists')) {
      process.stderr.write(output);
      process.exit(result.status ?? 1);
    }
  }
}

function executeSql(sql, allowFailure = false) {
  return run(
    npxCommand(),
    ['prisma', 'db', 'execute', '--url', maintenanceUrl, '--stdin'],
    {
      input: sql,
      capture: true,
      allowFailure,
    },
  );
}

function quoteIdentifier(value) {
  if (!/^[a-z0-9_]+$/i.test(value)) {
    throw new Error(`Unsafe database name: ${value}`);
  }
  return `"${value}"`;
}
