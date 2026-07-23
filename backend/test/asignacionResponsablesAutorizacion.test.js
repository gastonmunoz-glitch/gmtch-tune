const { describe, test } = require("node:test");
const assert = require("node:assert/strict");

const usuarioActivo = {
  id: "usuario-destino",
  empresaId: "empresa-a",
  username: "destino",
  nombre: "Usuario Destino",
  rol: "TUNER",
  activo: true,
};

const consultasUsuario = [];
const Usuario = {
  async findOne(opciones = {}) {
    consultasUsuario.push(opciones);
    const where = opciones.where || {};

    if (
      where.id === usuarioActivo.id &&
      where.empresaId === usuarioActivo.empresaId &&
      where.activo !== false
    ) {
      return usuarioActivo;
    }

    if (
      where.id === "usuario-inactivo" &&
      where.empresaId === "empresa-a" &&
      where.activo === undefined
    ) {
      return {
        ...usuarioActivo,
        id: "usuario-inactivo",
        activo: false,
      };
    }

    return null;
  },
};

const rutaDatabase = require.resolve("../src/config/database");
const rutaModelos = require.resolve("../src/models");
const rutaNotificaciones = require.resolve(
  "../src/controllers/notificacionController"
);
const rutaGuardia = require.resolve("../src/services/guardiaOperativaService");

require.cache[rutaDatabase] = {
  id: rutaDatabase,
  filename: rutaDatabase,
  loaded: true,
  exports: {},
};
require.cache[rutaModelos] = {
  id: rutaModelos,
  filename: rutaModelos,
  loaded: true,
  exports: {
    ArchivoECU: {},
    Cliente: {},
    Diagnostico: {},
    FotoVehiculo: {},
    MaterialRecuperado: {},
    OrdenEventoOperativo: {},
    OrdenServicioItem: {},
    OrdenTrabajo: {},
    Usuario,
    Vehiculo: {},
  },
};
require.cache[rutaNotificaciones] = {
  id: rutaNotificaciones,
  filename: rutaNotificaciones,
  loaded: true,
  exports: { crearNotificacionesInternas: async () => {} },
};
require.cache[rutaGuardia] = {
  id: rutaGuardia,
  filename: rutaGuardia,
  loaded: true,
  exports: {
    verificarGuardiaOperativaUsuario: async () => ({
      bloqueado: false,
      pendientes_criticos: [],
    }),
  },
};

const ordenController = require("../src/controllers/ordenTrabajoController");
const archivoController = require("../src/controllers/archivoECUController");
const {
  crearArchivoPrivadoController,
} = require("../src/controllers/archivoPrivadoController");

const pruebasOrden = ordenController.__pruebasAutorizacionAsignaciones;
const pruebasArchivo = archivoController.__pruebasAutorizacionAsignaciones;

const reqConRol = (rol) => ({
  auth: {
    empresaId: "empresa-a",
    rol,
    usuarioId: "usuario-actor",
  },
  usuario: {
    id: "usuario-actor",
    empresaId: "empresa-a",
    username: "actor",
    nombre: "Usuario Actor",
    rol,
  },
});

const ordenAsignada = {
  recepcionado_por_id: "recepcion",
  recepcionado_por: "recepcion",
  diagnostico_asignado_a_id: null,
  diagnostico_asignado_a: "",
  operador_ecu_asignado_a_id: "operador-original",
  operador_ecu_asignado_a: "operador-original",
  mecanico_asignado_a_id: null,
  mecanico_asignado_a: "",
  supervisor_asignado_a_id: null,
  supervisor_asignado_a: "",
};

const archivoAsignado = {
  tuner_asignado_a_id: "tuner-original",
  tuner_asignado_a: "tuner-original",
  operador_ecu_asignado_a_id: null,
  operador_ecu_asignado_a: "",
  slave_asignado_a_id: null,
  slave_asignado_a: "",
};

const configuracionesArchivo = pruebasArchivo.RESPONSABLES_ARCHIVO_CONFIG;

const crearRespuesta = () => ({
  statusCode: 200,
  body: undefined,
  headersSent: false,
  writableEnded: false,
  status(codigo) {
    this.statusCode = codigo;
    return this;
  },
  json(payload) {
    this.body = payload;
    this.headersSent = true;
    this.writableEnded = true;
    return this;
  },
  end() {
    this.writableEnded = true;
  },
});

