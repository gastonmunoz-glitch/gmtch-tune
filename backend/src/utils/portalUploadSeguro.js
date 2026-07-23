const crypto = require("node:crypto");
const path = require("node:path");

const EXTENSIONES_ECU_PERMITIDAS = new Set([
  ".bin",
  ".ori",
  ".mod",
  ".hex",
  ".frf",
  ".sgo",
  ".zip",
  ".rar",
  ".7z",
]);

const obtenerExtensionPermitida = (nombreOriginal) => {
  const nombre = path.basename(String(nombreOriginal || "archivo"));
  const extension = path.extname(nombre).toLowerCase();

  return EXTENSIONES_ECU_PERMITIDAS.has(extension) ? extension : null;
};

const obtenerPrefijoCuenta = (cuentaId) => {
  const cuenta = String(cuentaId || "").trim();

  if (!cuenta) {
    const error = new Error("Cuenta Portal no disponible para guardar el archivo");
    error.code = "CUENTA_PORTAL_NO_DISPONIBLE";
    throw error;
  }

  const huella = crypto
    .createHash("sha256")
    .update(cuenta, "utf8")
    .digest("hex")
    .slice(0, 16);

  return `cuenta-${huella}`;
};

const generarNombreFisicoPortal = ({ cuentaId, nombreOriginal }) => {
  const extension = obtenerExtensionPermitida(nombreOriginal);

  if (!extension) {
    const error = new Error("Tipo de archivo no permitido para File Service");
    error.code = "EXTENSION_ARCHIVO_NO_PERMITIDA";
    throw error;
  }

  return `${obtenerPrefijoCuenta(cuentaId)}-${crypto.randomUUID()}${extension}`;
};

module.exports = {
  generarNombreFisicoPortal,
  obtenerExtensionPermitida,
};
