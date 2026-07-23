const { describe, test } = require("node:test");
const assert = require("node:assert/strict");

const {
  generarNombreFisicoPortal,
  obtenerExtensionPermitida,
} = require("../src/utils/portalUploadSeguro");

describe("nombres fisicos de uploads Portal", () => {
  test("dos uploads con igual nombre y tiempo no colisionan entre cuentas", () => {
    const dateNowOriginal = Date.now;
    Date.now = () => 1_750_000_000_000;

    try {
      const primero = generarNombreFisicoPortal({
        cuentaId: "11111111-1111-4111-8111-111111111111",
        nombreOriginal: "lectura original.BIN",
      });
      const segundo = generarNombreFisicoPortal({
        cuentaId: "22222222-2222-4222-8222-222222222222",
        nombreOriginal: "lectura original.BIN",
      });

      assert.notEqual(primero, segundo);
      assert.match(
        primero,
        /^cuenta-[a-f0-9]{16}-[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\.bin$/
      );
      assert.match(
        segundo,
        /^cuenta-[a-f0-9]{16}-[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\.bin$/
      );
      assert.notEqual(primero.slice(0, 23), segundo.slice(0, 23));
      assert.doesNotMatch(primero, /lectura|original/i);
      assert.doesNotMatch(segundo, /lectura|original/i);
    } finally {
      Date.now = dateNowOriginal;
    }
  });

  test("normaliza solo extensiones incluidas en la allowlist", () => {
    assert.equal(obtenerExtensionPermitida("archivo.ORI"), ".ori");
    assert.equal(obtenerExtensionPermitida("archivo.bin.exe"), null);
    assert.equal(obtenerExtensionPermitida("archivo"), null);

    assert.throws(
      () =>
        generarNombreFisicoPortal({
          cuentaId: "11111111-1111-4111-8111-111111111111",
          nombreOriginal: "archivo.exe",
        }),
      (error) => error.code === "EXTENSION_ARCHIVO_NO_PERMITIDA"
    );
  });

  test("falla cerrado cuando no hay cuenta para el prefijo", () => {
    assert.throws(
      () =>
        generarNombreFisicoPortal({
          cuentaId: null,
          nombreOriginal: "archivo.bin",
        }),
      (error) => error.code === "CUENTA_PORTAL_NO_DISPONIBLE"
    );
  });
});
