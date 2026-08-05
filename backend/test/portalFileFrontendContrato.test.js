const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const leerFrontend = (ruta) =>
  fs.readFileSync(
    path.join(__dirname, "..", "..", "frontend", "src", ruta),
    "utf8"
  );

test("el portal envia FormData sin fijar Content-Type multipart", () => {
  const pagina = leerFrontend("pages/PortalNuevoArchivoPage.jsx");
  const api = leerFrontend("services/portalApi.js");

  assert.match(pagina, /const formData = new FormData\(\)/);
  assert.match(pagina, /formData\.append\("archivo", archivo\)/);
  for (const campo of [
    "tipo_servicio",
    "marca_vehiculo",
    "modelo_vehiculo",
    "anio_vehiculo",
    "ecu_info",
    "observaciones_cliente",
  ]) {
    assert.match(pagina, new RegExp(`${campo}:\\s*""`));
  }

  assert.match(api, /const esFormData = body instanceof FormData/);
  assert.match(api, /if \(body && !esFormData\)/);
  assert.doesNotMatch(api, /["']Content-Type["']\s*:\s*["']multipart\/form-data/i);
});

test("el frontend muestra message y conserva error como codigo", () => {
  const api = leerFrontend("services/portalApi.js");
  const pagina = leerFrontend("pages/PortalNuevoArchivoPage.jsx");

  assert.match(
    api,
    /message:\s*\n?\s*data\?\.message\s*\|\|\s*\n?\s*data\?\.mensaje/
  );
  assert.match(api, /error\.code = detalle\.code/);
  assert.match(api, /error\.payload = detalle\.payload/);
  assert.match(pagina, /setError\(err\.message \|\|/);
  assert.doesNotMatch(pagina, /dangerouslySetInnerHTML/);
});
