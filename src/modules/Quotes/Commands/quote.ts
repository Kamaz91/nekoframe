import { MessageFlags, ChatInputCommandInteraction, SlashCommandBuilder, EmbedBuilder } from "discord.js";
import { InteractionObject } from "../../../includes/InteractionObject.class.js";
import { CommandDefinition } from "../../../types/module.js";
import { settingsManager } from "../../../core/Settings.js";
import logger from "../../../services/logger/index.js";
import { buildInteractionComponents, Buttons, embedBuildFields, getGuildMember, getGuildMembersNicknames } from "../Helpers/utility.js";
import Store from "../Services/store.js";
import { DeleteQuoteTemplate } from "./quoteButtons.js";
import { Quote } from "../Types/quotes.js";
import { getQuote, getQuotesCount, getQuotesList } from "../Services/database.js";

const QUOTES_PER_PAGE = 10;

export async function mainCommand(interaction: ChatInputCommandInteraction) {
    if (!settingsManager.isModuleEnabled(interaction.guildId, 'Quotes')) {
        interaction.reply({ content: "Quotes not enabled on this server", flags: MessageFlags.Ephemeral })
            .catch(error => {
                logger?.error("Quotes: Cant reply! " + interaction.commandName);
                logger?.error(JSON.stringify(error));
                return 0;
            });
        return;
    }
}

export async function SlashCommandShow(interaction?: ChatInputCommandInteraction, id?) {
    if (!interaction) {
        throw "No Interaction Object";
    }
    const quotePosition = interaction.options.get("quote-position");
    var quote: Quote;

    if (quotePosition?.value) {
        quote = await getQuote(interaction.guildId, quotePosition.value);
    } else {
        quote = await getQuote(interaction.guildId);
    }
    if (!quote) {
        interaction.reply({ content: "Quote Not exist", flags: MessageFlags.Ephemeral })
            .catch(error => {
                logger?.error("Quotes: Cant reply! " + interaction.commandName);
                logger?.error(JSON.stringify(error));
            });
        return;
    }

    let quoteAuthor = await getGuildMember(quote.user_id, interaction.guildId);
    let embed = embedBuildFields(quote.data, quote.data.messageLink, quoteAuthor.avatar || "", quote.created_timestamp);
    embed.setDescription("Quote by: " + quoteAuthor.nickname);
    embed.setFooter({ text: "Quote No. " + quote.quote_guild_position });
    interaction.reply({ embeds: [embed] })
        .catch(error => {
            logger?.error("Quotes: Cant reply! " + interaction.commandName);
            logger?.error(JSON.stringify(error));
        });
}

export async function SlashCommandList(interaction?: ChatInputCommandInteraction) {
    if (!interaction) {
        throw "No Interaction Object";
    }

    const quotesCount = await getQuotesCount(interaction.guildId);
    if (quotesCount == 0) {
        interaction.reply({ content: "No quotes on this server", flags: MessageFlags.Ephemeral })
            .catch(error => {
                logger?.error("Quotes: Cant reply! " + interaction.commandName);
                logger?.error(JSON.stringify(error));
            });
        return;
    }

    const pagesCount = Math.ceil(quotesCount / QUOTES_PER_PAGE);
    const requestedPage = Number(interaction.options.get("page")?.value) || 1;
    const page = Math.min(Math.max(Math.trunc(requestedPage), 1), pagesCount);

    const quotes = await getQuotesList(interaction.guildId, QUOTES_PER_PAGE, (page - 1) * QUOTES_PER_PAGE);
    const nicknames = await getGuildMembersNicknames(quotes.map(quote => quote.user_id), interaction.guildId);

    const lines = quotes.map(quote => {
        let title = quote.data?.title || "Untitled quote";
        let titleText = quote.data?.messageLink ? `[${title}](${quote.data.messageLink})` : title;
        let author = nicknames.get(quote.user_id) || "User not found";
        return `**No. ${quote.quote_guild_position}** ${titleText} - by ${author}`;
    });

    const embed = new EmbedBuilder()
        .setTitle("Quotes list")
        .setDescription(lines.join("\n"))
        .setFooter({ text: `Page ${page}/${pagesCount} - ${quotesCount} quotes on this server` })
        .setTimestamp();

    interaction.reply({ embeds: [embed] })
        .catch(error => {
            logger?.error("Quotes: Cant reply! " + interaction.commandName);
            logger?.error(JSON.stringify(error));
        });
}

