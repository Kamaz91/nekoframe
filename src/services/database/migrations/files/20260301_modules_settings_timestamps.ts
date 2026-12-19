import type { Knex } from "knex";

/**
 * Adds created_timestamp and edited_timestamp to modules_settings
 * if they were missing (table existed before initial migration).
 */
export async function up(knex: Knex): Promise<void> {
    const hasCreated = await knex.schema.hasColumn("modules_settings", "created_timestamp");
    const hasEdited = await knex.schema.hasColumn("modules_settings", "edited_timestamp");

    if (!hasCreated || !hasEdited) {
        await knex.schema.alterTable("modules_settings", (table) => {
            if (!hasCreated) table.bigInteger("created_timestamp").nullable();
            if (!hasEdited)  table.bigInteger("edited_timestamp").nullable();
        });
        console.log("modules_settings: added missing timestamp columns.");
    }
}

export async function down(knex: Knex): Promise<void> {
    const hasCreated = await knex.schema.hasColumn("modules_settings", "created_timestamp");
    const hasEdited = await knex.schema.hasColumn("modules_settings", "edited_timestamp");

    await knex.schema.alterTable("modules_settings", (table) => {
        if (hasCreated) table.dropColumn("created_timestamp");
        if (hasEdited)  table.dropColumn("edited_timestamp");
    });
}
