import {
    ActionRowBuilder,
    ButtonInteraction,
    ChannelSelectMenuInteraction,
    MessageComponentInteraction,
    MessageFlags,
    ModalBuilder,
    ModalSubmitInteraction,
    StringSelectMenuInteraction,
    TextInputBuilder,
    TextInputStyle,
} from "discord.js";
import { settingsManager } from "../../../core/Settings.js";
import { Database } from "../../../services/database/index.js";
import {
    buildMainEmbed,
    buildModuleButtons,
    buildModuleEmbed,
    buildModuleActionButtons,
    LCDomainRaw,
    ModuleName,
} from "../Helpers/embeds.js";
import logger from "../../../services/logger/index.js";

// ──────────────────────────────────────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────────────────────────────────────
function getMessageId(interaction: ButtonInteraction | MessageComponentInteraction, id?: string): string {
    return id ?? interaction.message.id;
}

async function failSafe(interaction: ButtonInteraction | MessageComponentInteraction, reason: string) {
    logger.warn(`[Settings] Guard failed: ${reason}`);
    await interaction.reply({
        content: `❌ ${reason}`,
        flags: [MessageFlags.Ephemeral],
    }).catch(() => null);
}

function checkGuild(interaction: ButtonInteraction | MessageComponentInteraction): boolean {
    return interaction.inGuild() && !!interaction.guild;
}

function checkAdmin(interaction: ButtonInteraction | MessageComponentInteraction): boolean {
    return interaction.memberPermissions?.has(BigInt(0x8)) ?? false;
}

// ─────────────────────────────────────────────────────────────────────────────
type ComponentInteraction = ButtonInteraction | ChannelSelectMenuInteraction | StringSelectMenuInteraction;

// Generic module data fetcher for action row building
async function getModuleActionData(moduleName: ModuleName, guildId: string): Promise<any> {
    switch (moduleName) {
        case "MessageCounter":
        case "AutoPurge":
        case "Notifier":
            return settingsManager.getModule(guildId, moduleName).getData().catch(() => null);
        case "LinkChanger":
            return Database().table("link_changer_domains").where("guild_id", guildId).catch(() => []);
        default:
            return null;
    }
}

// Shared helper: refresh and update any module view
async function refreshModuleView(
    interaction: ComponentInteraction,
    messageId: string,
    moduleName: ModuleName,
) {
    const guild = interaction.guild!;
    const guildId = guild.id;
    const mod = settingsManager.getModule(guildId, moduleName);
    await mod.refreshData().catch(() => {});
    const enabled = mod.isEnabled();
    const moduleData = await getModuleActionData(moduleName, guildId);
    const embed = await buildModuleEmbed(moduleName, guild);
    const actionRows = buildModuleActionButtons(moduleName, messageId, enabled, moduleData, guild);
    await interaction.update({ embeds: [embed], components: actionRows });
}

// Ensure message_counter_guild_settings row exists for this guild
async function ensureMCSettingsRow(guildId: string) {
    await Database()
        .table("message_counter_guild_settings")
        .insert({ guild_id: guildId, enabled: 0, is_hidden: 0, bots: 0, listing: "all" })
        .onConflict("guild_id")
        .ignore();
}

// ──────────────────────────────────────────────────────────────────────────────
// Home button
// ──────────────────────────────────────────────────────────────────────────────
export async function homeHandler(interaction: ButtonInteraction, id?: string) {
    if (!checkAdmin(interaction)) return failSafe(interaction, "You need **Administrator** permissions.");
    if (!checkGuild(interaction)) return failSafe(interaction, "This command is only available in servers.");

    const messageId = getMessageId(interaction, id);
    try {
        const embed = await buildMainEmbed(interaction.guild!);
        await interaction.update({ embeds: [embed], components: [buildModuleButtons(messageId)] });
    } catch (error) {
        logger.error("[Settings] homeHandler error");
        logger.error(error);
        await interaction.update({ content: "❌ Failed to load the settings menu.", embeds: [], components: [] });
    }
}

