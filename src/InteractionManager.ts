import { Client, Events, MessageFlags } from "discord.js";
import EventEmitter from "events";
import type { InteractionObject } from "./InteractionObject.js";
import type { Logger } from "./logger.js";
import type { ManagerInteractionTypes, ModuleContext } from "./types.js";

interface RegisteredInteraction {
    handler: InteractionObject<ManagerInteractionTypes>;
    ctx?: ModuleContext;
}

/**
 * Routes every `interactionCreate` to the handler registered under the
 * interaction's name (commandName, or customId without its `:<id>` suffix).
 * Extends EventEmitter, so modules can use it as a bus between their handlers.
 */
export class InteractionManager extends EventEmitter {
    public readonly client: Client;
    public readonly Interactions: Map<string, RegisteredInteraction> = new Map();

    private readonly logger: Logger;

    constructor(client: Client, logger: Logger) {
        super();
        this.client = client;
        this.logger = logger;

        this.client.on(Events.InteractionCreate, (interaction) => {
            this.handleClientInteraction(interaction as ManagerInteractionTypes);
        });
    }

    /**
     * Registers an interaction handler.
     * @param interactionObject - handler to register.
     * @param ctx - context of the owning module, passed to the handler on every call.
     */
    addInteraction(interactionObject: InteractionObject<any>, ctx?: ModuleContext) {
        if (this.Interactions.has(interactionObject.name)) {
            this.logger.warn(`[InteractionManager] Interaction ${interactionObject.name} is already registered - replacing it`);
        }
        this.Interactions.set(interactionObject.name, { handler: interactionObject, ctx });
        this.logger.info(`[InteractionManager] Interaction added. Name:${interactionObject.name}`);
    }

    hasInteraction(name: string): boolean {
        return this.Interactions.has(name);
    }

    handleClientInteraction(interaction: ManagerInteractionTypes) {
        const extracted = this.extractCommandName(this.getInteractionName(interaction));
        this.logger.debug(`[InteractionManager] -> [HandleClientInteraction] extracted: {id:${extracted.id}, name:${extracted.name}}`);

        const registered = this.Interactions.get(extracted.name);

        if (registered) {
            registered.handler.process(interaction, extracted.id, registered.ctx)
                .catch((error) => {
                    this.logger.error(`[InteractionManager] Error in interaction ${extracted.name}`);
                    this.logger.error(error);
                });
        } else {
            this.logger.debug(`[InteractionManager] -> [HandleClientInteraction] no handler for ${extracted.name}`);
            this.sendInteractionNotExecutable(interaction);
        }
    }

    public getInteractionName(interaction: ManagerInteractionTypes): string {
        if ("commandName" in interaction) {
            return interaction.commandName;
        }
        return interaction.customId;
    }

    /**
     * Splits `name:<id>` into its parts. Names without an id are returned as is.
     */
    public extractCommandName(interactionName: string): { id?: string, name: string } {
        const match = interactionName.match(/^(.*):<(\d+)>$/);

        if (match) {
            const [, name, id] = match;
            return { id: id ? id.trim() : undefined, name: name.trim() };
        }

        return { id: undefined, name: interactionName.trim() };
    }

    /**
     * Tells the user the interaction can no longer be handled.
     * Interactions the bot never registered are ignored silently - they may
     * belong to another application.
     */
    public sendInteractionNotExecutable(interaction: ManagerInteractionTypes) {
        if (!this.Interactions.has(this.extractCommandName(this.getInteractionName(interaction)).name)) {
            return;
        }
        const content = "Sorry This Interaction is not avaible or outdated";

        if (interaction.isRepliable()) {
            interaction.reply({ content, flags: MessageFlags.Ephemeral })
                .catch((error) => {
                    this.logger.error("[InteractionManager] Cant send Not Executable reply");
                    this.logger.error(JSON.stringify(error));
                });
        } else {
            interaction.user.send({ content })
                .catch((error) => {
                    this.logger.error("[InteractionManager] Cant send Not Executable DM message");
                    this.logger.error(JSON.stringify(error));
                });
        }
    }
}
