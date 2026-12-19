/**
 * Programmatic migration runner.
 * Compile the project first, then run: node ./build/services/database/migrations/run.js
 */
import knexPkg from "knex";
import path from "path";
import { fileURLToPath } from "url";
import "../../../core/env.js"; // load .env
import { connectionConfig } from "../config.js";

const knex = knexPkg.default;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = knex({
    ...connectionConfig(),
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
