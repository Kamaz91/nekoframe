import { MessageFlags, ChatInputCommandInteraction, EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { InteractionObject } from "../../../includes/InteractionObject.class.js";
import { CommandDefinition } from "../../../types/module.js";
import moment from "moment";
import { addReminder, isUserReachActiveReminderLimit } from "../Services/database.js";

export async function mainCommand(interaction: ChatInputCommandInteraction) {
    const options = {
        year: Number.parseInt(interaction.options.get("year").value.toString()),
        month: Number.parseInt(interaction.options.get("month").value.toString()) - 1,
        day: Number.parseInt(interaction.options.get("day").value.toString()),
        hour: Number.parseInt(interaction.options.get("hour").value.toString()),
        minute: Number.parseInt(interaction.options.get("minute").value.toString()),
        text: interaction.options.get("text").value.toString(),
    };

    let momtime = moment();

    try {
        momtime.year(options.year);
        momtime.month(options.month);
        momtime.date(options.day);
        momtime.hour(options.hour);
        momtime.minute(options.minute);
        momtime.second(0);
    } catch (e) {
        interaction.reply({ content: 'Invalid format', flags: MessageFlags.Ephemeral });
        return;
    }

    if (momtime.valueOf() < moment().valueOf()) {
        interaction.reply({ content: 'Cannot be in the past!', flags: MessageFlags.Ephemeral });
        return;
    }

    if (!options.text) {
        interaction.reply({ content: "Text is empty", flags: MessageFlags.Ephemeral })
            .catch();
        return;
    }

    // default limit 15
    if (await isUserReachActiveReminderLimit(interaction.user.id, 15)) {
        interaction.reply({ content: "You have reached the limit of 15 active reminders", flags: MessageFlags.Ephemeral })
            .catch();
        return;
    }

    const embed = new EmbedBuilder()
        .setTimestamp()
        .setAuthor({ name: interaction.user.username + "#" + interaction.user.discriminator, iconURL: interaction.user.displayAvatarURL({ size: 128, extension: "webp" }) })
        .setDescription('Preparing data...')
        .addFields({ name: 'Time', value: momtime.format('DD/MM/YYYY HH:mm') })
        .setColor([37, 154, 72]) //#259A48
        .addFields({ name: "Text", value: options.text });

    await interaction.reply({ content: "Preparing data...", embeds: [embed], flags: MessageFlags.Ephemeral })
        .catch();
    let replyMessage = await interaction.fetchReply();

    if (await addReminder({
        user_id: interaction.user.id,
        channel_id: interaction.channelId,
        guild_id: interaction.inGuild() ? interaction.guildId : null,
        message_id: replyMessage.id,
        message_link: replyMessage.url,
        type: interaction.inGuild() ? "guild" : "dm",
        additional_text: options.text,
        fulfillment_timestamp: momtime.valueOf()
    })) {
        embed.setDescription("Reminder added!");
        interaction.editReply({ content: "Reminder added!", embeds: [embed] })
    } else {
        embed.setDescription("Something went wrong,can't add reminder!");
        interaction.editReply({ content: "Something went wrong. :(", embeds: [embed] })
    }
}

const command: CommandDefinition = {
    registration: new SlashCommandBuilder()
        .setName("reminder")
        .setDescription("Set Remider")
        .setContexts(0)
        .addNumberOption((Option) =>
            Option
                .setName("year")
                .setDescription("4 digits e.g. 2023")
                .setRequired(true))
        .addNumberOption((Option) =>
            Option
                .setName("month")
                .setDescription("Month in range from 1 to 12")
                .setMinValue(1)
                .setMaxValue(12)
                .setRequired(true))
        .addNumberOption((Option) =>
            Option
                .setName("day")
                .setDescription("Day in range from 1 to 31")
                .setMinValue(1)
                .setMaxValue(31)
                .setRequired(true))
        .addNumberOption((Option) =>
            Option
                .setName("hour")
                .setDescription("Hour in range from 0 to 23")
                .setMinValue(0)
                .setMaxValue(23)
                .setRequired(true))
        .addNumberOption((Option) =>
            Option
                .setName("minute")
                .setDescription("Minute in range from 0 to 59")
                .setMinValue(0)
                .setMaxValue(59)
                .setRequired(true))
        .addStringOption((Option) =>
            Option
                .setName("text")
                .setDescription("Text to remind")
                .setRequired(true))
        .toJSON(),
    interactions: [
        new InteractionObject<ChatInputCommandInteraction>("reminder")
            .setExecutable(mainCommand)
    ]
};

export default command;
