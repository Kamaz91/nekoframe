import {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ChannelSelectMenuBuilder,
    ChannelType,
    EmbedBuilder,
    Guild,
    StringSelectMenuBuilder,
} from "discord.js";
import { settingsManager } from "../../../core/Settings.js";
import type { ConfigModules } from "../../../types/config.js";
import type { AutoPurge } from "../../AutoPurge/Types/autoPurge.js";
import type { MessageCounter } from "../../MessageCounter/Types/messageCounter.js";
import type { Notifier } from "../../Notifier/Types/notifier.js";

export type LCDomainRaw = {
    id: number;
    domain: string;
    tld: string;
    domain_change_to: string;
    tld_change_to: string;
    on: boolean;
    type: string;
};

export type ModuleName = keyof ConfigModules;

export const MODULE_NAMES: ModuleName[] = [
    "AutoPurge",
    "MessageCounter",
    "Notifier",
    "Quotes",
    "LinkChanger",
];

const MODULE_LABELS: Record<ModuleName, string> = {
    AutoPurge: "🗑️ AutoPurge",
    MessageCounter: "📊 MessageCounter",
    Notifier: "🔔 Notifier",
    Quotes: "💬 Quotes",
    LinkChanger: "🔗 LinkChanger",
};

// ──────────────────────────────────────────────────────────────────────────────
// Helper: resolve a channel ID against the guild, return a safe display string
// ──────────────────────────────────────────────────────────────────────────────
function safeChannel(channelId: string | null | undefined, guild: Guild): string {
    if (!channelId) return "*(not set)*";
    const ch = guild.channels.cache.get(channelId);
    return ch ? `<#${channelId}>` : `~~<#${channelId}>~~ *(deleted)*`;
}

// ──────────────────────────────────────────────────────────────────────────────
// Main settings embed (module list)
// ──────────────────────────────────────────────────────────────────────────────
export async function buildMainEmbed(guild: Guild): Promise<EmbedBuilder> {
    const embed = new EmbedBuilder()
        .setTitle("⚙️ Server Settings")
        .setDescription("Select a module below to view and edit its settings.")
        .setColor("#5865F2")
        .setFooter({ text: guild.name, iconURL: guild.iconURL() ?? undefined })
        .setTimestamp();

    for (const name of MODULE_NAMES) {
        let status = "❔ *unknown*";
        try {
            if (settingsManager.hasGuild(guild.id)) {
                const enabled = settingsManager.isModuleEnabled(guild.id, name);
                status = enabled ? "✅ Enabled" : "❌ Disabled";
            }
        } catch (_) { /* module not registered */ }
        embed.addFields({ name: MODULE_LABELS[name], value: status, inline: true });
    }

    return embed;
}

