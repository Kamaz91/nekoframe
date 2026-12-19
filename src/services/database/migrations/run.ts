/**
 * Programmatic migration runner.
 * Compile the project first, then run: node ./build/services/database/migrations/run.js
 */
import knexPkg from "knex";
import path from "path";
import { fileURLToPath } from "url";
import "../../../core/env.js"; // load .env

const knex = knexPkg.default;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = knex({
    client: process.env.DB_CLIENT || "mysql2",
    connection: {
        host: process.env.DB_HOST || "127.0.0.1",
        user: process.env.DB_USER || "root",
        port: Number(process.env.DB_PORT) || 3306,
        password: process.env.DB_PASS || "",
        database: process.env.DB_NAME || "nekobot",
    },
    migrations: {
        directory: path.join(__dirname, "files"),
        loadExtensions: [".js"],
    },
});

db.migrate
    .latest()
    .then(([batch, list]) => {
        if (list.length === 0) {
            console.log("Already up to date.");
        } else {
            console.log(`Batch ${batch} run: ${list.length} migration(s)`);
            list.forEach((m: string) => console.log("  ->", m));
        }
        return db.destroy();
    })
    .catch((err: Error) => {
        console.error("Migration error:", err.message);
        db.destroy();
        process.exit(1);
    });
