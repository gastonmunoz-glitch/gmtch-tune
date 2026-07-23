const { after, before, describe, test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const express = require("express");

process.env.NODE_ENV = "test";

const rutaModelos = require.resolve("../src/models");
const rutaEmpresaService = require.resolve("../src/services/empresaCuentaService");
require.cache[rutaModelos] = {
  id: rutaModelos,
  filename: rutaModelos,
  loaded: true,
  exports: { Usuario: {}, EmpresaCuenta: {} },
};
require.cache[rutaEmpresaService] = {
  id: rutaEmpresaService,
  filename: rutaEmpresaService,
  loaded: true,
  exports: { asegurarEmpresaPrincipalGmtch: async () => null },
};

const { autenticar } = require("../src/middleware/authMiddleware");
const {
  bloquearUploadsPublicos,
} = require("../src/middleware/bloquearUploadsPublicos");

const rutaMulter = require.resolve("multer");
const multerReal = require(rutaMulter);
const multerSimulado = () => ({
  single: () => (_req, _res, next) => next(),
});
multerSimulado.diskStorage = (configuracion) => configuracion;

require.cache[rutaMulter].exports = multerSimulado;
let fileRoutes;
try {
  fileRoutes = require("../src/routes/fileRoutes");
} finally {
  require.cache[rutaMulter].exports = multerReal;
}

const capaLegacyPosterior = fileRoutes.stack.find(
  (capa) =>
    capa.route?.path === "/upload-ecu" &&
    capa.route.methods.post &&
    !capa.route.methods._all
);
assert.ok(capaLegacyPosterior, "debe existir el handler POST legacy posterior");

const handlerLegacyPosterior =
  capaLegacyPosterior.route.stack[capaLegacyPosterior.route.stack.length - 1];
const handleLegacyOriginal = handlerLegacyPosterior.handle;
let handlerLegacyPosteriorEjecutado = false;

handlerLegacyPosterior.handle = (_req, res) => {
  handlerLegacyPosteriorEjecutado = true;
  return res.status(500).json({ error: "HANDLER_LEGACY_EJECUTADO" });
};

const app = express();
app.use(bloquearUploadsPublicos);
app.get(
  "/api/archivos-ecu/:id/descargar/:tipo",
  autenticar,
  (_req, res) => res.sendStatus(204)
);
app.use("/api/files", fileRoutes);
app.use((_req, res) => res.status(404).json({ error: "Ruta no encontrada" }));

let servidor;
let origen;

before(async () => {
  await new Promise((resolve, reject) => {
    servidor = app.listen(0, "127.0.0.1", resolve);
    servidor.once("error", reject);
  });
  const direccion = servidor.address();
  origen = `http://127.0.0.1:${direccion.port}`;
});

after(async () => {
  handlerLegacyPosterior.handle = handleLegacyOriginal;
  if (!servidor) return;
  await new Promise((resolve, reject) =>
    servidor.close((error) => (error ? reject(error) : resolve()))
  );
});

describe("limite HTTP de archivos privados", () => {
  test("la antigua ruta publica /uploads ya no entrega archivos", async () => {
    const response = await fetch(`${origen}/uploads/ecu/no-debe-ser-publico.bin`);

    assert.equal(response.status, 404);
    assert.equal(response.headers.get("content-disposition"), null);

    const mixedCase = await fetch(`${origen}/UPLOADS/ecu/no-publico.bin`);
    assert.equal(mixedCase.status, 404);
  });

  test("un endpoint privado sin autenticacion responde 401", async () => {
    const response = await fetch(
      `${origen}/api/archivos-ecu/1/descargar/original`
    );

    assert.equal(response.status, 401);
  });

  test("la carga ECU legacy responde 410 sin ejecutar el handler posterior", async () => {
    handlerLegacyPosteriorEjecutado = false;

    const response = await fetch(`${origen}/api/files/upload-ecu`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({ marca: "Prueba" }),
    });
    const payload = await response.json();

    assert.equal(response.status, 410);
    assert.equal(payload.error, "FLUJO_ARCHIVO_LEGACY_DESHABILITADO");
    assert.equal(handlerLegacyPosteriorEjecutado, false);
  });

  test("server.js monta el bloqueo y no publica express.static en /uploads", () => {
    const codigo = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");

    assert.match(codigo, /app\.use\(bloquearUploadsPublicos\)/);
    assert.doesNotMatch(
      codigo,
      /app\.use\(\s*["']\/uploads["'][\s\S]{0,160}express\.static/
    );
  });
});
