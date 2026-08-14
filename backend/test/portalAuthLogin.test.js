const assert = require("node:assert/strict");
const { after, before, beforeEach, describe, test } = require("node:test");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

process.env.NODE_ENV = "test";

const {
  PortalAuditoriaEvento,
  PortalCuenta,
  PortalUsuario,
} = require("../src/models");
const { PORTAL_JWT_SECRET } = require("../src/middleware/portalAuthMiddleware");
const { loginPortal } = require("../src/controllers/portalAuthController");

const passwordValida = "credencial-prueba-valida";
const passwordHash = bcrypt.hashSync(passwordValida, 4);

const crearUsuario = (overrides = {}) => ({
  id: "usuario-portal-1",
  cuentaId: "cuenta-portal-1",
  nombre: "Usuario Portal",
  email: "usuario@example.test",
  username: "usuario.portal",
  password: passwordHash,
  activo: true,
  aprobado: true,
  last_login_at: null,
  last_seen_at: null,
  async update(datos) {
    Object.assign(this, datos);
  },
  ...overrides,
});

const crearCuenta = (overrides = {}) => ({
  id: "cuenta-portal-1",
  nombre_taller: "Taller Prueba",
  contacto: "Contacto Prueba",
  email: "taller@example.test",
  telefono: null,
  pais: "CL",
  ciudad: "Santiago",
  activo: true,
  aprobado: true,
  saldo_creditos: 3,
  ...overrides,
});

const crearReq = (body) => ({
  body,
  headers: {},
  ip: "127.0.0.1",
});

const crearRes = () => ({
  statusCode: 200,
  payload: undefined,
  status(codigo) {
    this.statusCode = codigo;
    return this;
  },
  json(payload) {
    this.payload = payload;
    return this;
  },
});

