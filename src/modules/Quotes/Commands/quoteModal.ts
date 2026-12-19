import { MessageFlags, ModalSubmitInteraction } from "discord.js";
import { InteractionObject } from "../../../includes/InteractionObject.class.js";
import { CommandDefinition } from "../../../types/module.js";
import { embedBuildFields, isInteractionCustomIdValid } from "../Helpers/utility.js";
import InteractionManager from "../../../core/InteractionManager.js";
import Store from "../Services/store.js";

export async function changeTitle(Interaction: ModalSubmitInteraction, id?: string) {
    if (!isInteractionCustomIdValid(id)) {
        InteractionManager.sendInteractionNotExecutable(Interaction);
        return;
    }

    if (!Interaction.inGuild()) {
        InteractionManager.sendInteractionNotExecutable(Interaction);
        return;
    }

    let title = Interaction.fields.getTextInputValue("title")
    let UserData = Store.getElement(id);

    if (UserData) {
        UserData.Quote.title = title;
        UserData.Interaction.editReply({ embeds: [embedBuildFields(UserData.Quote, UserData.Quote.messageLink, Interaction.user.displayAvatarURL({ size: 64 }))] });

        Interaction.reply({ content: "Title Changed to " + title, flags: MessageFlags.Ephemeral });
    }
}
// Modal submits are not registered in Discord, only handled by the bot.
const command: CommandDefinition = {
    interactions: [
        new InteractionObject<ModalSubmitInteraction>("quote:modal-submit")
            .setExecutable(changeTitle)
            .setCheckIfEnabled("Quotes")
    ]
};

export default command;
