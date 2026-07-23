const LARGO_MINIMO_SECRETO = 32;

const PLACEHOLDERS_ENV_EXAMPLE = Object.freeze([
  "__NO_USAR_EN_PRODUCCION_GENERAR_SECRETO_JWT_MIN_32__",
  "__NO_USAR_EN_PRODUCCION_GENERAR_SECRETO_PORTAL_JWT_MIN_32__",
]);

const INDICADORES_PLACEHOLDER = Object.freeze([
  "change-me",
  "changeme",
  "cambiar",
  "reemplazar",
  "replace-me",
  "example",
  "example-secret",
  "your-secret",
  "no-usar-en-produccion",
]);

class SecretoProduccionConfigError extends Error {
  constructor(variable) {
    super(`${variable} invalido en produccion.`);
    this.name = "SecretoProduccionConfigError";
    this.codigo = "SECRETO_PRODUCCION_INVALIDO";
    this.variable = variable;
  }
}

const normalizarParaValidacion = (valor) =>
  String(valor || "")
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-");

const parecePlaceholder = (secreto) => {
  const normalizado = normalizarParaValidacion(secreto);
  const placeholdersEjemplo = PLACEHOLDERS_ENV_EXAMPLE.map(normalizarParaValidacion);

  return (
    placeholdersEjemplo.includes(normalizado) ||
    INDICADORES_PLACEHOLDER.some((indicador) => normalizado.includes(indicador))
  );
};

const validarSecreto = (variable, valor) => {
  const secreto = String(valor || "").trim();

  if (
    Buffer.byteLength(secreto, "utf8") < LARGO_MINIMO_SECRETO ||
    parecePlaceholder(secreto)
  ) {
    throw new SecretoProduccionConfigError(variable);
  }

  return secreto;
};

const validarSecretosProduccion = (env = process.env) => {
  if (env.NODE_ENV !== "production") return;

  const jwtSecret = validarSecreto("JWT_SECRET", env.JWT_SECRET);
  const portalJwtSecret = validarSecreto(
    "PORTAL_JWT_SECRET",
    env.PORTAL_JWT_SECRET
  );

  if (jwtSecret === portalJwtSecret) {
    throw new SecretoProduccionConfigError("PORTAL_JWT_SECRET");
  }
};

module.exports = {
  INDICADORES_PLACEHOLDER,
  LARGO_MINIMO_SECRETO,
  PLACEHOLDERS_ENV_EXAMPLE,
  SecretoProduccionConfigError,
  parecePlaceholder,
  validarSecretosProduccion,
};
