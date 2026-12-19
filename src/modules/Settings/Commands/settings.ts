import {
    ButtonInteraction,
    ChannelSelectMenuInteraction,
    ChatInputCommandInteraction,
    ModalSubmitInteraction,
    PermissionFlagsBits,
    SlashCommandBuilder,
    StringSelectMenuInteraction,
} from "discord.js";
import { InteractionObject } from "../../../includes/InteractionObject.class.js";
import { CommandDefinition } from "../../../types/module.js";
import { MODULE_NAMES, type ModuleName } from "../Helpers/embeds.js";
import {
    homeHandler,
    moduleViewHandler,
    toggleHandler,
    mcToggleBotsHandler,
    mcToggleHiddenHandler,
    mcCycleListingHandler,
    mcAddChannelHandler,
    mcRemoveChannelHandler,
    apAddChannelHandler,
    apRemoveChannelHandler,
    notifierSetMessageDeleteHandler,
    notifierSetVoiceChangeHandler,
    notifierSetGuildLeftHandler,
    notifierClearMessageDeleteHandler,
    notifierClearVoiceChangeHandler,
    notifierClearGuildLeftHandler,
    lcToggleDomainHandler,
    lcRemoveDomainHandler,
    lcAddDomainHandler,
    lcSubmitAddDomainHandler,
} from "../Services/navigation.js";
import { buildMainEmbed, buildModuleButtons } from "../Helpers/embeds.js";
import logger from "../../../services/logger/index.js";

export async function settingsCommand(interaction: ChatInputCommandInteraction) {
    // ── Permission check ──────────────────────────────────────────────────────
    if (!interaction.inGuild() || !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
        await interaction.reply({
            content: "❌ You need **Administrator** permissions to use this command.",
            flags: ["Ephemeral"],
        }).catch(() => null);
        return;
    }

    try {
        const guild = interaction.guild!;

        // Send initial ephemeral reply to obtain the message ID for buttons
        await interaction.reply({
            content: "⏳ Loading settings...",
            flags: ["Ephemeral"],
        });

        const msg = await interaction.fetchReply();
        const messageId = msg.id;

        const embed = await buildMainEmbed(guild);
        const moduleButtons = buildModuleButtons(messageId);

        await interaction.editReply({
            content: "",
            embeds: [embed],
            components: [moduleButtons],
        });
    } catch (error) {
        logger.error("[Settings] settingsCommand error");
        logger.error(error);
        interaction.editReply({ content: "❌ An error occurred while loading settings." }).catch(() => null);
    }
}

const command: CommandDefinition = {
    registration: new SlashCommandBuilder()
        .setName("settings")
        .setDescription("Konfiguracja modułów bota na serwerze")
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .setContexts(0)
        .toJSON(),
    interactions: [
        // ── Slash command ─────────────────────────────────────────────────────
        new InteractionObject<ChatInputCommandInteraction>("settings")
            .setExecutable(settingsCommand),

        // ── Home / back button ────────────────────────────────────────────────
        new InteractionObject<ButtonInteraction>("settings-home")
            .setExecutable(homeHandler),

        // ── Per-module navigation buttons ─────────────────────────────────────
        ...MODULE_NAMES.map((name: ModuleName) =>
            new InteractionObject<ButtonInteraction>(`settings-module-${name}`)
                .setExecutable((interaction: ButtonInteraction, id?: string) =>
                    moduleViewHandler(interaction, id, name)
                )
        ),

        // ── Per-module toggle buttons ─────────────────────────────────────────
        ...MODULE_NAMES.map((name: ModuleName) =>
            new InteractionObject<ButtonInteraction>(`settings-toggle-${name}`)
                .setExecutable((interaction: ButtonInteraction, id?: string) =>
                    toggleHandler(interaction, id, name)
                )
        ),

        // -- MessageCounter-specific controls ----------------------------------
        new InteractionObject<ButtonInteraction>("settings-mc-toggle-bots")
            .setExecutable(mcToggleBotsHandler),

        new InteractionObject<ButtonInteraction>("settings-mc-toggle-hidden")
            .setExecutable(mcToggleHiddenHandler),

        new InteractionObject<ButtonInteraction>("settings-mc-cycle-listing")
            .setExecutable(mcCycleListingHandler),

        new InteractionObject<ChannelSelectMenuInteraction>("settings-mc-add-channel")
            .setExecutable(mcAddChannelHandler),

        new InteractionObject<StringSelectMenuInteraction>("settings-mc-remove-channel")
            .setExecutable(mcRemoveChannelHandler),

        // -- AutoPurge-specific controls ---------------------------------------
        new InteractionObject<ChannelSelectMenuInteraction>("settings-ap-add-channel")
            .setExecutable(apAddChannelHandler),

        new InteractionObject<StringSelectMenuInteraction>("settings-ap-remove-channel")
            .setExecutable(apRemoveChannelHandler),

        // -- Notifier-specific controls ----------------------------------------
        new InteractionObject<ChannelSelectMenuInteraction>("settings-notifier-set-message-delete")
            .setExecutable(notifierSetMessageDeleteHandler),

        new InteractionObject<ChannelSelectMenuInteraction>("settings-notifier-set-voice-change")
            .setExecutable(notifierSetVoiceChangeHandler),

        new InteractionObject<ChannelSelectMenuInteraction>("settings-notifier-set-guild-left")
            .setExecutable(notifierSetGuildLeftHandler),

        new InteractionObject<ButtonInteraction>("settings-notifier-clear-message-delete")
            .setExecutable(notifierClearMessageDeleteHandler),

        new InteractionObject<ButtonInteraction>("settings-notifier-clear-voice-change")
            .setExecutable(notifierClearVoiceChangeHandler),

        new InteractionObject<ButtonInteraction>("settings-notifier-clear-guild-left")
            .setExecutable(notifierClearGuildLeftHandler),

        // -- LinkChanger-specific controls --------------------------------------
        new InteractionObject<StringSelectMenuInteraction>("settings-lc-toggle-domain")
            .setExecutable(lcToggleDomainHandler),

        new InteractionObject<StringSelectMenuInteraction>("settings-lc-remove-domain")
            .setExecutable(lcRemoveDomainHandler),

        new InteractionObject<ButtonInteraction>("settings-lc-add-domain")
            .setExecutable(lcAddDomainHandler),

        new InteractionObject<ModalSubmitInteraction>("settings-lc-add-domain-modal")
            .setExecutable(lcSubmitAddDomainHandler),
    ]
};

export default command;
