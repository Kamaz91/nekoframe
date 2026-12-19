import knexPkg, { Knex } from "knex";
import logger from "../logger/index.js";
import { connectionConfig } from "./config.js";

const knex = knexPkg.default;

let knexConnection: Knex;

export function connect(): Promise<{ status: boolean; message: string }> {
  knexConnection = knex(connectionConfig())
    .on("connection-error", (e) => {
      logger.error("Knex database connection-error");
      logger.error(e);
      console.log(e);
    });

  return isConnectionEstablished(knexConnection);
}

export function disconnect(): void {
  logger.info(`Database successfully disconnected`);
  knexConnection.destroy();
}

export function getConnection(): Knex {
  return knexConnection;
}

function isConnectionEstablished(connecting: Knex) {
  return connecting.raw('SELECT 1+1 AS result')
    .then((result) => { console.log("DB result should be 2=", result.rows?.[0]?.result); return { status: true, message: "Database Connected" } })
    .catch((error) => { console.log(error); return { status: false, message: error.toString() } });
}