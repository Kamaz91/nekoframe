import { Database } from "../services/database/index.js";
import { ConfigModules } from "../types/config.js";
import { Snowflake } from "discord.js";
import logger from "../services/logger/index.js";

export namespace Settings {
    type GuildId = string | Snowflake;
    type ModuleName = keyof ConfigModules;
    type ModuleType<Name extends ModuleName> = ConfigModules[Name];
    type TableList = {
        alias: string,
        tableName: string
    }

    export class Manager {
        /**
         * Represents a collection of modules for different guilds.
         * It allows adding modules, retrieving modules by name, checking if a module is enabled,
         * and managing the modules for each guild.
         */
        private GuildModules: Map<GuildId, GuildModules> = new Map();
        private ModulesTemplates: Map<keyof ConfigModules, ModuleConfig<any, any>> = new Map();

        /**
         * Adds a module template to the ModulesTemplates map.
         * @param moduleTemplate - The module template to add.
         */
        addModuleTemplate<Data, Structure>(moduleTemplate: ModuleConfig<Data, Structure>) {
            if (this.ModulesTemplates.has(moduleTemplate.name)) {
                throw new Error(`Module template with name ${moduleTemplate.name} already exists.`);
            }
            this.ModulesTemplates.set(moduleTemplate.name, moduleTemplate);
        }

        /**
         * Adds a guild's modules to the GuildModules map.
         * If the guild already has modules, it throws an error.
         * @param guildId - The ID of the guild to add modules for.
         */
        addGuildModules(guildId: GuildId) {
            if (this.GuildModules.has(guildId)) {
                throw new Error(`Guild modules for guild ${guildId} already exist.`);
            }
            const guildModules = new GuildModules(guildId);
            this.GuildModules.set(guildId, guildModules);
            // Initialize modules for the guild based on the templates
            this.ModulesTemplates.forEach((moduleTemplate) => {
                const module = new Module(moduleTemplate, guildId);
                guildModules.addModule(module);
            });
        }

        /**
         * Get a module for a specific guild.
         * @param guildId - The ID of the guild to get the module for.
         * @param moduleName - The name of the module to retrieve.
         * @returns {Module<Name>} - The module with the specified name for the guild.
         */
        getModule<Name extends ModuleName>(
            guildId: GuildId,
            moduleName: Name
        ): Module<Name> {
            const guildModules = this.GuildModules.get(guildId);
            const module = guildModules?.getModule(moduleName);
            if (!module) {
                throw new Error(`Module '${moduleName}' not found for guild '${guildId}'.`);
            }
            return module as Module<Name>;
        }

        /**
         * Retrieves all modules for a specific guild.
         * @param guildId - The ID of the guild to retrieve modules for.
         * @returns {Map<string, Module<any>> | undefined}
        getModules(guildId: GuildId): Map<string, Module<any>> | undefined {
            const guildModules = this.GuildModules.get(guildId);
            return guildModules?.getModulesForGuild();
        }

        /**
         * Checks if a module is enabled for a specific guild.
         * @param guildId - The ID of the guild to check.
         * @param moduleName - The name of the module to check.
         * @returns {boolean} - Returns true if the module is enabled for the guild, false otherwise.
         */
        isModuleEnabled(guildId: GuildId, moduleName: ModuleName): boolean {
            const module = this.getModule(guildId, moduleName);
            return module.isEnabled();
        }

        /**
         * Checks if guild modules have been registered.
         */
        hasGuild(guildId: GuildId): boolean {
            return this.GuildModules.has(guildId);
        }

        /**
         * Builds the empty settings structure of every registered module.
         *
         * Nothing here knows what a module looks like: each registered template
         * contributes the defaults it declared, so adding a module to
         * `EnabledModules` is enough for it to appear in the structure.
         * @returns {ConfigModules} - empty configuration of every registered module.
         */
        createEmptyGuildModules(): ConfigModules {
            const modules = {} as Record<string, unknown>;
            this.ModulesTemplates.forEach((moduleTemplate, name) => {
                modules[name] = moduleTemplate.createEmptyData();
            });
            return modules as unknown as ConfigModules;
        }

        /**
         * Names of every module that registered a settings template.
         * @returns {ModuleName[]} - registered module names.
         */
        getRegisteredModuleNames(): ModuleName[] {
            return Array.from(this.ModulesTemplates.keys());
        }

        /**
         * Idempotent version of addGuildModules – silently skips if already registered.
         */
        ensureGuildModules(guildId: GuildId) {
            if (!this.GuildModules.has(guildId)) {
                this.addGuildModules(guildId);
            }
        }


        loadGuildData(guildId: GuildId) {
            const guildModules = this.GuildModules.get(guildId);
            if (!guildModules) {
                throw new Error(`Guild modules for guild ${guildId} do not exist.`);
            }
            // Load data for each module in the guild
            guildModules.getModulesForGuild()?.forEach(module => {
                module.loadGuildData()
                    .then(() => logger?.info(`[Settings] Loaded data for module: ${module.name} for guild: ${guildId}`))
                    .catch(error => logger?.error(`[Settings] Error loading data for module: ${module.name} for guild: ${guildId}`, error));
            });
        }
    }