const crearDescargaNoAsignada = () => {
  const entregas = [];
  const modelos = {
    ArchivoECU: {
      async findOne({ where }) {
        return where.id === 10 && where.empresaId === "empresa-a"
          ? {
              id: 10,
              empresaId: "empresa-a",
              ordenId: 20,
              archivo_original: "/uploads/ecu/original.bin",
              tuner_asignado_a_id: "otro-tuner",
              operador_ecu_asignado_a_id: "otro-operador",
              slave_asignado_a_id: null,
            }
          : null;
      },
    },
    OrdenTrabajo: {
      async findOne({ where }) {
        return where.id === 20 && where.empresaId === "empresa-a"
          ? {
              id: 20,
              empresaId: "empresa-a",
              vehiculoId: 30,
              operador_ecu_asignado_a_id: "otro-operador",
            }
          : null;
      },
    },
    Vehiculo: {
      async findOne({ where }) {
        return where.id === 30 && where.empresaId === "empresa-a"
          ? { id: 30, empresaId: "empresa-a", clienteId: 40 }
          : null;
      },
    },
    Cliente: {
      async findOne({ where }) {
        return where.id === 40 && where.empresaId === "empresa-a"
          ? { id: 40, empresaId: "empresa-a" }
          : null;
      },
    },
    ComprobantePago: {},
    Diagnostico: {},
    FotoVehiculo: {},
  };
  const controladores = crearArchivoPrivadoController({
    modelos,
    entregar: async (_res, opciones) => {
      entregas.push(opciones);
    },
  });

  return { controladores, entregas };
};

