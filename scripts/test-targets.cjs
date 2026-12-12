function parseTestUrl(env, key, description, valid) {
  const error = `${key} must point to ${description}. See docs/runbooks/local-development.md.`;
  const value = env[key];
  if (!value || value.trim() !== value) throw new Error(error);

  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(error);
  }

  if (url.hostname !== "127.0.0.1" || url.hash || !valid(url)) throw new Error(error);
  return value;
}

function getTestTargets(env = process.env) {
  const databaseUrl = parseTestUrl(
    env,
    "TEST_DATABASE_URL",
    "the disposable shopbns_test database at 127.0.0.1:15432 as shopbns_test",
    (url) =>
      ["postgresql:", "postgres:"].includes(url.protocol) &&
      url.port === "15432" &&
      url.username === "shopbns_test" &&
      url.password !== "" &&
      url.pathname === "/shopbns_test" &&
      ["", "?schema=public"].includes(url.search),
  );
  const redisUrl = parseTestUrl(
    env,
    "TEST_REDIS_URL",
    "the disposable Redis instance at redis://127.0.0.1:16379",
    (url) =>
      url.protocol === "redis:" &&
      url.port === "16379" &&
      ["", "/", "/0"].includes(url.pathname) &&
      !url.search,
  );
  return { databaseUrl, redisUrl };
}

module.exports = { getTestTargets };
