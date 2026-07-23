const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");

const repo = path.resolve(__dirname, "..", "..");

const estaIgnorado = (ruta) => {
  const resultado = spawnSync(
    "git",
    ["check-ignore", "--no-index", "--quiet", "--", ruta],
    { cwd: repo, encoding: "utf8" }
  );

  if (resultado.error) throw resultado.error;
  return resultado.status === 0;
};

const crearArchivoTemporalIgnorado = (directorioRelativo, extension) => {
  const directorioAbsoluto = path.resolve(repo, directorioRelativo);
  const relativoNormalizado = path.relative(repo, directorioAbsoluto);

  assert.equal(
    relativoNormalizado.startsWith("..") || path.isAbsolute(relativoNormalizado),
    false,
    "el destino temporal debe permanecer dentro del repositorio"
  );

  const directoriosCreados = [];
  let directorioPendiente = directorioAbsoluto;
  let temporal = "";
  let archivo = "";

  while (!fs.existsSync(directorioPendiente)) {
    directoriosCreados.push(directorioPendiente);
    const padre = path.dirname(directorioPendiente);
    assert.notEqual(padre, directorioPendiente);
    directorioPendiente = padre;
  }

  const limpiar = () => {
    if (archivo) fs.rmSync(archivo, { force: true });
    if (temporal && fs.existsSync(temporal)) fs.rmdirSync(temporal);

    for (const directorio of directoriosCreados) {
      if (fs.existsSync(directorio)) {
        fs.rmdirSync(directorio);
      }
    }
  };

  try {
    fs.mkdirSync(directorioAbsoluto, { recursive: true });
    temporal = fs.mkdtempSync(
      path.join(directorioAbsoluto, `codex-ignore-${process.pid}-`)
    );
    archivo = path.join(
      temporal,
      `operativo-${crypto.randomUUID()}${extension}`
    );
    fs.writeFileSync(archivo, Buffer.from([0x00, 0x01]));

    return {
      absoluto: archivo,
      relativo: path.relative(repo, archivo).replaceAll("\\", "/"),
      limpiar,
    };
  } catch (error) {
    limpiar();
    throw error;
  }
};

describe("proteccion Git de uploads locales", () => {
  test("ignora archivos operativos en todos los destinos locales conocidos", () => {
    const sensibles = [
      "backend/src/portal_uploads/prueba-seguridad.ori",
      "backend/src/uploads/ecu/prueba-seguridad.bin",
      "backend/src/uploads/ecu_files/prueba-seguridad.bin",
      "backend/src/uploads/fotos/prueba-seguridad.jpg",
      "backend/src/uploads/scanner/prueba-seguridad.png",
      "backend/src/uploads/comprobantes/prueba-seguridad.pdf",
      "src/uploads/ecu_files/prueba-seguridad.bin",
    ];

    for (const ruta of sensibles) {
      assert.equal(estaIgnorado(ruta), true, `${ruta} debe estar ignorado`);
    }
  });

  test("permite unicamente los .gitkeep declarados", () => {
    assert.equal(estaIgnorado("backend/src/portal_uploads/.gitkeep"), false);
    assert.equal(estaIgnorado("backend/src/uploads/.gitkeep"), false);
    assert.equal(estaIgnorado("backend/src/uploads/fotos/.gitkeep"), false);
    assert.equal(
      estaIgnorado("backend/src/portal_uploads/.gitkeep/archivo-operativo.bin"),
      true
    );
  });

  test("temporales reales no aparecen en git status y se limpian", () => {
    const temporales = [];

    try {
      temporales.push(
        crearArchivoTemporalIgnorado("backend/src/uploads/ecu", ".bin")
      );
      temporales.push(
        crearArchivoTemporalIgnorado("backend/src/portal_uploads", ".ori")
      );
      temporales.push(
        crearArchivoTemporalIgnorado("src/uploads/ecu_files", ".mod")
      );

      const resultado = spawnSync(
        "git",
        [
          "status",
          "--short",
          "--untracked-files=all",
          "--",
          ...temporales.map(({ relativo }) => relativo),
        ],
        { cwd: repo, encoding: "utf8" }
      );
      if (resultado.error) throw resultado.error;

      assert.equal(resultado.status, 0);
      assert.equal(resultado.stdout.trim(), "");
    } finally {
      for (const temporal of [...temporales].reverse()) {
        temporal.limpiar();
        assert.equal(fs.existsSync(temporal.absoluto), false);
      }
    }
  });
});
