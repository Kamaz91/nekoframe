import knexPkg, { Knex } from "knex";
import pg from "pg";
import type { Logger } from "./logger.js";

const knex = knexPkg.default ?? (knexPkg as unknown as typeof knexPkg.default);

export interface DatabaseOptions {
    /**
     * node-postgres returns BIGINT (int8) and NUMERIC as strings, because they
     * can exceed Number's precision. When true (default) they are parsed as
     * numbers - fine for millisecond timestamps and small aggregates. Store
     * Discord snowflakes as varchar, never as BIGINT.
     */
    parseBigIntAsNumber?: boolean;
}

/**
 * Creates the Knex instance shared by the framework and every module.
 * Knex connects lazily, so nothing touches the database until the first query.
 */
export function createDatabase(config: Knex.Config, logger: Logger, options: DatabaseOptions = {}): Knex {
    if (options.parseBigIntAsNumber ?? true) {
        pg.types.setTypeParser(pg.types.builtins.INT8, (value: string) => parseInt(value, 10));
        pg.types.setTypeParser(pg.types.builtins.NUMERIC, (value: string) => parseFloat(value));
    }

    return knex({
        ...config,
        // During an outage Knex warns about every failed query; the
        // ConnectionManager already reports the outage itself.
        log: config.log ?? {
            debug: (message) => logger.debug(`[Database] ${message}`),
            warn: (message) => String(message).startsWith("Acquire connection error")
                ? logger.debug(`[Database] ${message}`)
                : logger.warn(`[Database] ${message}`),
            error: (message) => logger.error(`[Database] ${message}`),
            deprecate: (message) => logger.warn(`[Database] ${message}`),
        },
    });
}

/** Runs a trivial query to check the connection. */
export async function checkConnection(db: Knex): Promise<{ status: boolean; message: string }> {
    try {
        await db.raw("SELECT 1+1 AS result");
        return { status: true, message: "Database connected" };
    } catch (error) {
        return { status: false, message: String(error) };
    }
}
