import type { InteractionExecutable, ManagerInteractionTypes, ModuleContext } from "./types.js";

/**
 * Handler of a single interaction name: a slash/context command, or the
 * customId prefix of a button, modal or select menu (`name:<id>`).
 */
export class InteractionObject<T extends ManagerInteractionTypes> {
    name: string;
    subOptions: Map<string, InteractionExecutable<T>> = new Map();
    checkEnabled = false;
    settingsTable?: string = undefined;

    mainExecutable: InteractionExecutable<T>;

    constructor(name: string) {
        this.name = name;
    }

    /**
     * Runs the handler. A chat input command with registered subcommands is
     * routed to the matching sub option, anything else to the main executable.
     * @param interaction - interaction received from Discord.
     * @param id - id extracted from a `name:<id>` customId, if any.
     * @param ctx - context of the module that registered this interaction.
     */
    async process(interaction: T, id?: string, ctx?: ModuleContext) {
        const logger = ctx?.logger;
        logger?.debug(`[InteractionObject:${this.name}] -> [process] id:${id}`);
        logger?.debug(`[InteractionObject:${this.name}] -> [process] subOptions size:${this.subOptions.size} isChatInputCommand:${interaction.isChatInputCommand()}`);

        if (this.subOptions.size > 0 && interaction.isChatInputCommand()) {
            const subCommand = interaction.options.getSubcommand();
            const option = this.subOptions.get(subCommand);
            logger?.debug(`[InteractionObject:${this.name}] -> [process] subCommand:${subCommand}`);
            if (option) {
                await option(interaction, id, ctx);
            }
            return;
        }

        logger?.debug(`[InteractionObject:${this.name}] -> [process] executing:mainExecutable`);
        await this.mainExecutable(interaction, id, ctx);
    }

    addSubOption(name: string, executable: InteractionExecutable<T>): this {
        this.subOptions.set(name, executable);
        return this;
    }

    setExecutable(execute: InteractionExecutable<T>): this {
        this.mainExecutable = execute;
        return this;
    }

    setCheckIfEnabled(table: string): this {
        this.checkEnabled = true;
        this.settingsTable = table;
        return this;
    }
}
