import path from "path";
import { fileURLToPath } from "url";
import type { Knex } from "knex";

/**
 * Directory with the framework's own migrations (compiled .js files).
 * Add it next to the bot's directories in the knexfile / migration runner.
 *
 * Knex sorts the files of every directory together by name, so migration
 * file names have to be unique across all directories. The framework's files
 * are prefixed with `neko_`.
 */
export const frameworkMigrationsDirectory = path.join(path.dirname(fileURLToPath(import.meta.url)), "migrations");

/**
 * Builds the `migrations` section of a Knex config: the framework's directory
 * first, then the given ones.
 */
export function migrationsConfig(directories: string[] = []): Knex.MigratorConfig {
    return {
        directory: [frameworkMigrationsDirectory, ...directories],
        loadExtensions: [".js"],
    };
}

/**
 * Runs every pending migration.
 * @returns the batch number and the names of the migrations that were run.
 */
export async function runMigrations(db: Knex, directories: string[] = []): Promise<{ batch: number, migrations: string[] }> {
    const [batch, migrations] = await db.migrate.latest(migrationsConfig(directories));
    return { batch, migrations };
}
