import type { Knex } from "knex";
import path from "path";
import { fileURLToPath } from "url";
import { connectionConfig } from "./services/database/config.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const config: Knex.Config = {
    ...connectionConfig(),
    migrations: {
        // When compiled, this file lives in build/, migrations in build/services/database/migrations/files/
        directory: path.join(__dirname, "services", "database", "migrations", "files"),
        loadExtensions: [".js"],
    },
};

export default config;
