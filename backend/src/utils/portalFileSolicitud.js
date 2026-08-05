const SERVICIOS_PORTAL_PERMITIDOS = Object.freeze([
  "Stage 1",
  "Stage 2",
  "Stage 3",
  "DPF/FAP",
  "EGR",
  "SCR/AdBlue",
  "DTC",
  "IMMO",
  "Clonaci\u00f3n ECU",
  "Clonaci\u00f3n TCU",
  "Otro",
]);

const CAMPOS_SOLICITUD_PORTAL = Object.freeze([
  "tipo_servicio",
  "marca_vehiculo",
  "modelo_vehiculo",
  "anio_vehiculo",
  "ecu_info",
  "observaciones_cliente",
]);

const LIMITES_CAMPOS_PORTAL = Object.freeze({
  tipo_servicio: 160,
  marca_vehiculo: 100,
  modelo_vehiculo: 100,
  anio_vehiculo: 20,
  ecu_info: 4000,
  observaciones_cliente: 8000,
});

const CODIGOS_CAMPO_INVALIDO = Object.freeze({
  tipo_servicio: "invalid_service_type",
  marca_vehiculo: "invalid_vehicle_brand",
  modelo_vehiculo: "invalid_vehicle_model",
  anio_vehiculo: "invalid_vehicle_year",
  ecu_info: "invalid_ecu_info",
  observaciones_cliente: "invalid_observations",
});

const limpiarTextoPortal = (valor) => {
  if (valor === null || valor === undefined) return "";
  return String(valor).normalize("NFKC").trim();
};

const claveComparable = (valor) =>
  limpiarTextoPortal(valor).toLocaleLowerCase("es-CL");

const serviciosPorClave = new Map(
  SERVICIOS_PORTAL_PERMITIDOS.map((servicio) => [
    claveComparable(servicio),
    servicio,
  ])
);

const crearResultadoError = (code, message) => ({
  valido: false,
  status: 400,
  code,
  message,
});

const validarSolicitudPortal = (body = {}) => {
  const entrada = body && typeof body === "object" ? body : {};
  const camposDesconocidos = Object.keys(entrada).filter(
    (campo) => !CAMPOS_SOLICITUD_PORTAL.includes(campo)
  );

  if (camposDesconocidos.length > 0) {
    return crearResultadoError(
      "unexpected_fields",
      "La solicitud contiene campos no permitidos."
    );
  }

  const tipoServicioRecibido = limpiarTextoPortal(entrada.tipo_servicio);
  if (!tipoServicioRecibido) {
    return crearResultadoError(
      "missing_service_type",
      "Debes seleccionar un tipo de servicio."
    );
  }

  const tipoServicio = serviciosPorClave.get(
    claveComparable(tipoServicioRecibido)
  );
  if (!tipoServicio) {
    return crearResultadoError(
      "invalid_service_type",
      "El tipo de servicio seleccionado no es v\u00e1lido."
    );
  }

  const marcaVehiculo = limpiarTextoPortal(entrada.marca_vehiculo);
  if (!marcaVehiculo) {
    return crearResultadoError(
      "missing_vehicle_brand",
      "Debes indicar la marca del veh\u00edculo."
    );
  }

  const payload = {
    tipo_servicio: tipoServicio,
    marca_vehiculo: marcaVehiculo,
    modelo_vehiculo: limpiarTextoPortal(entrada.modelo_vehiculo),
    anio_vehiculo: limpiarTextoPortal(entrada.anio_vehiculo),
    ecu_info: limpiarTextoPortal(entrada.ecu_info),
    observaciones_cliente: limpiarTextoPortal(
      entrada.observaciones_cliente
    ),
  };

  for (const [campo, limite] of Object.entries(LIMITES_CAMPOS_PORTAL)) {
    if (payload[campo].length > limite) {
      return crearResultadoError(
        CODIGOS_CAMPO_INVALIDO[campo],
        `El campo ${campo} supera el largo permitido.`
      );
    }
  }

  return {
    valido: true,
    payload,
  };
};

module.exports = {
  CAMPOS_SOLICITUD_PORTAL,
  LIMITES_CAMPOS_PORTAL,
  SERVICIOS_PORTAL_PERMITIDOS,
  limpiarTextoPortal,
  validarSolicitudPortal,
};