// ──────────────────────────────────────────────────────────────────────────────
// Module-specific embeds
// ──────────────────────────────────────────────────────────────────────────────
export async function buildModuleEmbed(
    moduleName: ModuleName,
    guild: Guild
): Promise<EmbedBuilder> {
    const embed = new EmbedBuilder()
        .setTitle(`${MODULE_LABELS[moduleName]} — settings`)
        .setColor("#5865F2")
        .setFooter({ text: guild.name, iconURL: guild.iconURL() ?? undefined })
        .setTimestamp();

    let enabled = false;
    try {
        enabled = settingsManager.isModuleEnabled(guild.id, moduleName);
    } catch (_) { /* ignore */ }

    embed.setDescription(`**Status:** ${enabled ? "✅ Enabled" : "❌ Disabled"}`);

    switch (moduleName) {
        case "AutoPurge": {
            const data = await settingsManager.getModule(guild.id, "AutoPurge").getData().catch(() => null);
            if (!data) {
                embed.addFields({ name: "Error", value: "Failed to load module data." });
                break;
            }
            if (data.channels.size === 0) {
                embed.addFields({ name: "Channels", value: "*No channels configured*" });
            } else {
                const lines: string[] = [];
                for (const [chId, cfg] of data.channels) {
                    lines.push(`${safeChannel(chId, guild)} — older than **${cfg.older_than}h**`);
                }
                embed.addFields({ name: "Auto-purge channels", value: lines.join("\n") });
            }
            break;
        }

        case "MessageCounter": {
            const data = await settingsManager.getModule(guild.id, "MessageCounter").getData().catch(() => null);
            if (!data) {
                embed.addFields({ name: "Error", value: "Failed to load module data." });
                break;
            }
            embed.addFields(
                { name: "Count Bots", value: data.bots ? "✅ Yes" : "❌ No", inline: true },
                { name: "Hidden", value: data.hidden ? "✅ Yes" : "❌ No", inline: true },
                { name: "Listing Type", value: `\`${data.listing.type}\``, inline: true },
            );
            if (data.listing.channels.size > 0) {
                const chList = [...data.listing.channels.keys()]
                    .map((id) => safeChannel(id, guild))
                    .join("\n");
                embed.addFields({ name: `Channels (${data.listing.type})`, value: chList });
            } else {
                embed.addFields({ name: "Channels", value: "*No channel filters configured*" });
            }
            break;
        }

        case "Notifier": {
            const data = await settingsManager.getModule(guild.id, "Notifier").getData().catch(() => null);
            if (!data) {
                embed.addFields({ name: "Error", value: "Failed to load module data." });
                break;
            }
            embed.addFields(
                { name: "Message deleted", value: safeChannel(data.messageDelete.channelId, guild), inline: true },
                { name: "Voice channel change", value: safeChannel(data.voiceChange.channelId, guild), inline: true },
                { name: "Member left", value: safeChannel(data.guildLeft.channelId, guild), inline: true },
            );
            const dmUsers = [
                ...data.messageDelete.usersDM,
                ...data.voiceChange.usersDM,
                ...data.guildLeft.usersDM,
            ];
            const uniqueDMUsers = [...new Set(dmUsers)];
            if (uniqueDMUsers.length > 0) {
                embed.addFields({ name: "DM notifications", value: uniqueDMUsers.map((id) => `<@${id}>`).join(", ") });
            }
            break;
        }

        case "Quotes": {
            embed.addFields({ name: "Info", value: "The Quotes module has no additional settings. Use the button below to toggle it on or off." });
            break;
        }

        case "LinkChanger": {
            const data = await settingsManager.getModule(guild.id, "LinkChanger").getData().catch(() => null);
            if (!data) {
                embed.addFields({ name: "Error", value: "Failed to load module data." });
                break;
            }
            if (data.urls.length === 0) {
                embed.addFields({ name: "Domains", value: "*No domains configured*" });
            } else {
                const lines = data.urls
                    .slice(0, 10)
                    .map((u) => `\`${u.domain}.${u.tld}\` → \`${u.domainChangeTo}.${u.tldChangeTo}\` (${u.type})`);
                if (data.urls.length > 10) lines.push(`*(and ${data.urls.length - 10} more...)*`);
                embed.addFields({ name: `Domains (${data.urls.length})`, value: lines.join("\n") });
            }
            break;
        }
    }

    return embed;
}

// ──────────────────────────────────────────────────────────────────────────────
// Button rows builders
// ──────────────────────────────────────────────────────────────────────────────

/** Row of module navigation buttons for the main menu */
export function buildModuleButtons(messageId: string): ActionRowBuilder<ButtonBuilder> {
    const row = new ActionRowBuilder<ButtonBuilder>();
    for (const name of MODULE_NAMES) {
        row.addComponents(
            new ButtonBuilder()
                .setCustomId(`settings-module-${name}:<${messageId}>`)
                .setLabel(MODULE_LABELS[name])
                .setStyle(ButtonStyle.Primary),
        );
    }
    return row;
}

// ── AutoPurge action rows ─────────────────────────────────────────────────────────────────
function buildAPActionRows(
    messageId: string,
    enabled: boolean,
    data: AutoPurge | null,
    guild: Guild,
): ActionRowBuilder<any>[] {
    const toggleRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
            .setCustomId(`settings-toggle-AutoPurge:<${messageId}>`)
            .setLabel(enabled ? "Disable module" : "Enable module")
            .setStyle(enabled ? ButtonStyle.Danger : ButtonStyle.Success),
        new ButtonBuilder()
            .setCustomId(`settings-home:<${messageId}>`)
            .setLabel("← Back to menu")
            .setStyle(ButtonStyle.Secondary),
    );

    if (!data) return [toggleRow];

    const addRow = new ActionRowBuilder<ChannelSelectMenuBuilder>().addComponents(
        new ChannelSelectMenuBuilder()
            .setCustomId(`settings-ap-add-channel:<${messageId}>`)
            .setPlaceholder("Add channel to auto-purge (default: 24h)…")
            .setChannelTypes(ChannelType.GuildText),
    );

    const rows: ActionRowBuilder<any>[] = [toggleRow, addRow];

    if (data.channels.size > 0) {
        const options = [...data.channels.keys()].slice(0, 25).map((chId) => {
            const ch = guild.channels.cache.get(chId);
            const cfg = data.channels.get(chId) as { older_than: number };
            return {
                label: ch ? `#${ch.name} (≥${cfg.older_than}h)` : `#${chId} (≥${cfg.older_than}h)`,
                value: chId,
            };
        });
        rows.push(
            new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
                new StringSelectMenuBuilder()
                    .setCustomId(`settings-ap-remove-channel:<${messageId}>`)
                    .setPlaceholder("Remove channel from auto-purge…")
                    .addOptions(options),
            ),
        );
    }

    return rows;
}

