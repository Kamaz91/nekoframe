import type { Knex } from "knex";

/**
 * Initial migration — creates all tables used by NekoBot.
 */
export async function up(knex: Knex): Promise<void> {
    // ─── modules_settings ─────────────────────────────────────────────────────
    await knex.schema.createTableIfNotExists("modules_settings", (table) => {
        table.increments("id");
        table.string("guild_id", 20).notNullable();
        table.string("module_name", 64).notNullable();
        table.boolean("enabled").defaultTo(false);
        table.bigInteger("created_timestamp").notNullable();
        table.bigInteger("edited_timestamp").notNullable();
        table.unique(["guild_id", "module_name"]);
    });

    // ─── api_tokens ────────────────────────────────────────────────────────────
    await knex.schema.createTableIfNotExists("api_tokens", (table) => {
        table.increments("id");
        table.string("token_type", 32).notNullable();
        table.text("token").notNullable();
    });

    // ─── guilds ────────────────────────────────────────────────────────────────
    await knex.schema.createTableIfNotExists("guilds", (table) => {
        table.increments("id");
        table.string("guild_Id", 20).notNullable().unique();
        table.string("name", 100);
        table.string("region", 50);
        table.string("iconURL", 512);
        table.string("guild_bg", 512);
        table.bigInteger("createdTimestamp");
        table.tinyint("is_private").defaultTo(0);
        table.string("owner_Id", 20);
    });

    // ─── guilds_channels ───────────────────────────────────────────────────────
    await knex.schema.createTableIfNotExists("guilds_channels", (table) => {
        table.increments("id");
        table.string("channel_id", 20).notNullable();
        table.string("guild_id", 20).notNullable();
        table.string("parent_id", 20).nullable();
        table.string("name", 100);
        table.string("type", 32);
        table.integer("position").defaultTo(0);
        table.bigInteger("created_timestamp");
        table.bigInteger("updated_timestamp");
        table.bigInteger("created_at");
        table.tinyint("is_deleted").defaultTo(0);
        table.tinyint("is_hidden").defaultTo(0);
        table.unique(["channel_id", "guild_id"]);
    });

    // ─── members ───────────────────────────────────────────────────────────────
    await knex.schema.createTableIfNotExists("members", (table) => {
        table.increments("id");
        table.string("guild_id", 20).notNullable();
        table.string("user_id", 20).notNullable();
        table.string("username", 64);
        table.string("nickname", 64).nullable();
        table.string("avatar", 512).nullable();
        table.string("avatar_id", 64).nullable();
        table.string("discriminator", 8).nullable();
        table.tinyint("is_bot").defaultTo(0);
        table.tinyint("is_admin").defaultTo(0);
        table.tinyint("is_vip").defaultTo(0);
        table.tinyint("left").defaultTo(0);
        table.bigInteger("account_created_timestamp").nullable();
        table.bigInteger("leave_timestamp").nullable();
        table.bigInteger("joined_timestamp").nullable();
        table.unique(["guild_id", "user_id"]);
    });

    // ─── members_actions ───────────────────────────────────────────────────────
    await knex.schema.createTableIfNotExists("members_actions", (table) => {
        table.increments("id");
        table.string("guild_id", 20).notNullable();
        table.string("user_id", 20).notNullable();
        table.string("type", 32).notNullable();
        table.text("new_value").nullable();
        table.text("old_value").nullable();
        table.bigInteger("create_timestamp").notNullable();
        table.index(["guild_id", "user_id"]);
    });

    // ─── auto_purge_settings ───────────────────────────────────────────────────
    await knex.schema.createTableIfNotExists("auto_purge_settings", (table) => {
        table.increments("id");
        table.string("guild_id", 20).notNullable();
        table.string("channel_id", 20).notNullable();
        table.integer("older_than").unsigned().defaultTo(24).comment("Delete messages older than N hours");
        table.unique(["guild_id", "channel_id"]);
    });

    // ─── auto_purge_messages ───────────────────────────────────────────────────
    await knex.schema.createTableIfNotExists("auto_purge_messages", (table) => {
        table.string("message_id", 20).primary();
        table.string("guild_id", 20).notNullable();
        table.string("channel_id", 20).notNullable();
        table.bigInteger("create_timestamp").notNullable();
        table.index(["guild_id", "channel_id", "create_timestamp"]);
    });

    // ─── message_counter_guild_settings ────────────────────────────────────────
    await knex.schema.createTableIfNotExists("message_counter_guild_settings", (table) => {
        table.string("guild_id", 20).primary();
        table.boolean("enabled").defaultTo(false);
        table.boolean("is_hidden").defaultTo(false);
        table.boolean("bots").defaultTo(false);
        table.string("listing", 16).defaultTo("all").comment("all | whitelist | blacklist");
    });

    // ─── message_counter_channel_list ──────────────────────────────────────────
    await knex.schema.createTableIfNotExists("message_counter_channel_list", (table) => {
        table.string("guild_id", 20).notNullable();
        table.string("channel_id", 20).notNullable();
        table.primary(["guild_id", "channel_id"]);
    });

    // ─── message_counter  (user hourly data, columns 0-23 for each hour) ───────
    const hourColumns = Array.from({ length: 24 }, (_, i) => String(i));
    await knex.schema.createTableIfNotExists("message_counter", (table) => {
        table.string("user_id", 20).notNullable();
        table.string("guild_id", 20).notNullable();
        table.string("ymd", 10).notNullable().comment("YYYYMMDD date string");
        hourColumns.forEach((h) => table.integer(h).unsigned().defaultTo(0));
        table.primary(["user_id", "guild_id", "ymd"]);
    });

    // ─── message_counter_guilds  (guild hourly totals) ─────────────────────────
    await knex.schema.createTableIfNotExists("message_counter_guilds", (table) => {
        table.string("guild_id", 20).notNullable();
        table.string("ymd", 10).notNullable().comment("YYYYMMDD date string");
        hourColumns.forEach((h) => table.integer(h).unsigned().defaultTo(0));
        table.primary(["guild_id", "ymd"]);
    });

    // ─── message_counter_user_stats ────────────────────────────────────────────
    await knex.schema.createTableIfNotExists("message_counter_user_stats", (table) => {
        table.string("user_id", 20).notNullable();
        table.string("guild_id", 20).notNullable();
        table.integer("total_messages").unsigned().defaultTo(0);
        table.integer("total_words").unsigned().defaultTo(0);
        table.integer("total_chars").unsigned().defaultTo(0);
        table.integer("total_attachments").unsigned().defaultTo(0);
        table.bigInteger("last_message_timestamp").nullable();
        table.bigInteger("created_timestamp").notNullable();
        table.primary(["user_id", "guild_id"]);
    });

    // ─── notifier_logs_channels ────────────────────────────────────────────────
    await knex.schema.createTableIfNotExists("notifier_logs_channels", (table) => {
        table.increments("id");
        table.string("guild_id", 20).notNullable();
        table.string("channel_id", 20).notNullable();
        table.string("type", 32).notNullable().comment("message_delete | voice_change | guild_left");
        table.bigInteger("created_timestamp").notNullable();
        table.bigInteger("modified_timestamp").notNullable();
        table.unique(["guild_id", "type"]);
    });

    // ─── notifier_users_dm_notifications ───────────────────────────────────────
    await knex.schema.createTableIfNotExists("notifier_users_dm_notifications", (table) => {
        table.increments("id");
        table.string("guild_id", 20).notNullable();
        table.string("user_id", 20).notNullable();
        table.string("type", 32).notNullable().comment("message_delete | voice_change | guild_left");
        table.boolean("enabled").defaultTo(true);
        table.bigInteger("created_timestamp").notNullable();
        table.unique(["guild_id", "user_id", "type"]);
    });

    // ─── quotes_guild_settings ─────────────────────────────────────────────────
    await knex.schema.createTableIfNotExists("quotes_guild_settings", (table) => {
        table.string("guild_id", 20).primary();
        table.boolean("enabled").defaultTo(false);
    });

    // ─── quotes ────────────────────────────────────────────────────────────────
    await knex.schema.createTableIfNotExists("quotes", (table) => {
        table.increments("id");
        table.string("guild_id", 20).notNullable();
        table.integer("quote_guild_position").unsigned().notNullable();
        table.string("user_id", 20).notNullable();
        table.json("data");
        table.boolean("hidden").defaultTo(false);
        table.bigInteger("created_timestamp").notNullable();
        table.unique(["guild_id", "quote_guild_position"]);
        table.index(["guild_id", "hidden"]);
    });

    // ─── link_changer_domains ──────────────────────────────────────────────────
    await knex.schema.createTableIfNotExists("link_changer_domains", (table) => {
        table.increments("id");
        table.string("guild_id", 20).notNullable();
        table.string("type", 16).defaultTo("reply").comment("reply | delete");
        table.boolean("remove_text").defaultTo(false);
        table.string("domain", 128).notNullable();
        table.string("domain_change_to", 128).notNullable();
        table.string("tld", 32).notNullable();
        table.string("tld_change_to", 32).notNullable();
        table.boolean("check_embed").defaultTo(false);
        table.boolean("bots").defaultTo(false);
        table.boolean("on").defaultTo(true);
        table.index(["guild_id", "on"]);
    });

    // ─── memento_data  (reminders) ─────────────────────────────────────────────
    await knex.schema.createTableIfNotExists("memento_data", (table) => {
        table.increments("id");
        table.string("user_id", 20).notNullable();
        table.string("guild_id", 20).nullable();
        table.string("channel_id", 20).notNullable();
        table.string("message_id", 20).notNullable();
        table.text("message_link");
        table.string("type", 16).defaultTo("guild").comment("guild | dm");
        table.text("additional_text");
        table.boolean("is_active").defaultTo(true);
        table.bigInteger("created_timestamp").notNullable();
        table.bigInteger("fulfillment_timestamp").notNullable();
        table.index(["is_active", "fulfillment_timestamp"]);
        table.index(["user_id", "is_active"]);
    });
}

export async function down(knex: Knex): Promise<void> {
    const tables = [
        "memento_data",
        "link_changer_domains",
        "quotes",
        "quotes_guild_settings",
        "notifier_users_dm_notifications",
        "notifier_logs_channels",
        "message_counter_user_stats",
        "message_counter_guilds",
        "message_counter",
        "message_counter_channel_list",
        "message_counter_guild_settings",
        "auto_purge_messages",
        "auto_purge_settings",
        "members_actions",
        "members",
        "guilds_channels",
        "guilds",
        "api_tokens",
        "modules_settings",
    ];
    for (const table of tables) {
        await knex.schema.dropTableIfExists(table);
    }
}
