const ORIGENES_PRODUCCION = Object.freeze([
  "https://gmtchtune.com",
  "https://www.gmtchtune.com",
]);

const ORIGENES_DESARROLLO = Object.freeze([
  ...ORIGENES_PRODUCCION,
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);

const obtenerOrigenesPermitidos = (env = process.env) =>
  env.NODE_ENV === "production" ? ORIGENES_PRODUCCION : ORIGENES_DESARROLLO;

const crearErrorCors = () => {
  const error = new Error("Origen no permitido por CORS");
  error.name = "CorsOriginError";
  error.code = "CORS_ORIGIN_DENIED";
  error.status = 403;
  return error;
};

const crearCorsOptions = ({ env = process.env } = {}) => {
  const origenesPermitidos = new Set(obtenerOrigenesPermitidos(env));

  return {
    origin(origin, callback) {
      if (!origin || origenesPermitidos.has(origin)) {
        return callback(null, true);
      }

      console.warn("CORS_ORIGIN_DENIED", { origin });
      return callback(crearErrorCors());
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-Requested-With",
      "Accept",
      "Origin",
    ],
    exposedHeaders: ["Content-Disposition", "X-Request-Id"],
    credentials: true,
    optionsSuccessStatus: 204,
  };
};

module.exports = {
  ORIGENES_DESARROLLO,
  ORIGENES_PRODUCCION,
  crearCorsOptions,
  obtenerOrigenesPermitidos,
};
