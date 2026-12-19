import { MessageFlags, AttachmentBuilder, ChatInputCommandInteraction, SlashCommandBuilder } from "discord.js";
import { InteractionObject } from "../../../includes/InteractionObject.class.js";
import { CommandDefinition } from "../../../types/module.js";
import InteractionManager from "../../../core/InteractionManager.js";
import logger from "../../../services/logger/index.js";
import LastfmApi from "../Services/lastfmApi.js";
import { errorLog } from "../../../utils/index.js";
import { processImage } from "../Helpers/grid.js";
import { GetApiKey } from "../Services/database.js";

var lastfmapi: LastfmApi;

async function run() {
    let token = await GetApiKey();
    lastfmapi = new LastfmApi(token);
}
run();

export async function mainCommand(interaction: ChatInputCommandInteraction) {
    InteractionManager.sendInteractionNotExecutable(interaction);
}

export async function print3x3Grid(interaction?: ChatInputCommandInteraction, id?) {
    var OptionUsername = interaction?.options.get("username");
    var attachments = new Array();

    if (!OptionUsername?.value) {
        interaction?.reply({ flags: MessageFlags.Ephemeral, content: "No Username defined" }).catch(e => errorLog(logger, "LastFM: Reply Error", e));
        return;
    }
    let response = await lastfmapi.getWeeklyAlbumChart(OptionUsername.value.toString());

    if (lastfmapi.isError(response)) {
        logger?.error(`Error:${response.error} ${response.message}`);
        interaction?.reply({ content: response.message, flags: MessageFlags.Ephemeral }).catch();
        return;
    }
    interaction?.deferReply().catch();
    const filteredAlbumCharts = response.weeklyalbumchart.album.filter((_el, index, _arr) => index < 9);
    let imageArray:Promise<Buffer>[] = new Array();
    for (const albumChart of filteredAlbumCharts) {
        let albumInfo = await lastfmapi.getAlbumInfo(albumChart.artist["#text"], albumChart.name);
        if (lastfmapi.isError(albumInfo)) {
            // Blank image
            logger?.error(`Error:${albumInfo.error} ${albumInfo.message}`);
            break;
        }
        let albumImage = albumInfo.album.image.find((el => el.size == "extralarge"));
        imageArray.push(processImage(albumImage["#text"], albumChart.artist["#text"], albumInfo.album.name, albumChart.playcount));
    }
    let images = await Promise.all(imageArray).catch(err => errorLog(logger, "LastFM: getBuffer error", err));
    if (images) {
        for (const image of images) {
            let builder = new AttachmentBuilder(image, { name: "3x3.jpg" });
            attachments.push(builder);
        }
        interaction?.editReply({ files: attachments }).catch(e => errorLog(logger, "LastFM: Reply Error", e));
    } else {
        interaction?.editReply({ content: "Something Went Wrong" }).catch(e => errorLog(logger, "LastFM: Reply Error", e));
    }
}
const command: CommandDefinition = {
    registration: new SlashCommandBuilder()
        .setName("lastfm")
        .setDescription("lastfm api")
        .setContexts(0)
        .addSubcommand((Option) =>
            Option
                .setName("3x3")
                .setDescription("Showing 3x3 Albums Grid")
                .addStringOption((Option) =>
                    Option
                        .setName("username")
                        .setDescription("The lastFM username you want albums")
                        .setRequired(true)))
        .toJSON(),
    interactions: [
        new InteractionObject<ChatInputCommandInteraction>("lastfm")
            .setExecutable(mainCommand)
            .addSubOption("3x3", print3x3Grid)
    ]
};

export default command;