// ──────────────────────────────────────────────────────────────────────────────
// Module view button
// ──────────────────────────────────────────────────────────────────────────────
export async function moduleViewHandler(
    interaction: ButtonInteraction,
    id: string | undefined,
    moduleName: ModuleName
) {
    if (!checkAdmin(interaction)) return failSafe(interaction, "You need **Administrator** permissions.");
    if (!checkGuild(interaction)) return failSafe(interaction, "This command is only available in servers.");

    const messageId = getMessageId(interaction, id);
    const guild = interaction.guild!;
    const guildId = guild.id;

    try {
        if (!settingsManager.hasGuild(guildId)) {
            return failSafe(interaction, "This server is not yet initialised. Please try again in a moment.");
        }

        await settingsManager.getModule(guildId, moduleName).refreshData().catch((err) => {
            logger.warn(`[Settings] Could not refresh ${moduleName} data: ${err}`);
        });

        let enabled = false;
        try { enabled = settingsManager.isModuleEnabled(guildId, moduleName); } catch (_) {}

        const moduleData = await getModuleActionData(moduleName, guildId);

        const embed = await buildModuleEmbed(moduleName, guild);
        const actionRows = buildModuleActionButtons(moduleName, messageId, enabled, moduleData, guild);
        await interaction.update({ embeds: [embed], components: actionRows });
    } catch (error) {
        logger.error(`[Settings] moduleViewHandler error for ${moduleName}`);
        logger.error(error);
        await interaction.update({ content: "❌ Failed to load module settings.", embeds: [], components: [] });
    }
}

// ──────────────────────────────────────────────────────────────────────────────
// Toggle module enabled/disabled
// ──────────────────────────────────────────────────────────────────────────────
export async function toggleHandler(
    interaction: ButtonInteraction,
    id: string | undefined,
    moduleName: ModuleName
) {
    if (!checkAdmin(interaction)) return failSafe(interaction, "You need **Administrator** permissions.");
    if (!checkGuild(interaction)) return failSafe(interaction, "This command is only available in servers.");

    const messageId = getMessageId(interaction, id);
    const guild = interaction.guild!;
    const guildId = guild.id;

    try {
        if (!settingsManager.hasGuild(guildId)) {
            return failSafe(interaction, "This server is not yet initialised. Please try again in a moment.");
        }

        const module = settingsManager.getModule(guildId, moduleName);
        const newState = !module.isEnabled();
        await module.changeModuleState(newState);
        await module.refreshData().catch((err) => {
            logger.warn(`[Settings] Could not refresh ${moduleName} after toggle: ${err}`);
        });

        logger.info(`[Settings] Guild ${guildId}: ${moduleName} → ${newState ? "ENABLED" : "DISABLED"}`);

        const moduleData = await getModuleActionData(moduleName, guildId);

        const embed = await buildModuleEmbed(moduleName, guild);
        const actionRows = buildModuleActionButtons(moduleName, messageId, newState, moduleData, guild);
        await interaction.update({ embeds: [embed], components: actionRows });
    } catch (error) {
        logger.error(`[Settings] toggleHandler error for ${moduleName}`);
        logger.error(error);
        await interaction.update({ content: "❌ Failed to change module state.", embeds: [], components: [] });
    }
}

// ──────────────────────────────────────────────────────────────────────────────
// MessageCounter — toggle Count Bots
// ──────────────────────────────────────────────────────────────────────────────
export async function mcToggleBotsHandler(interaction: ButtonInteraction, id?: string) {
    if (!checkAdmin(interaction)) return failSafe(interaction, "You need **Administrator** permissions.");
    if (!checkGuild(interaction)) return failSafe(interaction, "This command is only available in servers.");

    const messageId = getMessageId(interaction, id);
    const guildId = interaction.guild!.id;

    try {
        await ensureMCSettingsRow(guildId);
        const current = await Database().table("message_counter_guild_settings").where("guild_id", guildId).first();
        const newVal = current?.bots ? 0 : 1;
        await Database().table("message_counter_guild_settings").where("guild_id", guildId).update({ bots: newVal });
        logger.info(`[Settings] Guild ${guildId}: MC bots → ${newVal}`);
        await refreshModuleView(interaction, messageId, "MessageCounter");
    } catch (error) {
        logger.error("[Settings] mcToggleBotsHandler error");
        logger.error(error);
        await interaction.update({ content: "❌ Failed to update setting.", embeds: [], components: [] });
    }
}

