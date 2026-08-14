const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { describe, test } = require("node:test");

const SECRETO_INTERNO_PRUEBA = "A7!kP9#sQ2@mV4%xN6&cR8*zT1?fH3+w";
const SECRETO_PORTAL_PRUEBA = "B8@yR0$sW3#nC5&vM7*zP9!gK2+hJ4?X6qT8";

const entornoBase = () => ({
  PATH: process.env.PATH || process.env.Path || "",
  Path: process.env.Path || process.env.PATH || "",
  SystemRoot: process.env.SystemRoot || "C:\\Windows",
  TEMP: process.env.TEMP || process.env.TMP || ".",
  TMP: process.env.TMP || process.env.TEMP || ".",
  NODE_ENV: "production",
  PORT: "3000",
  DATABASE_URL: "",
  DB_NAME: "",
  DB_USER: "",
  DB_PASSWORD: "",
  JWT_SECRET: SECRETO_INTERNO_PRUEBA,
  PORTAL_JWT_SECRET: SECRETO_PORTAL_PRUEBA,
});

const cargarServerEnSubproceso = (env) =>
  spawnSync(process.execPath, ["-e", "require('./server')"], {
    cwd: path.join(__dirname, ".."),
    env,
    encoding: "utf8",
    timeout: 15000,
  });

describe("errores de configuracion previos al listener", () => {
  test("secretos ausentes fallan con etapa y codigo sin revelar valores", () => {
    const env = entornoBase();
    env.JWT_SECRET = "";
    env.PORTAL_JWT_SECRET = "";

    const resultado = cargarServerEnSubproceso(env);
    const salida = `${resultado.stdout || ""}\n${resultado.stderr || ""}`;

    assert.notEqual(resultado.status, 0);
    assert.match(salida, /CONFIGURACION_SECRETOS/);
    assert.match(salida, /SECRETO_PRODUCCION_INVALIDO/);
    assert.equal(salida.includes(SECRETO_INTERNO_PRUEBA), false);
    assert.equal(salida.includes(SECRETO_PORTAL_PRUEBA), false);
  });

  test("PostgreSQL ausente falla con etapa y codigo sin quedar escuchando", () => {
    const env = entornoBase();
    const resultado = cargarServerEnSubproceso(env);
    const salida = `${resultado.stdout || ""}\n${resultado.stderr || ""}`;

    assert.notEqual(resultado.status, 0);
    assert.match(salida, /CONFIGURACION_POSTGRESQL/);
    assert.match(salida, /DATABASE_CONFIG_INVALIDA/);
    assert.equal(salida.includes(SECRETO_INTERNO_PRUEBA), false);
    assert.equal(salida.includes(SECRETO_PORTAL_PRUEBA), false);
  });
});
