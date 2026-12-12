const { spawnSync } = require("node:child_process");
const { createRequire } = require("node:module");
const path = require("node:path");
const { getTestTargets } = require("./test-targets.cjs");

try {
  const { databaseUrl } = getTestTargets();
  const cwd = path.resolve(__dirname, "../packages/database");
  const databaseRequire = createRequire(path.join(cwd, "package.json"));
  const prisma = databaseRequire.resolve("prisma/build/index.js");
  const result = spawnSync(process.execPath, [prisma, "migrate", "deploy"], {
    cwd,
    env: { ...process.env, DATABASE_URL: databaseUrl },
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
