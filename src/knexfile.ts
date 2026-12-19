import type { Knex } from "knex";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const config: Knex.Config = {
    client: process.env.DB_CLIENT || "mysql2",
    connection: {
        host: process.env.DB_HOST || "127.0.0.1",
        user: process.env.DB_USER || "root",
        port: Number(process.env.DB_PORT) || 3306,
        password: process.env.DB_PASS || "",
        database: process.env.DB_NAME || "nekobot",
    },
    migrations: {
        // When compiled, this file lives in build/, migrations in build/services/database/migrations/
        directory: path.join(__dirname, "services", "database", "migrations"),
        loadExtensions: [".js"],
    },
};

export default config;
