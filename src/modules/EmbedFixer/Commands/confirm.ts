import { ButtonInteraction } from "discord.js";
import { InteractionObject } from "../../../includes/InteractionObject.class.js";
import { CommandDefinition } from "../../../types/module.js";

import logger from "../../../services/logger/index.js";
import InteractionManager from "../../../core/InteractionManager.js";

export async function ConfirmToExtract(Interaction: ButtonInteraction, id?: string) {
    logger?.debug(`[ConfirmToExtract] -> [ConfirmToExtract] id:${id}`);
    Interaction.reply({ content: "Extracting...", flags: ["Ephemeral"] });
    InteractionManager.emit("extract", Interaction, id);
}
// Button attached to an embed fixer message - handler only, nothing to register
// in Discord.
const command: CommandDefinition = {
    interactions: [
        new InteractionObject<ButtonInteraction>("embedfixer:confirm-button")
            .setExecutable(ConfirmToExtract)
    ]
};

export default command;
