import type { Knex } from "knex";

/**
 * Per-guild enabled state of every module - the only table the framework
 * itself needs.
 *
 * Created only when missing, so it is a no-op on a database created before
 * the framework was split out.
 */
export async function up(knex: Knex): Promise<void> {
    if (await knex.schema.hasTable("modules_settings")) {
        return;
    }

    await knex.schema.createTable("modules_settings", (table) => {
        table.increments("id");
        table.string("guild_id", 20).notNullable();
        table.string("module_name", 64).notNullable();
        table.boolean("enabled").defaultTo(false);
        table.bigInteger("created_timestamp").notNullable();
        table.bigInteger("edited_timestamp").notNullable();
        table.unique(["guild_id", "module_name"]);
    });
}

/**
 * Intentionally empty: `up` may have found the table already there (created by
 * an older migration, holding real data), so rolling this back must not drop it.
 */
export async function down(_knex: Knex): Promise<void> { }