// ── Notifier action rows ─────────────────────────────────────────────────────────────────
function buildNotifierActionRows(
    messageId: string,
    enabled: boolean,
    data: Notifier | null,
): ActionRowBuilder<any>[] {
    const toggleRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
            .setCustomId(`settings-toggle-Notifier:<${messageId}>`)
            .setLabel(enabled ? "Disable module" : "Enable module")
            .setStyle(enabled ? ButtonStyle.Danger : ButtonStyle.Success),
        new ButtonBuilder()
            .setCustomId(`settings-home:<${messageId}>`)
            .setLabel("← Back to menu")
            .setStyle(ButtonStyle.Secondary),
    );

    if (!data) return [toggleRow];

    const msgDeleteRow = new ActionRowBuilder<ChannelSelectMenuBuilder>().addComponents(
        new ChannelSelectMenuBuilder()
            .setCustomId(`settings-notifier-set-message-delete:<${messageId}>`)
            .setPlaceholder(data.messageDelete.channelId ? `Message deleted log: <#${data.messageDelete.channelId}>` : "Set: Message deleted log channel…")
            .setChannelTypes(ChannelType.GuildText),
    );

    const voiceChangeRow = new ActionRowBuilder<ChannelSelectMenuBuilder>().addComponents(
        new ChannelSelectMenuBuilder()
            .setCustomId(`settings-notifier-set-voice-change:<${messageId}>`)
            .setPlaceholder(data.voiceChange.channelId ? `Voice change log: <#${data.voiceChange.channelId}>` : "Set: Voice change log channel…")
            .setChannelTypes(ChannelType.GuildText),
    );

    const guildLeftRow = new ActionRowBuilder<ChannelSelectMenuBuilder>().addComponents(
        new ChannelSelectMenuBuilder()
            .setCustomId(`settings-notifier-set-guild-left:<${messageId}>`)
            .setPlaceholder(data.guildLeft.channelId ? `Member left log: <#${data.guildLeft.channelId}>` : "Set: Member left log channel…")
            .setChannelTypes(ChannelType.GuildText),
    );

    const clearRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
            .setCustomId(`settings-notifier-clear-message-delete:<${messageId}>`)
            .setLabel("Clear msg-delete")
            .setStyle(ButtonStyle.Danger)
            .setDisabled(!data.messageDelete.channelId),
        new ButtonBuilder()
            .setCustomId(`settings-notifier-clear-voice-change:<${messageId}>`)
            .setLabel("Clear voice-change")
            .setStyle(ButtonStyle.Danger)
            .setDisabled(!data.voiceChange.channelId),
        new ButtonBuilder()
            .setCustomId(`settings-notifier-clear-guild-left:<${messageId}>`)
            .setLabel("Clear member-left")
            .setStyle(ButtonStyle.Danger)
            .setDisabled(!data.guildLeft.channelId),
    );

    return [toggleRow, msgDeleteRow, voiceChangeRow, guildLeftRow, clearRow];
}

// ── LinkChanger action rows ─────────────────────────────────────────────────────────────────
function buildLCActionRows(
    messageId: string,
    enabled: boolean,
    domains: LCDomainRaw[],
): ActionRowBuilder<any>[] {
    const toggleRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
            .setCustomId(`settings-toggle-LinkChanger:<${messageId}>`)
            .setLabel(enabled ? "Disable module" : "Enable module")
            .setStyle(enabled ? ButtonStyle.Danger : ButtonStyle.Success),
        new ButtonBuilder()
            .setCustomId(`settings-home:<${messageId}>`)
            .setLabel("← Back to menu")
            .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId(`settings-lc-add-domain:<${messageId}>`)
            .setLabel("+ Add domain")
            .setStyle(ButtonStyle.Primary),
    );

    const rows: ActionRowBuilder<any>[] = [toggleRow];

    if (domains.length > 0) {
        const options = domains.slice(0, 25).map((d) => ({
            label: `${d.domain}.${d.tld} → ${d.domain_change_to}.${d.tld_change_to}`,
            description: `${d.type} | ${d.on ? "enabled" : "disabled"}`,
            value: String(d.id),
            emoji: d.on ? { name: "✅" } : { name: "❌" },
        }));

        rows.push(
            new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
                new StringSelectMenuBuilder()
                    .setCustomId(`settings-lc-toggle-domain:<${messageId}>`)
                    .setPlaceholder("Toggle domain on/off…")
                    .addOptions(options),
            ),
            new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
                new StringSelectMenuBuilder()
                    .setCustomId(`settings-lc-remove-domain:<${messageId}>`)
                    .setPlaceholder("Remove domain…")
                    .addOptions(options),
            ),
        );
    }

    return rows;
}

