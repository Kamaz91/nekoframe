import { MessageFlags, ChatInputCommandInteraction, EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { InteractionObject } from "../../../includes/InteractionObject.class.js";
import { CommandDefinition } from "../../../types/module.js";
import { getActiveReminders } from "../Services/database.js";
import { Reminder } from "../Types/reminder.js";
import logger from "../../../services/logger/index.js";

/** Longest reminder text shown on the list, the rest is cut off. */
const TEXT_LIMIT = 120;

export async function listCommand(interaction: ChatInputCommandInteraction) {
    try {
        const reminders = await getActiveReminders(interaction.user.id);

        if (reminders.length === 0) {
            await interaction.reply({ content: "You have no active reminders.", flags: MessageFlags.Ephemeral });
            return;
        }

        const embed = new EmbedBuilder()
            .setTimestamp()
            .setAuthor({
                name: interaction.user.username,
                iconURL: interaction.user.displayAvatarURL({ size: 128, extension: "webp" })
            })
            .setTitle(`Active reminders (${reminders.length})`)
            .setColor([37, 154, 72]) //#259A48
            .setDescription(reminders.map(buildReminderLine).join("\n\n"));

        await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    } catch (error) {
        logger.error("[Reminder] listCommand error");
        logger.error(error);
        interaction.reply({ content: "Something went wrong, can't show your reminders.", flags: MessageFlags.Ephemeral })
            .catch(() => null);
    }
}

/**
 * Builds a single list entry: time, text and a link to the source message.
 * Times are rendered as Discord timestamps, so everyone sees them in their own
 * timezone.
 */
function buildReminderLine(reminder: Reminder): string {
    const seconds = Math.floor(Number(reminder.fulfillment_timestamp) / 1000);
    const text = shortenText(reminder.additional_text ?? "");
    const link = reminder.message_link ? ` — [message](${reminder.message_link})` : "";

    return `**#${reminder.id}** <t:${seconds}:F> (<t:${seconds}:R>)${link}\n${text}`;
}

function shortenText(text: string): string {
    const singleLine = text.replace(/\s+/g, " ").trim();
    if (!singleLine) {
        return "*(no text)*";
    }
    return singleLine.length > TEXT_LIMIT ? singleLine.slice(0, TEXT_LIMIT - 1) + "…" : singleLine;
}

const command: CommandDefinition = {
    registration: new SlashCommandBuilder()
        .setName("reminders")
        .setDescription("Show all your active reminders")
        .setContexts(0)
        .toJSON(),
    interactions: [
        new InteractionObject<ChatInputCommandInteraction>("reminders")
            .setExecutable(listCommand)
    ]
};

export default command;
