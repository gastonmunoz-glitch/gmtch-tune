const assert = require("node:assert/strict");
const { describe, test } = require("node:test");
const {
  DatabaseConfigError,
  resolverConfiguracionDatabase,
} = require("../src/config/database");

describe("configuracion PostgreSQL", () => {
  test("produccion falla cerrado si no existe DATABASE_URL ni configuracion DB_*", () => {
    assert.throws(
      () => resolverConfiguracionDatabase({ NODE_ENV: "production" }),
      (error) => {
        assert.equal(error instanceof DatabaseConfigError, true);
        assert.equal(error.code, "DATABASE_CONFIG_INVALIDA");
        assert.deepEqual(error.variables, [
          "DATABASE_URL",
          "DB_NAME",
          "DB_USER",
          "DB_PASSWORD",
        ]);
        return true;
      }
    );
  });

  test("DATABASE_URL tiene prioridad y no exige variables DB_*", () => {
    const config = resolverConfiguracionDatabase({
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://usuario:clave@db.example.test:5432/app",
      DB_SSL: "true",
    });

    assert.equal(config.databaseUrl.startsWith("postgresql://"), true);
    assert.equal(config.usarSsl, true);
    assert.equal(Object.hasOwn(config, "password"), false);
  });

  test("valida DB_PORT cuando se usa configuracion fragmentada", () => {
    assert.throws(
      () =>
        resolverConfiguracionDatabase({
          NODE_ENV: "production",
          DB_NAME: "app",
          DB_USER: "usuario",
          DB_PASSWORD: "clave",
          DB_PORT: "invalido",
        }),
      (error) => error.code === "DATABASE_CONFIG_INVALIDA"
    );
  });
});
