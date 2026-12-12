const assert = require("node:assert/strict");
const { test } = require("node:test");
const { getTestTargets } = require("./test-targets.cjs");

const env = {
  TEST_DATABASE_URL:
    "postgresql://shopbns_test:test-only@127.0.0.1:15432/shopbns_test?schema=public",
  TEST_REDIS_URL: "redis://127.0.0.1:16379",
};

test("requires explicit test URLs; never falls back to normal app configuration", () => {
  assert.throws(
    () =>
      getTestTargets({
        DATABASE_URL: env.TEST_DATABASE_URL,
        REDIS_URL: env.TEST_REDIS_URL,
      }),
    /^Error: TEST_DATABASE_URL/,
  );
  assert.throws(
    () => getTestTargets({ TEST_DATABASE_URL: env.TEST_DATABASE_URL }),
    /TEST_REDIS_URL/,
  );
});

test("accepts only the dedicated Postgres role, database, loopback host, and port", () => {
  for (const [before, after] of [
    [":15432", ":5432"],
    ["/shopbns_test", "/shopbns"],
    ["//shopbns_test:", "//postgres:"],
    ["127.0.0.1", "192.0.2.1"],
    ["?schema=public", "?schema=other"],
  ]) {
    const TEST_DATABASE_URL = env.TEST_DATABASE_URL.replace(before, after);
    assert.throws(
      () => getTestTargets({ ...env, TEST_DATABASE_URL }),
      /TEST_DATABASE_URL/,
    );
  }
});

test("rejects the standard Redis port and Redis database switching", () => {
  for (const TEST_REDIS_URL of ["redis://127.0.0.1:6379", `${env.TEST_REDIS_URL}/15`]) {
    assert.throws(() => getTestTargets({ ...env, TEST_REDIS_URL }), /TEST_REDIS_URL/);
  }
});

test("returns the explicitly supplied dedicated endpoints", () => {
  assert.deepEqual(getTestTargets(env), {
    databaseUrl: env.TEST_DATABASE_URL,
    redisUrl: env.TEST_REDIS_URL,
  });
});