describe("POST /api/portal/auth/login", () => {
  const originales = {};
  let usuarioActual;
  let cuentaActual;
  let consultasDdl;
  let consultasCuenta;
  let eventosAuditoria;
  let consultasConteo;

  before(() => {
    originales.query = PortalUsuario.sequelize.query;
    originales.findOne = PortalUsuario.findOne;
    originales.findByPk = PortalCuenta.findByPk;
    originales.auditoriaCreate = PortalAuditoriaEvento.create;
    originales.auditoriaCount = PortalAuditoriaEvento.count;

    PortalUsuario.sequelize.query = async () => {
      consultasDdl += 1;
    };
    PortalUsuario.findOne = async () => usuarioActual;
    PortalCuenta.findByPk = async () => {
      consultasCuenta += 1;
      return cuentaActual;
    };
    PortalAuditoriaEvento.create = async (datos) => {
      eventosAuditoria.push(datos);
      return {};
    };
    PortalAuditoriaEvento.count = async (opciones) => {
      consultasConteo.push(opciones);
      return 0;
    };
  });

  after(() => {
    PortalUsuario.sequelize.query = originales.query;
    PortalUsuario.findOne = originales.findOne;
    PortalCuenta.findByPk = originales.findByPk;
    PortalAuditoriaEvento.create = originales.auditoriaCreate;
    PortalAuditoriaEvento.count = originales.auditoriaCount;
  });

  beforeEach(() => {
    usuarioActual = null;
    cuentaActual = crearCuenta();
    consultasDdl = 0;
    consultasCuenta = 0;
    eventosAuditoria = [];
    consultasConteo = [];
  });

  test("campos faltantes responden 400 antes de ejecutar DDL", async () => {
    const res = crearRes();
    await loginPortal(crearReq({ identificador: "", password: "" }), res);

    assert.equal(res.statusCode, 400);
    assert.deepEqual(res.payload, {
      error: "Email o usuario y password son obligatorios",
    });
    assert.equal(consultasDdl, 0);
  });

  test("identificador inexistente y passwords incorrectas no enumeran usuarios", async () => {
    const respuestas = [];

    usuarioActual = null;
    let res = crearRes();
    await loginPortal(
      crearReq({ identificador: "inexistente", password: "password-incorrecta" }),
      res
    );
    respuestas.push([res.statusCode, res.payload]);

    usuarioActual = crearUsuario({ activo: false, aprobado: false });
    res = crearRes();
    await loginPortal(
      crearReq({ identificador: usuarioActual.username, password: "password-incorrecta" }),
      res
    );
    respuestas.push([res.statusCode, res.payload]);

    usuarioActual = crearUsuario();
    cuentaActual = crearCuenta({ activo: false, aprobado: false });
    res = crearRes();
    await loginPortal(
      crearReq({ identificador: usuarioActual.username, password: "password-incorrecta" }),
      res
    );
    respuestas.push([res.statusCode, res.payload]);

    for (const [status, payload] of respuestas) {
      assert.equal(status, 401);
      assert.deepEqual(payload, { error: "Credenciales inválidas" });
    }
    assert.equal(consultasCuenta, 0);
  });

  test("credenciales correctas conservan 403 para usuario o cuenta inactivos", async () => {
    usuarioActual = crearUsuario({ activo: false });
    let res = crearRes();
    await loginPortal(
      crearReq({ identificador: usuarioActual.username, password: passwordValida }),
      res
    );
    assert.equal(res.statusCode, 403);
    assert.equal(consultasCuenta, 0);

    usuarioActual = crearUsuario();
    cuentaActual = crearCuenta({ activo: false });
    res = crearRes();
    await loginPortal(
      crearReq({ identificador: usuarioActual.username, password: passwordValida }),
      res
    );
    assert.equal(res.statusCode, 403);
    assert.equal(consultasCuenta, 1);
  });

  test("login valido acepta el alias email y devuelve el contrato sin password", async () => {
    usuarioActual = crearUsuario();
    cuentaActual = crearCuenta();
    const res = crearRes();

    await loginPortal(
      crearReq({ email: usuarioActual.email, password: passwordValida }),
      res
    );

    assert.equal(res.statusCode, 200);
    assert.deepEqual(Object.keys(res.payload).sort(), ["cuenta", "portalToken", "usuario"]);
    assert.equal(Object.hasOwn(res.payload.usuario, "password"), false);
    assert.equal(Object.hasOwn(res.payload.cuenta, "password"), false);

    const token = jwt.verify(res.payload.portalToken, PORTAL_JWT_SECRET);
    assert.equal(token.scope, "portal");
    assert.equal(token.portalUsuarioId, usuarioActual.id);
    assert.equal(token.cuentaId, cuentaActual.id);
  });

  test("credencial legacy valida conserva la migracion a bcrypt", async () => {
    const passwordLegacy = "credencial-legacy-prueba";
    usuarioActual = crearUsuario({ password: passwordLegacy });
    cuentaActual = crearCuenta();
    const res = crearRes();

    await loginPortal(
      crearReq({ identificador: usuarioActual.username, password: passwordLegacy }),
      res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(PortalUsuario.pareceHashBcrypt(usuarioActual.password), true);
    assert.equal(await bcrypt.compare(passwordLegacy, usuarioActual.password), true);
  });

  test("un error interno no registra parametros sensibles", async () => {
    const marcadorPrivado = "PASSWORD_NO_DEBE_APARECER_EN_LOG_PORTAL";
    const errorConsulta = new Error("consulta fallida");
    errorConsulta.code = "PORTAL_QUERY_ERROR";
    errorConsulta.parameters = [marcadorPrivado];
    const findOneOriginal = PortalUsuario.findOne;
    const errorOriginal = console.error;
    const logs = [];

    PortalUsuario.findOne = async () => {
      throw errorConsulta;
    };
    console.error = (...argumentos) => logs.push(argumentos);

    try {
      const res = crearRes();
      await loginPortal(
        crearReq({ identificador: "usuario", password: marcadorPrivado }),
        res
      );

      assert.equal(res.statusCode, 500);
      assert.equal(JSON.stringify(logs).includes(marcadorPrivado), false);
      assert.deepEqual(logs, [
        ["ERROR LOGIN PORTAL", { codigo: "PORTAL_QUERY_ERROR" }],
      ]);
    } finally {
      PortalUsuario.findOne = findOneOriginal;
      console.error = errorOriginal;
    }
  });

  test("produccion conserva auditoria minima sin datos de enumeracion", async () => {
    const nodeEnvAnterior = process.env.NODE_ENV;
    const warnOriginal = console.warn;
    const logs = [];
    const identificadorMarcador = "IDENTIFICADOR_NO_DEBE_REGISTRARSE";
    const passwordMarcador = "PASSWORD_NO_DEBE_REGISTRARSE";

    process.env.NODE_ENV = "production";
    console.warn = (...argumentos) => logs.push(argumentos);
    usuarioActual = null;

    try {
      const res = crearRes();
      await loginPortal(
        crearReq({
          identificador: identificadorMarcador,
          password: passwordMarcador,
        }),
        res
      );

      assert.equal(res.statusCode, 401);
      assert.deepEqual(res.payload, { error: "Credenciales inválidas" });
      assert.deepEqual(logs, []);
      assert.equal(eventosAuditoria.length, 1);
      assert.equal(eventosAuditoria[0].tipo, "LOGIN_FALLIDO");
      assert.equal(eventosAuditoria[0].resultado, "ERROR");
      assert.equal(eventosAuditoria[0].cuentaId, null);
      assert.equal(eventosAuditoria[0].usuarioId, null);
      assert.equal(eventosAuditoria[0].metadata, null);
      assert.equal(eventosAuditoria[0].ip, "127.0.0.1");
      assert.equal(consultasConteo.length, 1);
      assert.equal(consultasConteo[0].where.ip, "127.0.0.1");
      assert.equal(Object.hasOwn(consultasConteo[0].where, "metadata"), false);

      const salidaAuditoria = JSON.stringify({ logs, eventosAuditoria, consultasConteo });
      for (const prohibido of [
        identificadorMarcador.toLowerCase(),
        passwordMarcador,
        "usuario_no_existe",
        "usuario_encontrado",
        "cuenta_encontrada",
        "password_invalida",
      ]) {
        assert.equal(salidaAuditoria.includes(prohibido), false);
      }
    } finally {
      process.env.NODE_ENV = nodeEnvAnterior;
      console.warn = warnOriginal;
    }
  });
});