// ──────────────────────────────────────────────────────────────────────────────
// MessageCounter — toggle Hidden
// ──────────────────────────────────────────────────────────────────────────────
export async function mcToggleHiddenHandler(interaction: ButtonInteraction, id?: string) {
    if (!checkAdmin(interaction)) return failSafe(interaction, "You need **Administrator** permissions.");
    if (!checkGuild(interaction)) return failSafe(interaction, "This command is only available in servers.");

    const messageId = getMessageId(interaction, id);
    const guildId = interaction.guild!.id;

    try {
        await ensureMCSettingsRow(guildId);
        const current = await Database().table("message_counter_guild_settings").where("guild_id", guildId).first();
        const newVal = current?.is_hidden ? 0 : 1;
        await Database().table("message_counter_guild_settings").where("guild_id", guildId).update({ is_hidden: newVal });
        logger.info(`[Settings] Guild ${guildId}: MC hidden → ${newVal}`);
        await refreshModuleView(interaction, messageId, "MessageCounter");
    } catch (error) {
        logger.error("[Settings] mcToggleHiddenHandler error");
        logger.error(error);
        await interaction.update({ content: "❌ Failed to update setting.", embeds: [], components: [] });
    }
}

// ──────────────────────────────────────────────────────────────────────────────
// MessageCounter — cycle listing type (all → whitelist → blacklist → all)
// ──────────────────────────────────────────────────────────────────────────────
export async function mcCycleListingHandler(interaction: ButtonInteraction, id?: string) {
    if (!checkAdmin(interaction)) return failSafe(interaction, "You need **Administrator** permissions.");
    if (!checkGuild(interaction)) return failSafe(interaction, "This command is only available in servers.");

    const messageId = getMessageId(interaction, id);
    const guildId = interaction.guild!.id;

    try {
        await ensureMCSettingsRow(guildId);
        const current = await Database().table("message_counter_guild_settings").where("guild_id", guildId).first();
        const listing: string = current?.listing ?? "all";
        const nextListing = listing === "all" ? "whitelist" : listing === "whitelist" ? "blacklist" : "all";
        await Database().table("message_counter_guild_settings").where("guild_id", guildId).update({ listing: nextListing });
        logger.info(`[Settings] Guild ${guildId}: MC listing → ${nextListing}`);
        await refreshModuleView(interaction, messageId, "MessageCounter");
    } catch (error) {
        logger.error("[Settings] mcCycleListingHandler error");
        logger.error(error);
        await interaction.update({ content: "❌ Failed to update listing type.", embeds: [], components: [] });
    }
}

// ──────────────────────────────────────────────────────────────────────────────
// MessageCounter — add channel to list
// ──────────────────────────────────────────────────────────────────────────────
export async function mcAddChannelHandler(interaction: ChannelSelectMenuInteraction, id?: string) {
    if (!checkAdmin(interaction)) return failSafe(interaction, "You need **Administrator** permissions.");
    if (!checkGuild(interaction)) return failSafe(interaction, "This command is only available in servers.");

    const messageId = getMessageId(interaction, id);
    const guildId = interaction.guild!.id;
    const channelId = interaction.values[0];

    try {
        await Database()
            .table("message_counter_channel_list")
            .insert({ guild_id: guildId, channel_id: channelId })
            .onConflict(["guild_id", "channel_id"])
            .ignore();
        logger.info(`[Settings] Guild ${guildId}: MC channel added ${channelId}`);
        await refreshModuleView(interaction, messageId, "MessageCounter");
    } catch (error) {
        logger.error("[Settings] mcAddChannelHandler error");
        logger.error(error);
        await interaction.update({ content: "❌ Failed to add channel.", embeds: [], components: [] });
    }
}

