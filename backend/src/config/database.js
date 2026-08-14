const { Sequelize } = require("sequelize");
const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });

class DatabaseConfigError extends Error {
  constructor(variables) {
    super(`Configuracion PostgreSQL incompleta: ${variables.join(", ")}.`);
    this.name = "DatabaseConfigError";
    this.code = "DATABASE_CONFIG_INVALIDA";
    this.variables = variables;
  }
}

const texto = (valor) => String(valor || "").trim();

const resolverConfiguracionDatabase = (env = process.env) => {
  const databaseUrl = texto(env.DATABASE_URL);
  const usarSsl = texto(env.DB_SSL).toLowerCase() === "true";

  if (databaseUrl) {
    return {
      databaseUrl,
      usarSsl,
    };
  }

  const requeridas = ["DB_NAME", "DB_USER", "DB_PASSWORD"];
  const faltantes = requeridas.filter((variable) => !texto(env[variable]));

  if (env.NODE_ENV === "production" && faltantes.length > 0) {
    throw new DatabaseConfigError(["DATABASE_URL", ...faltantes]);
  }

  const port = Number(env.DB_PORT || 5432);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new DatabaseConfigError(["DB_PORT"]);
  }

  return {
    databaseUrl: null,
    database: env.DB_NAME,
    username: env.DB_USER,
    password: env.DB_PASSWORD,
    host: env.DB_HOST || "localhost",
    port,
    usarSsl,
  };
};

const configuracion = resolverConfiguracionDatabase(process.env);
const dialectOptions = configuracion.usarSsl
  ? {
      ssl: {
        require: true,
        rejectUnauthorized: false,
      },
    }
  : {};

let sequelize;

if (configuracion.databaseUrl) {
  sequelize = new Sequelize(configuracion.databaseUrl, {
    dialect: "postgres",
    logging: false,
    dialectOptions,
  });

  console.log("Usando DATABASE_URL para PostgreSQL");
} else {
  sequelize = new Sequelize(
    configuracion.database,
    configuracion.username,
    configuracion.password,
    {
      host: configuracion.host,
      port: configuracion.port,
      dialect: "postgres",
      logging: false,
      dialectOptions,
    }
  );

  console.log("Usando configuracion PostgreSQL por variables DB_*");
}

module.exports = sequelize;
module.exports.DatabaseConfigError = DatabaseConfigError;
module.exports.resolverConfiguracionDatabase = resolverConfiguracionDatabase;