    /**
     * Represents a collection of modules for different guilds.
     * It allows adding modules, retrieving modules by name, checking if a module is enabled,
     * and managing the modules for each guild.
     */
    class GuildModules {
        public GuildId: GuildId;
        private modules: Map<string, Module<any>> = new Map();

        /**
         * Constructs a GuildModules instance for a specific guild.
         * @param guildId - The ID of the guild.
         */
        constructor(guildId: GuildId) {
            this.GuildId = guildId;
        }
        /**
         * Adds a module to the guild's modules map.
         * @param guildId - The ID of the guild.
         * @param module - The module to add.
         */
        addModule<Name extends ModuleName>(module: Module<Name>) {
            if (this.modules.has(module.name)) {
                throw new Error(`Module with name ${module.name} already exists.`);
            }
            module.guildId = this.GuildId;
            this.modules.set(module.name, module);
        }
        /**
         * Retrieves a module by its name for a specific guild.
         * @param moduleName - The name of the module to retrieve.
         * @returns {Module<any>} - The module with the specified name for the guild.
         */
        getModule<Name extends ModuleName>(moduleName: Name): Module<Name> | undefined {
            return this.modules.get(moduleName) as Module<Name> | undefined;
        }
        /**
         * Checks if a module is enabled for a specific guild.
         * @param moduleName - The name of the module to check.
         * @returns {boolean} - Returns true if the module is enabled for the guild, false otherwise.
         */
        isModuleEnabled(moduleName: keyof ConfigModules): boolean {
            const module = this.getModule(moduleName);
            return module?.isEnabled() ?? false;
        }
        /**
         * Returns all modules for a specific guild.
         * @returns {Map<string, Module<any>> | undefined} - The modules map for the guild.
         */
        getModulesForGuild(): Map<string, Module<any>> | undefined {
            // This class currently stores all modules in a single map, not per-guild.
            // To support per-guild modules, you should refactor to use a Map<GuildId, Map<string, Module<any>>>.
            // For now, return the whole modules map.
            return this.modules;
        }
    }

    /**
     * Represents a template for a module configuration.
     * It allows defining the name, data tables, processing function, and raw data structure for the module.
     * @template Database - The type of the database structure.
     * @template Structure - The type of the processed data structure.
     */
    export class ModuleConfig<Database, Structure> {
        public name: keyof ConfigModules;

        public dataTablesList: Array<TableList> = new Array();
        public processingFunction?: (data: Database) => Structure;
        /**
         * Builds the module's empty configuration.
         * A factory rather than a plain value, so every guild gets its own
         * instance of the mutable parts (Maps, arrays) instead of sharing one.
         */
        public defaultsFactory?: () => Structure;
        public data: Structure = {} as Structure;
        /**
         * Represents the raw data fetched from the database.
         * It is a record where the key is a string and the value is an array of the generic TableData type.
         * This allows storing raw data for each table with different data structures.
         */
        public rawData: { [K in keyof Database]?: Database[K][] } = {};

        /**
         * Constructs a ModuleConfig instance with a given name.
         * @param name - The name of the module.
         */
        constructor(name: keyof ConfigModules) {
            this.name = name;
        }

        /**
         * Adds one or more database tables to the module's dataTablesList.
         * @param table - A single table or an array of tables to add.
         */
        addTables(table: TableList | TableList[]) {
            if (Array.isArray(table)) {
                this.dataTablesList.push(...table);
            } else {
                this.dataTablesList.push(table);
            }
        }

        /**
         * Adds a processing function that will be used to process the raw data fetched from the database.
         * @param processingFunction - A function that takes raw data and returns processed data.
         */
        addProcessingFunction(processingFunction: (data: Database) => Structure) {
            this.processingFunction = processingFunction;
        }

        /**
         * Declares the module's empty configuration - the shape it has for a
         * guild that has never configured it. The core uses it instead of
         * describing the module's structure itself.
         * @param defaults - factory returning a fresh empty configuration.
         */
        addDefaults(defaults: () => Structure) {
            this.defaultsFactory = defaults;
        }

        /**
         * Returns a fresh empty configuration of this module.
         * Falls back to an empty object for a module that declared no defaults.
         */
        createEmptyData(): Structure {
            return this.defaultsFactory ? this.defaultsFactory() : {} as Structure;
        }


        async getDataFromDatabase(guildId: GuildId): Promise<Database> {
            const results = await Promise.allSettled(
                this.dataTablesList.map(table =>
                    Database().table(table.tableName)
                        .where('guild_id', guildId)
                        .then(rows => ({ alias: table.alias, rows }))
                )
            );

            const data = {} as Record<string, any[]>;
            for (const result of results) {
                if (result.status === "fulfilled") {
                    data[result.value.alias] = result.value.rows;
                } else {
                    data[result.reason?.alias ?? "unknown"] = [];
                }
            }
            return data as Database;
        }

