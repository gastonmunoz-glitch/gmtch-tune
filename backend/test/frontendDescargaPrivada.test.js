const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("la descarga privada no hereda el timeout global y conserva sus controles", () => {
  const rutaApi = path.join(
    __dirname,
    "..",
    "..",
    "frontend",
    "src",
    "services",
    "api.js"
  );
  const codigo = fs.readFileSync(rutaApi, "utf8");
  const inicio = codigo.indexOf("export const descargarArchivoAutenticado");
  const fin = codigo.indexOf("\nexport default api", inicio);
  const helper = codigo.slice(inicio, fin);

  assert.match(codigo, /axios\.create\(\{[\s\S]*?timeout:\s*30000/);
  assert.match(
    codigo,
    /config\.headers\.Authorization\s*=\s*`Bearer \$\{token\}`/
  );
  assert.match(helper, /api\.get\(ruta,\s*\{[\s\S]*?responseType:\s*"blob"/);
  assert.match(helper, /timeout:\s*0/);
  assert.match(helper, /signal:\s*opciones\.signal/);
  assert.match(helper, /axios\.isCancel\(error\)|ERR_CANCELED/);
  assert.match(helper, /401:[\s\S]*403:[\s\S]*404:/);
  assert.match(helper, /window\.URL\.createObjectURL\(blob\)/);
  assert.match(
    helper,
    /let enlace;\s*try\s*\{\s*enlace = document\.createElement\("a"\)/
  );
  assert.match(helper, /finally\s*\{[\s\S]*enlace\?\.remove\(\)/);
  assert.match(helper, /window\.URL\.revokeObjectURL\(urlTemporal\)/);
  assert.doesNotMatch(helper, /[?&](?:token|access_token)=/i);
});
