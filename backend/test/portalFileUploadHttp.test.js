const { after, before, describe, test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");

process.env.NODE_ENV = "test";
process.env.PORTAL_UPLOAD_MAX_MB = "0.001";

const uploadsDir = fs.mkdtempSync(
  path.join(os.tmpdir(), "gmtch-portal-upload-test-")
);
process.env.PORTAL_UPLOAD_TEST_DIR = uploadsDir;

let payloadCreado = null;
let archivoNuevaLectura = null;
const logs = [];
const trazabilidad = [];
const consoleInfoOriginal = console.info;
const consoleWarnOriginal = console.warn;

const simularModulo = (ruta, exports) => {
  require.cache[ruta] = {
    id: ruta,
    filename: ruta,
    loaded: true,
    exports,
  };
};

const rutaDatabase = require.resolve("../src/config/database");
const rutaModelos = require.resolve("../src/models");
const rutaPortalAuthController = require.resolve(
  "../src/controllers/portalAuthController"
);
const rutaNotificacionController = require.resolve(
  "../src/controllers/notificacionController"
);
const rutaPortalNotificacionService = require.resolve(
  "../src/services/portalNotificacionService"
);

simularModulo(rutaDatabase, {
  query: async () => [],
});
simularModulo(rutaModelos, {
  PortalCuenta: {},
  PortalCreditoMovimiento: {},
  PortalFileService: {
    create: async (payload) => {
      payloadCreado = payload;
      return {
        id: "11111111-1111-4111-8111-111111111111",
        creditos_consumidos: false,
        descargas_count: 0,
        correccion_solicitada: false,
        requiere_nueva_lectura: false,
        ...payload,
      };
    },
    findOne: async () => archivoNuevaLectura,
  },
});
simularModulo(rutaPortalAuthController, {
  registrarEventoPortal: async () => trazabilidad.push("auditoria"),
});
simularModulo(rutaNotificacionController, {
  crearNotificacionesInternas: async () =>
    trazabilidad.push("notificacion_interna"),
});
simularModulo(rutaPortalNotificacionService, {
  notificarN8nPortal: async () => {
    trazabilidad.push("n8n");
    return { enviado: false };
  },
});

const portalFileRoutes = require("../src/routes/portalFileRoutes");

const app = express();
app.use((req, _res, next) => {
  req.portal = {
    cuenta: {
      id: "22222222-2222-4222-8222-222222222222",
      saldo_creditos: 5,
    },
    usuario: {
      id: "33333333-3333-4333-8333-333333333333",
      email: "portal-test@example.invalid",
    },
  };
  next();
});
app.use("/api/portal/files", portalFileRoutes);

let servidor;
let origen;

const formularioBase = ({
  campoArchivo = "archivo",
  nombreArchivo = "lectura.bin",
  contenido = "ECU",
  tipoServicio = "Stage 1",
  marcaVehiculo = "BMW",
  observaciones = "OBSERVACION_SUPER_SECRETA",
} = {}) => {
  const formData = new FormData();
  if (campoArchivo) {
    formData.append(
      campoArchivo,
      new Blob([contenido], { type: "application/octet-stream" }),
      nombreArchivo
    );
  }
  formData.append("tipo_servicio", tipoServicio);
  formData.append("marca_vehiculo", marcaVehiculo);
  formData.append("modelo_vehiculo", "Serie 3");
  formData.append("anio_vehiculo", "2018");
  formData.append("ecu_info", "Bosch");
  formData.append("observaciones_cliente", observaciones);
  return formData;
};

const leerJson = async (response) => {
  assert.match(
    response.headers.get("content-type") || "",
    /^application\/json\b/i
  );
  return response.json();
};

const archivosTemporales = () => fs.readdirSync(uploadsDir).sort();

before(async () => {
  console.info = (...items) => logs.push(["info", ...items]);
  console.warn = (...items) => logs.push(["warn", ...items]);

  await new Promise((resolve, reject) => {
    servidor = app.listen(0, "127.0.0.1", resolve);
    servidor.once("error", reject);
  });
  origen = `http://127.0.0.1:${servidor.address().port}`;
});

after(async () => {
  console.info = consoleInfoOriginal;
  console.warn = consoleWarnOriginal;

  if (servidor) {
    await new Promise((resolve, reject) =>
      servidor.close((error) => (error ? reject(error) : resolve()))
    );
  }

  const raizTemporal = path.resolve(os.tmpdir());
  const rutaPruebas = path.resolve(uploadsDir);
  assert.equal(rutaPruebas.startsWith(raizTemporal), true);
  fs.rmSync(rutaPruebas, { recursive: true, force: true });
});

describe("POST /api/portal/files", { concurrency: false }, () => {
  test("recibe multipart real con el campo archivo y estampa creditos en servidor", async () => {
    payloadCreado = null;
    trazabilidad.length = 0;
    const response = await fetch(`${origen}/api/portal/files`, {
      method: "POST",
      body: formularioBase({ nombreArchivo: "archivo-cliente.bin" }),
    });
    const payload = await leerJson(response);

    assert.equal(response.status, 201);
    assert.equal(payload.mensaje, "Archivo recibido correctamente");
    assert.equal(payloadCreado.tipo_servicio, "Stage 1");
    assert.equal(payloadCreado.marca_vehiculo, "BMW");
    assert.equal(payloadCreado.creditos_requeridos, 1);
    assert.equal(path.dirname(payloadCreado.archivo_original), uploadsDir);
    assert.deepEqual(trazabilidad.sort(), [
      "auditoria",
      "n8n",
      "notificacion_interna",
    ]);

    fs.unlinkSync(payloadCreado.archivo_original);
    assert.deepEqual(archivosTemporales(), []);

    const textoLogs = JSON.stringify(logs);
    assert.doesNotMatch(textoLogs, /OBSERVACION_SUPER_SECRETA/);
    assert.doesNotMatch(textoLogs, /archivo-cliente\.bin/);
    assert.doesNotMatch(textoLogs, /portal-test@example\.invalid/);
    assert.match(textoLogs, /PORTAL_FILE_UPLOAD_RECEIVED/);
    assert.match(textoLogs, /tipo_servicio/);
  });

  test("sin archivo devuelve missing_file", async () => {
    const response = await fetch(`${origen}/api/portal/files`, {
      method: "POST",
      body: formularioBase({ campoArchivo: null }),
    });
    const payload = await leerJson(response);

    assert.equal(response.status, 400);
    assert.equal(payload.error, "missing_file");
    assert.equal(typeof payload.message, "string");
  });

  test("servicio invalido y marca faltante devuelven codigos estables y limpian el archivo", async () => {
    const servicioResponse = await fetch(`${origen}/api/portal/files`, {
      method: "POST",
      body: formularioBase({ tipoServicio: "Servicio inventado" }),
    });
    const servicioPayload = await leerJson(servicioResponse);
    assert.equal(servicioResponse.status, 400);
    assert.equal(servicioPayload.error, "invalid_service_type");
    assert.deepEqual(archivosTemporales(), []);

    const marcaResponse = await fetch(`${origen}/api/portal/files`, {
      method: "POST",
      body: formularioBase({ marcaVehiculo: "   " }),
    });
    const marcaPayload = await leerJson(marcaResponse);
    assert.equal(marcaResponse.status, 400);
    assert.equal(marcaPayload.error, "missing_vehicle_brand");
    assert.deepEqual(archivosTemporales(), []);
  });

  test("clasifica campo y extension de archivo invalidos", async () => {
    const campoResponse = await fetch(`${origen}/api/portal/files`, {
      method: "POST",
      body: formularioBase({ campoArchivo: "file" }),
    });
    const campoPayload = await leerJson(campoResponse);
    assert.equal(campoResponse.status, 400);
    assert.equal(campoPayload.error, "invalid_file_field");

    const extensionResponse = await fetch(`${origen}/api/portal/files`, {
      method: "POST",
      body: formularioBase({ nombreArchivo: "lectura.exe" }),
    });
    const extensionPayload = await leerJson(extensionResponse);
    assert.equal(extensionResponse.status, 400);
    assert.equal(extensionPayload.error, "invalid_file_type");
    assert.deepEqual(archivosTemporales(), []);
  });

  test("archivo grande devuelve 413 y multipart sin boundary devuelve JSON", async () => {
    assert.equal(
      portalFileRoutes.PORTAL_UPLOAD_MAX_BYTES,
      Math.floor(0.001 * 1024 * 1024)
    );
    const grandeResponse = await fetch(`${origen}/api/portal/files`, {
      method: "POST",
      body: formularioBase({ contenido: Buffer.alloc(2048, "X") }),
    });
    const grandePayload = await leerJson(grandeResponse);
    if (
      grandeResponse.status === 201 &&
      payloadCreado?.archivo_original &&
      fs.existsSync(payloadCreado.archivo_original)
    ) {
      fs.unlinkSync(payloadCreado.archivo_original);
    }
    assert.equal(grandeResponse.status, 413);
    assert.equal(grandePayload.error, "file_too_large");
    assert.equal(grandePayload.max_mb, 0.001);
    assert.deepEqual(archivosTemporales(), []);

    const multipartResponse = await fetch(`${origen}/api/portal/files`, {
      method: "POST",
      headers: {
        "content-type": "multipart/form-data",
      },
      body: "sin-boundary",
    });
    const multipartPayload = await leerJson(multipartResponse);
    assert.equal(multipartResponse.status, 400);
    assert.equal(multipartPayload.error, "invalid_multipart");
  });

  test("rechaza creditos_requeridos y otros campos controlados por el cliente", async () => {
    const formData = formularioBase();
    formData.append("creditos_requeridos", "0");

    const response = await fetch(`${origen}/api/portal/files`, {
      method: "POST",
      body: formData,
    });
    const payload = await leerJson(response);

    assert.equal(response.status, 400);
    assert.equal(payload.error, "unexpected_fields");
    assert.deepEqual(archivosTemporales(), []);
  });

  test("nueva lectura rechazada no deja archivos huerfanos", async () => {
    const nuevaLectura = () => {
      const formData = new FormData();
      formData.append(
        "archivo",
        new Blob(["NUEVA"], { type: "application/octet-stream" }),
        "nueva-lectura.bin"
      );
      return formData;
    };

    archivoNuevaLectura = null;
    const inexistenteResponse = await fetch(
      `${origen}/api/portal/files/no-existe/nueva-lectura`,
      {
        method: "POST",
        body: nuevaLectura(),
      }
    );
    const inexistentePayload = await leerJson(inexistenteResponse);
    assert.equal(inexistenteResponse.status, 404);
    assert.equal(inexistentePayload.error, "file_not_found");
    assert.deepEqual(archivosTemporales(), []);

    archivoNuevaLectura = { estado: "RECIBIDO" };
    const estadoResponse = await fetch(
      `${origen}/api/portal/files/existente/nueva-lectura`,
      {
        method: "POST",
        body: nuevaLectura(),
      }
    );
    const estadoPayload = await leerJson(estadoResponse);
    assert.equal(estadoResponse.status, 400);
    assert.equal(estadoPayload.error, "new_reading_not_requested");
    assert.deepEqual(archivosTemporales(), []);
  });
});