        /**
         * Processes the raw data fetched from the database using the defined processing function.
         * If no processing function is defined, it returns an empty object of type Structure.
         * @param guildId - The ID of the guild to fetch data for.
         * @returns {Promise<Structure>} - A promise that resolves to the processed data structure.
         */
        async processData(guildId: GuildId): Promise<Structure> {
            let rawData = await this.getDataFromDatabase(guildId);
            if (this.processingFunction) {
                return this.processingFunction(rawData);
            }
            return this.createEmptyData(); // No processing function - fall back to the module's defaults
        }
    }
    export class Module<Name extends ModuleName> {
        public guildId: GuildId;
        public lastFetchTime: number = 0;
        public name: Name;
        public data: ModuleType<Name>; // dokładny typ dla danego modułu

        private config: ModuleConfig<any, ModuleType<Name>>;
        private enabled: boolean = false;

        constructor(moduleTemplate: ModuleConfig<any, ModuleType<Name>>, guildId: GuildId) {
            this.guildId = guildId;
            this.config = moduleTemplate;
            this.name = moduleTemplate.name as Name;
            // Until the first fetch the module holds the empty structure it
            // declared itself, never a bare {}.
            this.data = moduleTemplate.createEmptyData();
        }

        /**
         * Refreshes the module's data by fetching it from the database and processing it.
         * It updates the lastFetchTime to the current time.
         * @throws {Error} If there is an error while fetching or processing the data.
         */
        async refreshData() {
            logger?.info(`[Settings] Refreshing data for module: ${this.name} for guild: ${this.guildId}`);
            try {
                const processedData = await this.config.processData(this.guildId);
                this.data = processedData;
                this.lastFetchTime = Date.now();
            } catch (error) {
                logger?.error(`[Settings] Error refreshing data for module: ${this.name} for guild: ${this.guildId}`, error);
                throw error;
            }
        }

        /**
         * Retrieves the module's data, refreshing it if it hasn't been fetched in the last 5 minutes.
         * @returns {Promise<ModuleType<Name>>}
         */
        async getData(): Promise<ModuleType<Name>> {
            if (!this.lastFetchTime || (Date.now() - this.lastFetchTime) > 5 * 60 * 1000) {
                await this.refreshData();
            }
            return this.data;
        }

        isEnabled(): boolean {
            return this.enabled;
        }

        /**
         * Changes the state of the module (enabled/disabled) and updates the database.
         * @param enabled - A boolean indicating whether to enable or disable the module.
         */
        async changeModuleState(enabled: boolean) {
            this.enabled = enabled;
            const settings = {
                guild_id: this.guildId,
                module_name: this.name,
                enabled: enabled ? 1 : 0,
                created_timestamp: Date.now(),
                edited_timestamp: Date.now()
            };
            await Database()
                .table('modules_settings')
                .insert(settings)
                .onConflict(['guild_id', 'module_name'])
                .merge();
        }

        /**
         * Loads the guild data for the module from the database.
         * It sets the enabled state based on the database settings.
         */
        async loadGuildData() {
            const settings = await Database()
                .table('modules_settings')
                .where('guild_id', this.guildId)
                .andWhere('module_name', this.name)
                .first();
            if (settings) {
                this.enabled = settings.enabled === 1;
            }
        }
    }
}

// == Usage Example ==
// Test code to demonstrate usage of the Config.Module class
/*
type MessageCounter = {
    guildSettings: MessageCounterSettings[];
    channelList: MessageCounterChannelList[];
}

let mc = new Settings.ModuleConfig<MessageCounter, any>("MessageCounter");
let mcTables = [
    { tableName: "message_counter_guild_settings", alias: "guildSettings" },
    { tableName: "message_counter_channel_list", alias: "channelList" }
];
mc.addTables(mcTables);

mc.addProcessingFunction((data) => {
    // Example processing function that checks if the first guild setting is hidden
    // and if a specific channel exists in the channel list
    // Check if the first guild setting is hidden
    if (data.guildSettings[0].is_hidden) {
        logger?.info("The first guild setting is hidden.");
    }

    // Check if a specific channel exists in the channel list
    const channelExists: boolean = data.channelList.some((el) => el.channel_id == "12314");
    if (channelExists) {
        logger?.info("The channel with ID 12314 exists in the channel list.");
    }
    return { xx: "example" };
});

let manager = new Settings.Manager();
// Check if a module is enabled for a specific guild ID
manager.getModule('42', "AutoPurge").isEnabled();
// Add a module template for MessageCounter
manager.addModuleTemplate(mc);
// Check if a module is enabled for a specific guild ID
manager.isModuleEnabled('42', "MessageCounter");
// Add guild modules for a specific guild ID
manager.addGuildModules('42');
*/