// ── MessageCounter-specific action rows ──────────────────────────────────────
function buildMCActionRows(
    messageId: string,
    currentlyEnabled: boolean,
    data: MessageCounter | null,
    guild: Guild
): ActionRowBuilder<any>[] {
    // Row 0: toggle module + back
    const toggleRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
            .setCustomId(`settings-toggle-MessageCounter:<${messageId}>`)
            .setLabel(currentlyEnabled ? "Disable module" : "Enable module")
            .setStyle(currentlyEnabled ? ButtonStyle.Danger : ButtonStyle.Success),
        new ButtonBuilder()
            .setCustomId(`settings-home:<${messageId}>`)
            .setLabel("← Back to menu")
            .setStyle(ButtonStyle.Secondary),
    );

    if (!data) return [toggleRow];

    const nextType = data.listing.type === "all" ? "whitelist"
        : data.listing.type === "whitelist" ? "blacklist"
        : "all";

    // Row 1: per-setting toggles
    const settingsRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
            .setCustomId(`settings-mc-toggle-bots:<${messageId}>`)
            .setLabel(`Count Bots: ${data.bots ? "✅ Yes" : "❌ No"}`)
            .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId(`settings-mc-toggle-hidden:<${messageId}>`)
            .setLabel(`Hidden: ${data.hidden ? "✅ Yes" : "❌ No"}`)
            .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId(`settings-mc-cycle-listing:<${messageId}>`)
            .setLabel(`Listing: ${data.listing.type} → ${nextType}`)
            .setStyle(ButtonStyle.Primary),
    );

    // Row 2: add channel select menu
    const addRow = new ActionRowBuilder<ChannelSelectMenuBuilder>().addComponents(
        new ChannelSelectMenuBuilder()
            .setCustomId(`settings-mc-add-channel:<${messageId}>`)
            .setPlaceholder("Add channel to list…")
            .setChannelTypes(ChannelType.GuildText),
    );

    const rows: ActionRowBuilder<any>[] = [toggleRow, settingsRow, addRow];

    // Row 3: remove channel select menu (only when channels exist)
    if (data.listing.channels.size > 0) {
        const options = [...data.listing.channels.keys()].slice(0, 25).map((id) => {
            const ch = guild.channels.cache.get(id);
            return { label: ch ? `#${ch.name}` : `#${id}`, value: id };
        });
        rows.push(
            new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
                new StringSelectMenuBuilder()
                    .setCustomId(`settings-mc-remove-channel:<${messageId}>`)
                    .setPlaceholder("Remove channel from list…")
                    .addOptions(options),
            ),
        );
    }

    return rows;
}

/** Rows of action components for a module view (toggle + back, plus module-specific controls) */
export function buildModuleActionButtons(
    moduleName: ModuleName,
    messageId: string,
    currentlyEnabled: boolean,
    moduleData?: any,
    guild?: Guild
): ActionRowBuilder<any>[] {
    switch (moduleName) {
        case "MessageCounter":
            return buildMCActionRows(messageId, currentlyEnabled, moduleData ?? null, guild!);
        case "AutoPurge":
            return buildAPActionRows(messageId, currentlyEnabled, moduleData ?? null, guild!);
        case "Notifier":
            return buildNotifierActionRows(messageId, currentlyEnabled, moduleData ?? null);
        case "LinkChanger":
            return buildLCActionRows(messageId, currentlyEnabled, moduleData ?? []);
        default:
            return [
                new ActionRowBuilder<ButtonBuilder>().addComponents(
                    new ButtonBuilder()
                        .setCustomId(`settings-toggle-${moduleName}:<${messageId}>`)
                        .setLabel(currentlyEnabled ? "Disable module" : "Enable module")
                        .setStyle(currentlyEnabled ? ButtonStyle.Danger : ButtonStyle.Success),
                    new ButtonBuilder()
                        .setCustomId(`settings-home:<${messageId}>`)
                        .setLabel("← Back to menu")
                        .setStyle(ButtonStyle.Secondary),
                ),
            ];
    }
}