describe("autorizacion de asignaciones operativas", () => {
  test("roles operativos no pueden autoasignarse un File Service", () => {
    for (const rol of [
      "TUNER",
      "OPERADOR_ECU",
      "MECANICO",
      "SLAVE",
      "OPERADOR_SCANNER",
      "RECEPCION",
    ]) {
      assert.throws(
        () =>
          pruebasArchivo.validarPermisoCambioAsignacionesArchivo({
            req: reqConRol(rol),
            body: {
              tuner_asignado_a_id: "usuario-actor",
              tuner_asignado_a: "usuario-actor",
            },
            archivo: archivoAsignado,
            configuraciones: configuracionesArchivo,
          }),
        (error) =>
          error.statusCode === 403 &&
          error.codigo === "ASIGNACION_RESPONSABLE_NO_AUTORIZADA" &&
          error.campos.includes("tuner_asignado_a_id")
      );
    }
  });

  test("OPERADOR_ECU no puede autoasignarse una orden", () => {
    assert.throws(
      () =>
        pruebasOrden.validarPermisoCambioAsignacionesOrden({
          req: reqConRol("OPERADOR_ECU"),
          body: {
            operador_ecu_asignado_a_id: "usuario-actor",
            operador_ecu_asignado_a: "usuario-actor",
          },
          orden: ordenAsignada,
        }),
      (error) =>
        error.statusCode === 403 &&
        error.codigo === "ASIGNACION_RESPONSABLE_NO_AUTORIZADA" &&
        error.campos.includes("operador_ecu_asignado_a_id")
    );
  });

  test("un rol operativo tampoco puede fijar responsables durante la creacion", () => {
    assert.throws(
      () =>
        pruebasArchivo.validarPermisoCambioAsignacionesArchivo({
          req: reqConRol("TUNER"),
          body: { tuner_asignado_a_id: "usuario-actor" },
          archivo: {},
        }),
      (error) =>
        error.statusCode === 403 &&
        error.codigo === "ASIGNACION_RESPONSABLE_NO_AUTORIZADA"
    );

    assert.throws(
      () =>
        pruebasOrden.validarPermisoCambioAsignacionesOrden({
          req: reqConRol("OPERADOR_ECU"),
          body: { responsable_tecnico_id: "usuario-actor" },
          orden: {},
          configuraciones: pruebasOrden.RESPONSABLES_CREACION_ORDEN_CONFIG,
        }),
      (error) =>
        error.statusCode === 403 &&
        error.codigo === "ASIGNACION_RESPONSABLE_NO_AUTORIZADA" &&
        error.campos.includes("responsable_tecnico_id")
    );
  });

  test("RECEPCION queda fail-closed al intentar asignar responsables de Orden", () => {
    assert.throws(
      () =>
        pruebasOrden.validarPermisoCambioAsignacionesOrden({
          req: reqConRol("RECEPCION"),
          body: { responsable_tecnico_id: usuarioActivo.id },
          orden: {},
          configuraciones: pruebasOrden.RESPONSABLES_CREACION_ORDEN_CONFIG,
        }),
      (error) =>
        error.statusCode === 403 &&
        error.codigo === "ASIGNACION_RESPONSABLE_NO_AUTORIZADA"
    );

    assert.throws(
      () =>
        pruebasOrden.validarPermisoCambioAsignacionesOrden({
          req: reqConRol("RECEPCION"),
          body: { responsable_id: usuarioActivo.id },
          orden: {},
          configuraciones: pruebasOrden.RESPONSABLE_ITEM_CONFIG,
        }),
      (error) =>
        error.statusCode === 403 &&
        error.codigo === "ASIGNACION_RESPONSABLE_NO_AUTORIZADA"
    );
  });

  test("jefatura puede cambiar asignaciones y el destino se valida en la misma empresa", async () => {
    for (const rol of ["OWNER", "ADMIN", "SUPERVISOR"]) {
      const campos = pruebasOrden.validarPermisoCambioAsignacionesOrden({
        req: reqConRol(rol),
        body: {
          operador_ecu_asignado_a_id: usuarioActivo.id,
          operador_ecu_asignado_a: usuarioActivo.username,
        },
        orden: ordenAsignada,
      });

      assert.deepEqual(campos, ["operador_ecu_asignado_a_id"]);

      const camposArchivo =
        pruebasArchivo.validarPermisoCambioAsignacionesArchivo({
          req: reqConRol(rol),
          body: {
            tuner_asignado_a_id: usuarioActivo.id,
            tuner_asignado_a: usuarioActivo.username,
          },
          archivo: archivoAsignado,
          configuraciones: configuracionesArchivo,
        });

      assert.deepEqual(camposArchivo, ["tuner_asignado_a_id"]);

      const camposCreacionOrden =
        pruebasOrden.validarPermisoCambioAsignacionesOrden({
          req: reqConRol(rol),
          body: { responsable_tecnico_id: usuarioActivo.id },
          orden: {},
          configuraciones: pruebasOrden.RESPONSABLES_CREACION_ORDEN_CONFIG,
        });
      const camposCreacionArchivo =
        pruebasArchivo.validarPermisoCambioAsignacionesArchivo({
          req: reqConRol(rol),
          body: { tuner_asignado_a_id: usuarioActivo.id },
          archivo: {},
        });

      assert.deepEqual(camposCreacionOrden, ["responsable_tecnico_id"]);
      assert.deepEqual(camposCreacionArchivo, ["tuner_asignado_a_id"]);
    }

    consultasUsuario.length = 0;
    const destino = await pruebasOrden.buscarUsuarioActivoPorId(
      usuarioActivo.id,
      "empresa-a"
    );

    assert.equal(destino.id, usuarioActivo.id);
    assert.equal(consultasUsuario.length, 1);
    assert.deepEqual(consultasUsuario[0].where, {
      id: usuarioActivo.id,
      activo: true,
      empresaId: "empresa-a",
    });
  });

  test("un destino de otra empresa o inactivo se rechaza", async () => {
    await assert.rejects(
      pruebasOrden.buscarUsuarioActivoPorId("usuario-otra-empresa", "empresa-a"),
      (error) =>
        error.statusCode === 400 && error.codigo === "RESPONSABLE_INVALIDO"
    );

    await assert.rejects(
      pruebasArchivo.buscarUsuarioActivoPorId("usuario-inactivo", "empresa-a"),
      (error) =>
        error.statusCode === 400 && error.codigo === "RESPONSABLE_INVALIDO"
    );
  });

  test("un responsable obligatorio ausente responde RESPONSABLE_REQUERIDO", async () => {
    await assert.rejects(
      pruebasOrden.resolverResponsableDesdeBody(
        {},
        "responsable_id",
        "responsable",
        { obligatorio: true, empresaId: "empresa-a" }
      ),
      (error) =>
        error.statusCode === 400 &&
        error.codigo === "RESPONSABLE_REQUERIDO"
    );
  });

  test("MECANICO registra material a su nombre y no puede elegir responsable", async () => {
    const req = reqConRol("MECANICO");
    const automatico =
      await pruebasOrden.resolverResponsableMaterialDesdeBody({
        req,
        body: {},
        empresaId: "empresa-a",
      });

    assert.deepEqual(
      { id: automatico.id, texto: automatico.texto },
      { id: "usuario-actor", texto: "actor" }
    );

    await assert.rejects(
      pruebasOrden.resolverResponsableMaterialDesdeBody({
        req,
        body: { responsable_id: usuarioActivo.id },
        empresaId: "empresa-a",
      }),
      (error) =>
        error.statusCode === 403 &&
        error.codigo === "ASIGNACION_RESPONSABLE_NO_AUTORIZADA"
    );
    await assert.rejects(
      pruebasOrden.resolverResponsableMaterialDesdeBody({
        req,
        body: { responsable: "otro" },
        empresaId: "empresa-a",
      }),
      (error) =>
        error.statusCode === 403 &&
        error.codigo === "ASIGNACION_RESPONSABLE_NO_AUTORIZADA"
    );
    await assert.rejects(
      pruebasOrden.resolverResponsableMaterialDesdeBody({
        req,
        body: { responsable_id: "" },
        empresaId: "empresa-a",
      }),
      (error) =>
        error.statusCode === 403 &&
        error.codigo === "ASIGNACION_RESPONSABLE_NO_AUTORIZADA"
    );
  });

  test("jefatura solo elige responsable de material activo y same-tenant", async () => {
    const req = reqConRol("SUPERVISOR");
    const responsable =
      await pruebasOrden.resolverResponsableMaterialDesdeBody({
        req,
        body: {
          responsable_id: usuarioActivo.id,
          responsable: usuarioActivo.username,
        },
        empresaId: "empresa-a",
      });

    assert.equal(responsable.id, usuarioActivo.id);

    await assert.rejects(
      pruebasOrden.resolverResponsableMaterialDesdeBody({
        req,
        body: { responsable_id: "usuario-otra-empresa" },
        empresaId: "empresa-a",
      }),
      (error) =>
        error.statusCode === 400 && error.codigo === "RESPONSABLE_INVALIDO"
    );
    await assert.rejects(
      pruebasOrden.resolverResponsableMaterialDesdeBody({
        req,
        body: { responsable_id: "usuario-inactivo" },
        empresaId: "empresa-a",
      }),
      (error) =>
        error.statusCode === 400 && error.codigo === "RESPONSABLE_INVALIDO"
    );
  });

  test("reenviar una asignacion sin cambiarla no bloquea un update operativo", () => {
    const camposOrden =
      pruebasOrden.validarPermisoCambioAsignacionesOrden({
        req: reqConRol("MECANICO"),
        body: {
          operador_ecu_asignado_a_id: "operador-original",
          operador_ecu_asignado_a: "operador-original",
        },
        orden: ordenAsignada,
      });
    const camposArchivo =
      pruebasArchivo.validarPermisoCambioAsignacionesArchivo({
        req: reqConRol("SLAVE"),
        body: {
          tuner_asignado_a_id: "tuner-original",
          tuner_asignado_a: "tuner-original",
        },
        archivo: archivoAsignado,
        configuraciones: configuracionesArchivo,
      });

    assert.deepEqual(camposOrden, []);
    assert.deepEqual(camposArchivo, []);
  });

  test("tras rechazar la autoasignacion, TUNER y OPERADOR_ECU siguen sin poder descargar", async () => {
    for (const rol of ["TUNER", "OPERADOR_ECU"]) {
      const campoId =
        rol === "TUNER"
          ? "tuner_asignado_a_id"
          : "operador_ecu_asignado_a_id";

      assert.throws(
        () =>
          pruebasArchivo.validarPermisoCambioAsignacionesArchivo({
            req: reqConRol(rol),
            body: { [campoId]: "usuario-actor" },
            archivo: archivoAsignado,
          }),
        (error) =>
          error.statusCode === 403 &&
          error.codigo === "ASIGNACION_RESPONSABLE_NO_AUTORIZADA"
      );

      const escenario = crearDescargaNoAsignada();
      const res = crearRespuesta();
      await escenario.controladores.descargarArchivoEcu(
        {
          auth: {
            empresaId: "empresa-a",
            rol,
            usuarioId: "usuario-actor",
          },
          usuario: { id: "usuario-actor", rol },
          params: { id: "10", tipo: "original" },
          body: {},
          query: {},
        },
        res
      );

      assert.equal(res.statusCode, 403);
      assert.equal(res.body.codigo, "DESCARGA_NO_AUTORIZADA");
      assert.equal(escenario.entregas.length, 0);
    }
  });
});
