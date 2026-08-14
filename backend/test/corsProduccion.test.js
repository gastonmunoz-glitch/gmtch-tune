const assert = require("node:assert/strict");
const { after, before, describe, test } = require("node:test");
const cors = require("cors");
const express = require("express");
const {
  ORIGENES_PRODUCCION,
  crearCorsOptions,
  obtenerOrigenesPermitidos,
} = require("../src/config/cors");

describe("CORS de produccion", () => {
  let servidor;
  let baseUrl;

  before(async () => {
    const app = express();
    const opciones = crearCorsOptions({ env: { NODE_ENV: "production" } });

    app.options("*", cors(opciones));
    app.use(cors(opciones));
    app.post("/api/portal/auth/login", (req, res) => res.json({ ok: true }));
    app.use((error, req, res, next) => {
      res.status(error.status || 500).json({ error: error.code || "internal_error" });
    });

    await new Promise((resolve) => {
      servidor = app.listen(0, "127.0.0.1", resolve);
    });

    const direccion = servidor.address();
    baseUrl = `http://127.0.0.1:${direccion.port}`;
  });

  after(async () => {
    await new Promise((resolve) => servidor.close(resolve));
  });

  test("la allowlist de produccion contiene exactamente los dos dominios publicos", () => {
    assert.deepEqual([...obtenerOrigenesPermitidos({ NODE_ENV: "production" })], [
      "https://gmtchtune.com",
      "https://www.gmtchtune.com",
    ]);
    assert.equal(ORIGENES_PRODUCCION.length, 2);
  });

  test("localhost solo se permite fuera de produccion", () => {
    const desarrollo = obtenerOrigenesPermitidos({ NODE_ENV: "development" });
    const produccion = obtenerOrigenesPermitidos({ NODE_ENV: "production" });

    assert.equal(desarrollo.includes("http://localhost:5173"), true);
    assert.equal(desarrollo.includes("http://127.0.0.1:5173"), true);
    assert.equal(produccion.includes("http://localhost:5173"), false);
    assert.equal(produccion.includes("http://127.0.0.1:5173"), false);
  });

  for (const origin of ORIGENES_PRODUCCION) {
    test(`OPTIONS permite ${origin}`, async () => {
      const response = await fetch(`${baseUrl}/api/portal/auth/login`, {
        method: "OPTIONS",
        headers: {
          Origin: origin,
          "Access-Control-Request-Method": "POST",
          "Access-Control-Request-Headers": "authorization,content-type",
        },
      });

      assert.equal(response.status, 204);
      assert.equal(response.headers.get("access-control-allow-origin"), origin);
      assert.notEqual(response.headers.get("access-control-allow-origin"), "*");
      assert.equal(response.headers.get("access-control-allow-credentials"), "true");
      assert.match(response.headers.get("vary"), /Origin/i);
      assert.match(response.headers.get("access-control-allow-methods"), /POST/);
      assert.match(response.headers.get("access-control-allow-headers"), /Authorization/i);
      assert.match(response.headers.get("access-control-allow-headers"), /Content-Type/i);
    });
  }

  test("OPTIONS rechaza localhost en produccion", async () => {
    const response = await fetch(`${baseUrl}/api/portal/auth/login`, {
      method: "OPTIONS",
      headers: {
        Origin: "http://localhost:5173",
        "Access-Control-Request-Method": "POST",
      },
    });

    assert.equal(response.status, 403);
    assert.equal(response.headers.get("access-control-allow-origin"), null);
  });
});
