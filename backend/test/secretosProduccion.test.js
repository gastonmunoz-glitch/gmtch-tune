const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  PLACEHOLDERS_ENV_EXAMPLE,
  SecretoProduccionConfigError,
  validarSecretosProduccion,
} = require("../src/services/secretosProduccionService");

const SECRETO_INTERNO_VALIDO = "interno-aleatorio-2026-A7!x9-Q2#m4";
const SECRETO_PORTAL_VALIDO = "portal-aleatorio-2026-B8@y0-R3$n5";

const configuracion = (overrides = {}) => ({
  NODE_ENV: "production",
  JWT_SECRET: SECRETO_INTERNO_VALIDO,
  PORTAL_JWT_SECRET: SECRETO_PORTAL_VALIDO,
  ...overrides,
});

const assertErrorSeguro = (variable, valor, env) => {
  assert.throws(
    () => validarSecretosProduccion(env),
    (error) => {
      assert.ok(error instanceof SecretoProduccionConfigError);
      assert.equal(error.variable, variable);
      assert.equal(error.message, `${variable} invalido en produccion.`);
      if (String(valor)) {
        assert.equal(error.message.includes(String(valor)), false);
      }
      return true;
    }
  );
};

describe("validarSecretosProduccion", () => {
  test("rechaza placeholders conocidos y los incluidos en .env.example", () => {
    const placeholders = [
      "change-me-change-me-change-me-change-me",
      "changeme-changeme-changeme-changeme",
      "REEMPLAZAR_POR_UN_SECRETO_MUY_LARGO",
      "replace-me-with-a-long-production-secret",
      "example-secret-with-more-than-32-bytes",
      "your-secret-with-more-than-32-bytes",
      ...PLACEHOLDERS_ENV_EXAMPLE,
    ];

    for (const placeholder of placeholders) {
      assertErrorSeguro(
        "JWT_SECRET",
        placeholder,
        configuracion({ JWT_SECRET: placeholder })
      );
    }

    const envExample = fs.readFileSync(
      path.join(__dirname, "..", ".env.example"),
      "utf8"
    );
    const valoresEjemplo = Object.fromEntries(
      envExample
        .split(/\r?\n/)
        .filter((linea) => /^(JWT_SECRET|PORTAL_JWT_SECRET)=/.test(linea))
        .map((linea) => {
          const separador = linea.indexOf("=");
          return [linea.slice(0, separador), linea.slice(separador + 1)];
        })
    );

    assertErrorSeguro(
      "JWT_SECRET",
      valoresEjemplo.JWT_SECRET,
      configuracion({ JWT_SECRET: valoresEjemplo.JWT_SECRET })
    );
    assertErrorSeguro(
      "PORTAL_JWT_SECRET",
      valoresEjemplo.PORTAL_JWT_SECRET,
      configuracion({ PORTAL_JWT_SECRET: valoresEjemplo.PORTAL_JWT_SECRET })
    );
  });

  test("rechaza secretos menores a 32 bytes", () => {
    const secretoCorto = "aleatorio-pero-demasiado-corto";
    assertErrorSeguro(
      "JWT_SECRET",
      secretoCorto,
      configuracion({ JWT_SECRET: secretoCorto })
    );
  });

  test("rechaza secretos iguales sin revelar el valor", () => {
    assertErrorSeguro(
      "PORTAL_JWT_SECRET",
      SECRETO_INTERNO_VALIDO,
      configuracion({ PORTAL_JWT_SECRET: SECRETO_INTERNO_VALIDO })
    );
  });

  test("acepta secretos fuertes, distintos y omite la validacion fuera de produccion", () => {
    assert.doesNotThrow(() => validarSecretosProduccion(configuracion()));
    assert.doesNotThrow(() =>
      validarSecretosProduccion({
        NODE_ENV: "development",
        JWT_SECRET: "",
        PORTAL_JWT_SECRET: "",
      })
    );
  });
});
