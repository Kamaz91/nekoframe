import type { Knex } from "knex";
import pg from "pg";

/**
 * node-postgres returns BIGINT (int8) and NUMERIC as strings, because they can
 * exceed Number's precision. Every BIGINT here is a millisecond timestamp and
 * every aggregate (count/sum) a small total, so parse them as numbers like
 * mysql2 did. Discord snowflakes are stored as varchar, so they are unaffected.
 */
pg.types.setTypeParser(pg.types.builtins.INT8, (value: string) => parseInt(value, 10));
pg.types.setTypeParser(pg.types.builtins.NUMERIC, (value: string) => parseFloat(value));

/** Knex connection settings, shared by the bot, the knexfile and the migration runner. */
export function connectionConfig(): Knex.Config {
    return {
        client: "pg",
        connection: {
            host: process.env.DB_HOST || "127.0.0.1",
            user: process.env.DB_USER || "nekobot",
            port: Number(process.env.DB_PORT) || 5432,
            password: process.env.DB_PASS || "",
            database: process.env.DB_NAME || "nekobot",
        },
        pool: { min: 0, max: 10 },
    };
}
