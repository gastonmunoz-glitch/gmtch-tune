const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const {
  generarNombreFisicoPortal,
  obtenerExtensionPermitida,
} = require("../utils/portalUploadSeguro");
const {
  CAMPOS_SOLICITUD_PORTAL,
} = require("../utils/portalFileSolicitud");

const {
  obtenerCreditos,
  obtenerPortalFiles,
  crearPortalFile,
  obtenerPortalFilePorId,
  solicitarCorreccionPortal,
  subirNuevaLecturaPortal,
  descargarModPortal,
} = require("../controllers/portalFileController");

const router = express.Router();
const creditosRouter = express.Router();

const portalUploadsDirPruebas =
  process.env.NODE_ENV === "test"
    ? String(process.env.PORTAL_UPLOAD_TEST_DIR || "").trim()
    : "";
const portalUploadsDir = portalUploadsDirPruebas
  ? path.resolve(portalUploadsDirPruebas)
  : path.join(__dirname, "..", "portal_uploads");
const portalUploadMaxMbConfigurado = Number(
  process.env.PORTAL_UPLOAD_MAX_MB || 50
);
const PORTAL_UPLOAD_MAX_MB =
  Number.isFinite(portalUploadMaxMbConfigurado) &&
  portalUploadMaxMbConfigurado > 0
    ? portalUploadMaxMbConfigurado
    : 50;
const PORTAL_UPLOAD_MAX_BYTES = Math.floor(
  PORTAL_UPLOAD_MAX_MB * 1024 * 1024
);
if (!fs.existsSync(portalUploadsDir)) {
  fs.mkdirSync(portalUploadsDir, { recursive: true });
}

const validarArchivoECU = (req, file, cb) => {
  if (!obtenerExtensionPermitida(file.originalname)) {
    const error = new Error("Tipo de archivo no permitido para File Service");
    error.code = "INVALID_FILE_TYPE";
    return cb(error);
  }

  return cb(null, true);
};

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, portalUploadsDir);
  },
  filename: function (req, file, cb) {
    try {
      const nombreFisico = generarNombreFisicoPortal({
        cuentaId: req.portal?.cuenta?.id,
        nombreOriginal: file.originalname,
      });
      return cb(null, nombreFisico);
    } catch (error) {
      return cb(error);
    }
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: PORTAL_UPLOAD_MAX_BYTES,
    files: 1,
    fields: 12,
    parts: 13,
    fieldNameSize: 100,
    fieldSize: 64 * 1024,
  },
  fileFilter: validarArchivoECU,
});

const sanitizarNombreCampo = (campo) => {
  const valor = String(campo || "");
  return /^[a-zA-Z0-9_]{1,80}$/.test(valor) ? valor : "campo_invalido";
};

const obtenerRequestIdUpload = (req) => {
  if (!req.portalUploadRequestId) {
    req.portalUploadRequestId = crypto.randomUUID();
  }
  return req.portalUploadRequestId;
};

const camposRecibidos = (req) =>
  Object.keys(req.body || {})
    .slice(0, 20)
    .map(sanitizarNombreCampo)
    .sort();

const resumenUploadSeguro = (req) => ({
  request_id: obtenerRequestIdUpload(req),
  cuenta_id: req.portal?.cuenta?.id || null,
  usuario_id: req.portal?.usuario?.id || null,
  multipart: String(req.headers["content-type"] || "")
    .toLowerCase()
    .startsWith("multipart/form-data"),
  content_length: Number.isFinite(Number(req.headers["content-length"]))
    ? Number(req.headers["content-length"])
    : null,
  field_names: camposRecibidos(req),
  expected_field_names: CAMPOS_SOLICITUD_PORTAL,
  has_file: Boolean(req.file),
  file_extension: req.file
    ? obtenerExtensionPermitida(req.file.originalname)
    : null,
  file_size_bytes: Number.isFinite(Number(req.file?.size))
    ? Number(req.file.size)
    : null,
});

const mapearErrorUploadPortal = (error) => {
  if (error instanceof multer.MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      return {
        status: 413,
        code: "file_too_large",
        message: `El archivo supera el l\u00edmite de ${PORTAL_UPLOAD_MAX_MB} MB.`,
        max_mb: PORTAL_UPLOAD_MAX_MB,
      };
    }

    if (error.code === "LIMIT_UNEXPECTED_FILE") {
      return {
        status: 400,
        code: "invalid_file_field",
        message: 'El archivo debe enviarse en el campo "archivo".',
      };
    }

    return {
      status: 400,
      code: "invalid_multipart",
      message: "El formulario de subida no es v\u00e1lido.",
    };
  }

  if (error?.code === "INVALID_FILE_TYPE") {
    return {
      status: 400,
      code: "invalid_file_type",
      message:
        "El tipo de archivo no est\u00e1 permitido. Usa BIN, ORI, MOD, HEX, FRF, SGO, ZIP, RAR o 7Z.",
    };
  }

  if (/boundary|multipart|unexpected end of form/i.test(error?.message || "")) {
    return {
      status: 400,
      code: "invalid_multipart",
      message: "El formulario de subida no es v\u00e1lido.",
    };
  }

  return {
    status: 500,
    code: "upload_failed",
    message: "No se pudo procesar el archivo.",
  };
};

const manejarUploadPortal = (campo) => (req, res, next) => {
  const requestId = obtenerRequestIdUpload(req);
  res.setHeader("X-Request-Id", requestId);

  upload.single(campo)(req, res, (error) => {
    if (!error) {
      console.info("PORTAL_FILE_UPLOAD_RECEIVED", resumenUploadSeguro(req));
      return next();
    }

    const respuesta = mapearErrorUploadPortal(error);
    console.warn("PORTAL_FILE_UPLOAD_REJECTED", {
      ...resumenUploadSeguro(req),
      error_code: respuesta.code,
      multer_code:
        error instanceof multer.MulterError ? error.code : null,
      multer_field: error?.field
        ? sanitizarNombreCampo(error.field)
        : null,
    });

    return res.status(respuesta.status).json({
      error: respuesta.code,
      message: respuesta.message,
      request_id: requestId,
      ...(respuesta.max_mb ? { max_mb: respuesta.max_mb } : {}),
    });
  });
};

router.get("/", obtenerPortalFiles);
router.post("/", manejarUploadPortal("archivo"), crearPortalFile);
router.get("/:id/descargar-mod", descargarModPortal);
router.post("/:id/correccion", solicitarCorreccionPortal);
router.post("/:id/nueva-lectura", manejarUploadPortal("archivo"), subirNuevaLecturaPortal);
router.get("/:id", obtenerPortalFilePorId);

creditosRouter.get("/", obtenerCreditos);

module.exports = router;
module.exports.creditosRouter = creditosRouter;
module.exports.PORTAL_UPLOAD_MAX_BYTES = PORTAL_UPLOAD_MAX_BYTES;
module.exports.PORTAL_UPLOAD_MAX_MB = PORTAL_UPLOAD_MAX_MB;
module.exports.mapearErrorUploadPortal = mapearErrorUploadPortal;
