const { describe, test } = require("node:test");
const assert = require("node:assert/strict");

const {
  CAMPOS_SOLICITUD_PORTAL,
  SERVICIOS_PORTAL_PERMITIDOS,
  validarSolicitudPortal,
} = require("../src/utils/portalFileSolicitud");

const payloadValido = (overrides = {}) => ({
  tipo_servicio: "Stage 1",
  marca_vehiculo: "BMW",
  modelo_vehiculo: "Serie 3",
  anio_vehiculo: "2018",
  ecu_info: "Bosch EDC17",
  observaciones_cliente: "Prueba",
  ...overrides,
});

describe("validarSolicitudPortal", () => {
  test("acepta todos los servicios publicados por el formulario", () => {
    for (const servicio of SERVICIOS_PORTAL_PERMITIDOS) {
      const resultado = validarSolicitudPortal(
        payloadValido({ tipo_servicio: servicio })
      );
      assert.equal(resultado.valido, true, servicio);
      assert.equal(resultado.payload.tipo_servicio, servicio);
    }
  });

  test("normaliza espacios, mayusculas y Unicode sin cambiar el valor canonico", () => {
    const resultado = validarSolicitudPortal(
      payloadValido({
        tipo_servicio: "  clonacio\u0301n ecu  ",
        marca_vehiculo: "  BMW  ",
      })
    );

    assert.equal(resultado.valido, true);
    assert.equal(resultado.payload.tipo_servicio, "Clonaci\u00f3n ECU");
    assert.equal(resultado.payload.marca_vehiculo, "BMW");
  });

  test("clasifica servicio y marca faltantes o invalidos", () => {
    assert.equal(
      validarSolicitudPortal(payloadValido({ tipo_servicio: "" })).code,
      "missing_service_type"
    );
    assert.equal(
      validarSolicitudPortal(
        payloadValido({ tipo_servicio: "Servicio inventado" })
      ).code,
      "invalid_service_type"
    );
    assert.equal(
      validarSolicitudPortal(payloadValido({ marca_vehiculo: " " })).code,
      "missing_vehicle_brand"
    );
  });

  test("rechaza campos inesperados y protege creditos", () => {
    assert.deepEqual(CAMPOS_SOLICITUD_PORTAL, [
      "tipo_servicio",
      "marca_vehiculo",
      "modelo_vehiculo",
      "anio_vehiculo",
      "ecu_info",
      "observaciones_cliente",
    ]);

    const resultado = validarSolicitudPortal(
      payloadValido({ creditos_requeridos: "0" })
    );
    assert.equal(resultado.valido, false);
    assert.equal(resultado.code, "unexpected_fields");
  });
});
