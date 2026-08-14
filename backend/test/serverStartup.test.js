const assert = require("node:assert/strict");
const { after, before, describe, test } = require("node:test");

process.env.NODE_ENV = "test";

const {
  app,
  estadoArranque,
  finalizarProcesoCritico,
  resolverPuerto,
} = require("../server");

describe("contrato de arranque HTTP", () => {
  let servidor;
  let baseUrl;

  before(async () => {
    await new Promise((resolve) => {
      servidor = app.listen(0, "127.0.0.1", resolve);
    });
    baseUrl = `http://127.0.0.1:${servidor.address().port}`;
  });

  after(async () => {
    await new Promise((resolve) => servidor.close(resolve));
  });

  test("valida el puerto sin depender de un valor fijo", () => {
    assert.equal(resolverPuerto("5000", { NODE_ENV: "production" }), 5000);
    assert.equal(resolverPuerto(undefined, { NODE_ENV: "development" }), 5000);
    assert.throws(
      () => resolverPuerto(undefined, { NODE_ENV: "production" }),
      (error) => error.codigo === "PORT_NO_DISPONIBLE"
    );
    assert.throws(() => resolverPuerto("invalido"), /PORT invalido/);
  });

  test("un fallo critico cierra el servidor y conserva salida forzada", () => {
    const salida = [];
    const cancelados = [];
    const tokenTimeout = { id: "timeout" };
    const exitCodeAnterior = process.exitCode;

    finalizarProcesoCritico({
      servidor: {
        close(callback) {
          callback();
        },
      },
      salir: (codigo) => salida.push(codigo),
      crearTimeout: (callback, timeoutMs) => {
        assert.equal(timeoutMs, 5000);
        assert.equal(typeof callback, "function");
        return tokenTimeout;
      },
      cancelarTimeout: (token) => cancelados.push(token),
    });

    assert.deepEqual(cancelados, [tokenTimeout]);
    assert.deepEqual(salida, [1]);
    assert.equal(process.exitCode, 1);
    process.exitCode = exitCodeAnterior ?? 0;
  });

  test("health responde 503 JSON durante la inicializacion", async () => {
    estadoArranque.estado = "INICIALIZANDO";
    estadoArranque.listo = false;

    const response = await fetch(`${baseUrl}/api/health`);
    const payload = await response.json();

    assert.equal(response.status, 503);
    assert.equal(payload.ok, false);
    assert.equal(payload.status, "INICIALIZANDO");
  });

  test("login portal responde 503 durante la inicializacion", async () => {
    estadoArranque.estado = "INICIALIZANDO";
    estadoArranque.listo = false;

    const response = await fetch(`${baseUrl}/api/portal/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identificador: "usuario", password: "credencial-prueba" }),
    });
    const payload = await response.json();

    assert.equal(response.status, 503);
    assert.equal(payload.error, "service_starting");
  });

  test("OPTIONS del login portal se resuelve antes del gate", async () => {
    estadoArranque.estado = "INICIALIZANDO";
    estadoArranque.listo = false;

    const response = await fetch(`${baseUrl}/api/portal/auth/login`, {
      method: "OPTIONS",
      headers: {
        Origin: "http://localhost:5173",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type,authorization",
      },
    });

    assert.equal(response.status, 204);
    assert.equal(
      response.headers.get("access-control-allow-origin"),
      "http://localhost:5173"
    );
  });

  test("JSON mal formado responde 400 sin registrar su contenido", async () => {
    estadoArranque.estado = "LISTO";
    estadoArranque.listo = true;
    const marcadorPrivado = "PASSWORD_NO_DEBE_APARECER_EN_LOG";
    const marcadorQuery = "QUERY_NO_DEBE_APARECER_EN_LOG";
    const logs = [];
    const warnOriginal = console.warn;
    console.warn = (...argumentos) => logs.push(argumentos);

    try {
      const response = await fetch(
        `${baseUrl}/api/portal/auth/login?password=${marcadorQuery}`,
        {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: `{"identificador":"usuario","password":"${marcadorPrivado}"`,
        }
      );
      const payload = await response.json();

      assert.equal(response.status, 400);
      assert.deepEqual(payload, { error: "invalid_json" });
      assert.equal(JSON.stringify(logs).includes(marcadorPrivado), false);
      assert.equal(JSON.stringify(logs).includes(marcadorQuery), false);
    } finally {
      console.warn = warnOriginal;
    }
  });

  test("un componente opcional fallido deja health disponible y degradado", async () => {
    estadoArranque.estado = "LISTO";
    estadoArranque.listo = true;
    estadoArranque.componentesOpcionalesFallidos.add("PRUEBA_OPCIONAL");

    const response = await fetch(`${baseUrl}/api/health`);
    const payload = await response.json();

    assert.equal(response.status, 200);
    assert.equal(payload.ok, true);
    assert.equal(payload.degraded, true);

    estadoArranque.componentesOpcionalesFallidos.delete("PRUEBA_OPCIONAL");
  });
});
