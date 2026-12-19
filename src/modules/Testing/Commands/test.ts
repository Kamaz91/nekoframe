import { ChatInputCommandInteraction, SlashCommandBuilder } from "discord.js";
import { InteractionObject } from "../../../includes/InteractionObject.class.js";
import { CommandDefinition } from "../../../types/module.js";

async function mainCommand(interaction?: ChatInputCommandInteraction) {
    throw new Error("Function not implemented.");
}

const command: CommandDefinition = {
    registration: new SlashCommandBuilder()
        .setName("test")
        .setDescription("Testing command")
        .setContexts(0)
        .toJSON(),
    interactions: [
        new InteractionObject<ChatInputCommandInteraction>("test")
            .setExecutable(mainCommand)
    ]
};

export default command;
