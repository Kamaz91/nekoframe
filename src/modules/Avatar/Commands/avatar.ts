import { MessageFlags, BaseImageURLOptions, ChatInputCommandInteraction, SlashCommandBuilder } from "discord.js";
import { InteractionObject } from "../../../includes/InteractionObject.class.js";
import { CommandDefinition } from "../../../types/module.js";
import { getUsersFromMention } from "../Helpers/mentions.js";

export async function mainCommand(interaction: ChatInputCommandInteraction) {
    const MaxAvatars = 10;
    const Options: BaseImageURLOptions = {
        size: 4096
    }
    const Users = interaction.options.get("users");

    if (Users) {
        let avatars = "";
        let i = 0;

        for (const user of getUsersFromMention(Users)) {
            i++;
            avatars += user.avatarURL(Options) + "\n";

            if (i >= MaxAvatars)
                break;
        }
        interaction.reply({ content: avatars, flags: MessageFlags.Ephemeral }).catch(console.error);
        return;
    }
    interaction.reply({ content: interaction.user.avatarURL(Options)?.toString(), flags: MessageFlags.Ephemeral }).catch(console.error);
}

const command: CommandDefinition = {
    registration: new SlashCommandBuilder()
        .setName("avatar")
        .setDescription("Show user avatar image")
        .setContexts(0)
        .addStringOption((option) =>
            option
                .setName("users")
                .setDescription("The users you want to see avatars, max 10. Use mentions with @")
                // Ensure the text will fit in an embed description, if the user chooses that option
                .setMaxLength(2000))
        .toJSON(),
    interactions: [
        new InteractionObject<ChatInputCommandInteraction>("avatar")
            .setExecutable(mainCommand)
    ]
};

export default command;