// ──────────────────────────────────────────────────────────────────────────────
// MessageCounter — remove channel from list
// ──────────────────────────────────────────────────────────────────────────────
export async function mcRemoveChannelHandler(interaction: StringSelectMenuInteraction, id?: string) {
    if (!checkAdmin(interaction)) return failSafe(interaction, "You need **Administrator** permissions.");
    if (!checkGuild(interaction)) return failSafe(interaction, "This command is only available in servers.");

    const messageId = getMessageId(interaction, id);
    const guildId = interaction.guild!.id;
    const channelId = interaction.values[0];

    try {
        await Database()
            .table("message_counter_channel_list")
            .where({ guild_id: guildId, channel_id: channelId })
            .delete();
        logger.info(`[Settings] Guild ${guildId}: MC channel removed ${channelId}`);
        await refreshModuleView(interaction, messageId, "MessageCounter");
    } catch (error) {
        logger.error("[Settings] mcRemoveChannelHandler error");
        logger.error(error);
        await interaction.update({ content: "❌ Failed to remove channel.", embeds: [], components: [] });
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// AutoPurge — add channel (default older_than = 24h)
// ─────────────────────────────────────────────────────────────────────────────
export async function apAddChannelHandler(interaction: ChannelSelectMenuInteraction, id?: string) {
    if (!checkAdmin(interaction)) return failSafe(interaction, "You need **Administrator** permissions.");
    if (!checkGuild(interaction)) return failSafe(interaction, "This command is only available in servers.");

    const messageId = getMessageId(interaction, id);
    const guildId = interaction.guild!.id;
    const channelId = interaction.values[0];

    try {
        await Database()
            .table("auto_purge_settings")
            .insert({ guild_id: guildId, channel_id: channelId, older_than: 24 })
            .onConflict(["guild_id", "channel_id"])
            .ignore();
        logger.info(`[Settings] Guild ${guildId}: AP channel added ${channelId}`);
        await refreshModuleView(interaction, messageId, "AutoPurge");
    } catch (error) {
        logger.error("[Settings] apAddChannelHandler error");
        logger.error(error);
        await interaction.update({ content: "❌ Failed to add channel.", embeds: [], components: [] });
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// AutoPurge — remove channel
// ─────────────────────────────────────────────────────────────────────────────
export async function apRemoveChannelHandler(interaction: StringSelectMenuInteraction, id?: string) {
    if (!checkAdmin(interaction)) return failSafe(interaction, "You need **Administrator** permissions.");
    if (!checkGuild(interaction)) return failSafe(interaction, "This command is only available in servers.");

    const messageId = getMessageId(interaction, id);
    const guildId = interaction.guild!.id;
    const channelId = interaction.values[0];

    try {
        await Database()
            .table("auto_purge_settings")
            .where({ guild_id: guildId, channel_id: channelId })
            .delete();
        logger.info(`[Settings] Guild ${guildId}: AP channel removed ${channelId}`);
        await refreshModuleView(interaction, messageId, "AutoPurge");
    } catch (error) {
        logger.error("[Settings] apRemoveChannelHandler error");
        logger.error(error);
        await interaction.update({ content: "❌ Failed to remove channel.", embeds: [], components: [] });
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Notifier — set / clear log channel (factory helpers)
// ─────────────────────────────────────────────────────────────────────────────
type LogsType = "message_delete" | "voice_change" | "guild_left";

function makeNotifierSetHandler(logType: LogsType) {
    return async function (interaction: ChannelSelectMenuInteraction, id?: string) {
        if (!checkAdmin(interaction)) return failSafe(interaction, "You need **Administrator** permissions.");
        if (!checkGuild(interaction)) return failSafe(interaction, "This command is only available in servers.");

        const messageId = getMessageId(interaction, id);
        const guildId = interaction.guild!.id;
        const channelId = interaction.values[0];
        const now = Date.now();

        try {
            await Database()
                .table("notifier_logs_channels")
                .insert({ guild_id: guildId, channel_id: channelId, type: logType, created_timestamp: now, modified_timestamp: now })
                .onConflict(["guild_id", "type"])
                .merge(["channel_id", "modified_timestamp"]);
            logger.info(`[Settings] Guild ${guildId}: Notifier ${logType} → ${channelId}`);
            await refreshModuleView(interaction, messageId, "Notifier");
        } catch (error) {
            logger.error(`[Settings] makeNotifierSetHandler(${logType}) error`);
            logger.error(error);
            await interaction.update({ content: "❌ Failed to set channel.", embeds: [], components: [] });
        }
    };
}

function makeNotifierClearHandler(logType: LogsType) {
    return async function (interaction: ButtonInteraction, id?: string) {
        if (!checkAdmin(interaction)) return failSafe(interaction, "You need **Administrator** permissions.");
        if (!checkGuild(interaction)) return failSafe(interaction, "This command is only available in servers.");

        const messageId = getMessageId(interaction, id);
        const guildId = interaction.guild!.id;

        try {
            await Database()
                .table("notifier_logs_channels")
                .where({ guild_id: guildId, type: logType })
                .delete();
            logger.info(`[Settings] Guild ${guildId}: Notifier ${logType} cleared`);
            await refreshModuleView(interaction, messageId, "Notifier");
        } catch (error) {
            logger.error(`[Settings] makeNotifierClearHandler(${logType}) error`);
            logger.error(error);
            await interaction.update({ content: "❌ Failed to clear channel.", embeds: [], components: [] });
        }
    };
}

export const notifierSetMessageDeleteHandler = makeNotifierSetHandler("message_delete");
export const notifierSetVoiceChangeHandler    = makeNotifierSetHandler("voice_change");
export const notifierSetGuildLeftHandler      = makeNotifierSetHandler("guild_left");

export const notifierClearMessageDeleteHandler = makeNotifierClearHandler("message_delete");
export const notifierClearVoiceChangeHandler   = makeNotifierClearHandler("voice_change");
export const notifierClearGuildLeftHandler     = makeNotifierClearHandler("guild_left");

// ─────────────────────────────────────────────────────────────────────────────
// LinkChanger — toggle domain on/off
// ─────────────────────────────────────────────────────────────────────────────
export async function lcToggleDomainHandler(interaction: StringSelectMenuInteraction, id?: string) {
    if (!checkAdmin(interaction)) return failSafe(interaction, "You need **Administrator** permissions.");
    if (!checkGuild(interaction)) return failSafe(interaction, "This command is only available in servers.");

    const messageId = getMessageId(interaction, id);
    const guildId = interaction.guild!.id;
    const domainId = Number(interaction.values[0]);

    try {
        const current = await Database().table("link_changer_domains").where("id", domainId).first();
        if (!current) return;
        await Database().table("link_changer_domains").where("id", domainId).update({ on: !current.on });
        logger.info(`[Settings] Guild ${guildId}: LC domain ${domainId} toggled → ${!current.on}`);
        await refreshModuleView(interaction, messageId, "LinkChanger");
    } catch (error) {
        logger.error("[Settings] lcToggleDomainHandler error");
        logger.error(error);
        await interaction.update({ content: "❌ Failed to toggle domain.", embeds: [], components: [] });
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// LinkChanger — remove domain
// ─────────────────────────────────────────────────────────────────────────────
export async function lcRemoveDomainHandler(interaction: StringSelectMenuInteraction, id?: string) {
    if (!checkAdmin(interaction)) return failSafe(interaction, "You need **Administrator** permissions.");
    if (!checkGuild(interaction)) return failSafe(interaction, "This command is only available in servers.");

    const messageId = getMessageId(interaction, id);
    const guildId = interaction.guild!.id;
    const domainId = Number(interaction.values[0]);

    try {
        await Database().table("link_changer_domains").where("id", domainId).delete();
        logger.info(`[Settings] Guild ${guildId}: LC domain ${domainId} removed`);
        await refreshModuleView(interaction, messageId, "LinkChanger");
    } catch (error) {
        logger.error("[Settings] lcRemoveDomainHandler error");
        logger.error(error);
        await interaction.update({ content: "❌ Failed to remove domain.", embeds: [], components: [] });
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// LinkChanger — open modal to add a new domain
// ─────────────────────────────────────────────────────────────────────────────
export async function lcAddDomainHandler(interaction: ButtonInteraction, id?: string) {
    if (!checkAdmin(interaction)) return failSafe(interaction, "You need **Administrator** permissions.");
    if (!checkGuild(interaction)) return failSafe(interaction, "This command is only available in servers.");

    const messageId = getMessageId(interaction, id);

    const modal = new ModalBuilder()
        .setCustomId(`settings-lc-add-domain-modal:<${messageId}>`)
        .setTitle("Add Link Changer Domain");

    modal.addComponents(
        new ActionRowBuilder<TextInputBuilder>().addComponents(
            new TextInputBuilder().setCustomId("domain").setLabel("Source domain (e.g. twitter)").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(128),
        ),
        new ActionRowBuilder<TextInputBuilder>().addComponents(
            new TextInputBuilder().setCustomId("tld").setLabel("Source TLD (e.g. com)").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(32),
        ),
        new ActionRowBuilder<TextInputBuilder>().addComponents(
            new TextInputBuilder().setCustomId("domain_change_to").setLabel("Target domain (e.g. fxtwitter)").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(128),
        ),
        new ActionRowBuilder<TextInputBuilder>().addComponents(
            new TextInputBuilder().setCustomId("tld_change_to").setLabel("Target TLD (e.g. com)").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(32),
        ),
        new ActionRowBuilder<TextInputBuilder>().addComponents(
            new TextInputBuilder().setCustomId("type").setLabel("Action type: reply or delete (default: reply)").setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(8).setValue("reply"),
        ),
    );

    await interaction.showModal(modal);
}

// ─────────────────────────────────────────────────────────────────────────────
// LinkChanger — handle modal submission for new domain
// ─────────────────────────────────────────────────────────────────────────────
export async function lcSubmitAddDomainHandler(interaction: ModalSubmitInteraction, id?: string) {
    if (!interaction.inGuild() || !interaction.guild) {
        await interaction.reply({ content: "❌ This command is only available in servers.", flags: [MessageFlags.Ephemeral] });
        return;
    }
    if (!interaction.memberPermissions?.has(BigInt(0x8))) {
        await interaction.reply({ content: "❌ You need **Administrator** permissions.", flags: [MessageFlags.Ephemeral] });
        return;
    }

    const messageId = id ?? "";
    const guild = interaction.guild!;
    const guildId = guild.id;

    const domain        = interaction.fields.getTextInputValue("domain").trim();
    const tld           = interaction.fields.getTextInputValue("tld").trim();
    const domainChangeTo = interaction.fields.getTextInputValue("domain_change_to").trim();
    const tldChangeTo   = interaction.fields.getTextInputValue("tld_change_to").trim();
    const rawType       = interaction.fields.getTextInputValue("type").trim().toLowerCase();
    const type          = rawType === "delete" ? "delete" : "reply";

    try {
        await Database()
            .table("link_changer_domains")
            .insert({
                guild_id: guildId,
                domain,
                tld,
                domain_change_to: domainChangeTo,
                tld_change_to: tldChangeTo,
                type,
                remove_text: false,
                check_embed: false,
                bots: false,
                on: true,
            });
        logger.info(`[Settings] Guild ${guildId}: LC domain added ${domain}.${tld} → ${domainChangeTo}.${tldChangeTo}`);

        const mod = settingsManager.getModule(guildId, "LinkChanger");
        await mod.refreshData().catch(() => {});
        const enabled = mod.isEnabled();
        const domains: LCDomainRaw[] = await Database().table("link_changer_domains").where("guild_id", guildId);
        const embed = await buildModuleEmbed("LinkChanger", guild);
        const actionRows = buildModuleActionButtons("LinkChanger", messageId, enabled, domains, guild);
        // Modal submit can only reply (cannot update original component message)
        await interaction.reply({ embeds: [embed], components: actionRows, flags: [MessageFlags.Ephemeral] });
    } catch (error) {
        logger.error("[Settings] lcSubmitAddDomainHandler error");
        logger.error(error);
        await interaction.reply({ content: "❌ Failed to add domain.", flags: [MessageFlags.Ephemeral] });
    }
}
