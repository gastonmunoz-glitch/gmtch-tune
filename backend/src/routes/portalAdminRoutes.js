const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { PortalFileService } = require("../models");
const {
  generarNombreFisicoPortal,
  obtenerExtensionPermitida,
} = require("../utils/portalUploadSeguro");

const {
  crearCuenta,
  listarCuentas,
  editarCuenta,
  crearUsuarioCuenta,
  editarUsuarioPortal,
  resetPasswordUsuario,
  actualizarEstadoCuenta,
  actualizarEstadoUsuario,
  eliminarCuentaPrueba,
  listarFilesAdmin,
  obtenerFileAdmin,
  descargarOriginalAdmin,
  descargarNuevaLecturaAdmin,
  actualizarFileAdmin,
  solicitarNuevaLecturaAdmin,
  subirModAdmin,
  cargarCreditos,
  listarMovimientosCuenta,
  listarComprasCreditosAdmin,
  listarAuditoria,
  listarAuditoriaUsuario,
  listarAuditoriaCuenta,
} = require("../controllers/portalAdminController");

const router = express.Router();

const portalUploadsDir = path.join(__dirname, "..", "portal_uploads");
const PORTAL_UPLOAD_MAX_MB = Number(process.env.PORTAL_UPLOAD_MAX_MB || 50);
const PORTAL_UPLOAD_MAX_BYTES =
  (Number.isFinite(PORTAL_UPLOAD_MAX_MB) && PORTAL_UPLOAD_MAX_MB > 0
    ? PORTAL_UPLOAD_MAX_MB
    : 50) *
  1024 *
  1024;
if (!fs.existsSync(portalUploadsDir)) {
  fs.mkdirSync(portalUploadsDir, { recursive: true });
}

const validarArchivoECU = (req, file, cb) => {
  if (!obtenerExtensionPermitida(file.originalname)) {
    return cb(new Error("Tipo de archivo no permitido para File Service"));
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
        cuentaId: req.portalUploadCuentaId,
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
  },
  fileFilter: validarArchivoECU,
});

const manejarUploadPortal = (campo) => (req, res, next) => {
  upload.single(campo)(req, res, (error) => {
    if (!error) return next();

    const mensaje =
      error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE"
        ? `El archivo supera el limite de ${PORTAL_UPLOAD_MAX_MB || 50}MB`
        : "Archivo no permitido para File Service";

    return res.status(400).json({ error: mensaje });
  });
};

const cargarCuentaUploadPortalAdmin = async (req, res, next) => {
  try {
    const archivo = await PortalFileService.findByPk(req.params.id, {
      attributes: ["id", "cuentaId"],
    });

    if (!archivo?.cuentaId) {
      return res.status(404).json({
        error: "Solicitud portal no encontrada",
      });
    }

    req.portalUploadCuentaId = archivo.cuentaId;
    return next();
  } catch (error) {
    return next(error);
  }
};

router.get("/auditoria", listarAuditoria);
router.get("/compras-creditos", listarComprasCreditosAdmin);

router.post("/cuentas", crearCuenta);
router.get("/cuentas", listarCuentas);
router.get("/cuentas/:id/auditoria", listarAuditoriaCuenta);
router.patch("/cuentas/:id", editarCuenta);
router.patch("/cuentas/:id/estado", actualizarEstadoCuenta);
router.post("/cuentas/:id/usuarios", crearUsuarioCuenta);
router.post("/cuentas/:id/creditos", cargarCreditos);
router.get("/cuentas/:id/movimientos", listarMovimientosCuenta);
router.delete("/cuentas/:id", eliminarCuentaPrueba);

router.get("/usuarios/:id/auditoria", listarAuditoriaUsuario);
router.patch("/usuarios/:id", editarUsuarioPortal);
router.patch("/usuarios/:id/estado", actualizarEstadoUsuario);
router.post("/usuarios/:id/reset-password", resetPasswordUsuario);

router.get("/files", listarFilesAdmin);
router.get("/files/:id/download-original", descargarOriginalAdmin);
router.get("/files/:id/download-nueva-lectura", descargarNuevaLecturaAdmin);
router.get("/files/:id", obtenerFileAdmin);
router.patch("/files/:id", actualizarFileAdmin);
router.post("/files/:id/solicitar-nueva-lectura", solicitarNuevaLecturaAdmin);
router.post(
  "/files/:id/mod",
  cargarCuentaUploadPortalAdmin,
  manejarUploadPortal("archivo"),
  subirModAdmin
);

module.exports = router;