export async function SlashCommandShowEmbed(interaction?: ChatInputCommandInteraction) {
    try {
        if (!interaction) {
            throw ("Interaction is undefined");
        }
        var UserQuote = Store.getElementByUserAndGuild(interaction.user.id, interaction.guildId);
        //getGuildData(interaction.guildId, interaction.user.id);
        if (!UserQuote) {
            throw ("UserQuote is undefined");
        }
        let embed = embedBuildFields(UserQuote.Quote, UserQuote.Quote.messageLink, interaction.user.displayAvatarURL({ size: 64 }));
        let components = buildInteractionComponents(UserQuote, Buttons);

        interaction.reply({ embeds: [embed], components: [components], flags: ["Ephemeral"] })
            .then(reply => {
                if (!UserQuote) {
                    throw ("UserQuote is undefined");
                }
                if (typeof interaction.guildId != "string") {
                    throw ("guildId is undefined");
                }
                UserQuote.Interaction = interaction;
                Store.editElement(UserQuote.Id, UserQuote);
            })
            .catch(error => {
                logger?.error("Quotes: Cant reply! " + interaction.commandName);
                logger?.error(JSON.stringify(error));
            });

    } catch (error) {
        interaction.reply({ content: "No templates found", flags: ["Ephemeral"] });
        logger?.error("Quotes: No templates found! " + interaction.commandName);
        logger?.error(JSON.stringify(error));
    }
}

export async function SlashCommandDelete(interaction?: ChatInputCommandInteraction) {
    if (!interaction) {
        throw ("Interaction is undefined");
    }
    try {
        const UserQuote = Store.getElementByUserAndGuild(interaction.user.id, interaction.guildId);
        if (DeleteQuoteTemplate(interaction, UserQuote?.Id, "Quote Aborted")) {
            interaction.reply({ content: "Template deleted", flags: MessageFlags.Ephemeral });
        }
    } catch (error) {
        interaction.reply({ content: "No templates found", flags: MessageFlags.Ephemeral });
        logger?.error("Quotes: No templates found! " + interaction.commandName);
        logger?.error(JSON.stringify(error));
    }
}

const command: CommandDefinition = {
    registration: new SlashCommandBuilder()
        .setName("quote")
        .setDescription("Quotes")
        .setContexts(0)
        .addSubcommand((Option) =>
            Option
                .setName("show")
                .setDescription("Show quote")
                .addNumberOption((Option) =>
                    Option
                        .setName("quote-position")
                        .setDescription("Quote number")))
        .addSubcommand((Option) =>
            Option
                .setName("list")
                .setDescription("Show list of quotes on this server")
                .addNumberOption((Option) =>
                    Option
                        .setName("page")
                        .setDescription("Page number")
                        .setMinValue(1)))
        .addSubcommand((Option) =>
            Option
                .setName("show-embed")
                .setDescription("Showing quote template"))
        .addSubcommand((Option) =>
            Option
                .setName("delete-template")
                .setDescription("Deletes actual quote template"))
        .toJSON(),
    interactions: [
        new InteractionObject<ChatInputCommandInteraction>("quote")
            .setExecutable(mainCommand)
            .setCheckIfEnabled("Quotes")
            .addSubOption("show", SlashCommandShow)
            .addSubOption("list", SlashCommandList)
            .addSubOption("show-embed", SlashCommandShowEmbed)
            .addSubOption("delete-template", SlashCommandDelete)
    ]
};

export default command;
