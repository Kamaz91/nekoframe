import type { Snowflake } from "discord.js";
import type { Knex } from "knex";
import type { ConfigModules } from "./index.js";
import type { Logger } from "./logger.js";

export namespace Settings {
    type GuildId = string | Snowflake;
    /**
     * Names of the modules registered in {@link ConfigModules}. Falls back to
     * `string` while nothing augmented the registry (inside the framework).
     */
    export type ModuleName = [keyof ConfigModules] extends [never] ? string : keyof ConfigModules;
    export type ModuleType<Name extends ModuleName> = Name extends keyof ConfigModules ? ConfigModules[Name] : any;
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
        private ModulesTemplates: Map<ModuleName, ModuleConfig<any, any>> = new Map();

        /**
         * @param isDatabaseUp - lets modules fall back to the settings they already
         * have without querying a database known to be down.
         */
        constructor(
            private readonly db: Knex,
            private readonly logger?: Logger,
            private readonly isDatabaseUp: () => boolean = () => true
        ) { }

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
                const module = new Module(moduleTemplate, guildId, this.db, this.logger, this.isDatabaseUp);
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


        /**
         * Loads the enabled state of every module of the guild.
         * Resolves once every module finished loading (failures are logged).
         */
        loadGuildData(guildId: GuildId): Promise<void> {
            const guildModules = this.GuildModules.get(guildId);
            if (!guildModules) {
                throw new Error(`Guild modules for guild ${guildId} do not exist.`);
            }
            // Load data for each module in the guild
            const loading = Array.from(guildModules.getModulesForGuild()?.values() ?? []).map(module =>
                module.loadGuildData()
                    .then(() => this.logger?.info(`[Settings] Loaded data for module: ${module.name} for guild: ${guildId}`))
                    .catch(error => this.logger?.error(`[Settings] Error loading data for module: ${module.name} for guild: ${guildId}: ${error}`))
            );
            return Promise.all(loading).then(() => undefined);
        }

        /**
         * Loads the enabled state of the modules whose earlier load failed.
         * Called by the Bot at start and when the database is back.
         * @returns {Promise<boolean>} - true when nothing is missing any more.
         */
        async loadMissingGuildData(): Promise<boolean> {
            const isComplete = (guildModules: GuildModules) =>
                Array.from(guildModules.getModulesForGuild()?.values() ?? []).every(module => module.isLoaded());

            await Promise.all(Array.from(this.GuildModules)
                .filter(([, guildModules]) => !isComplete(guildModules))
                .map(([guildId]) => this.loadGuildData(guildId)));
            return Array.from(this.GuildModules.values()).every(isComplete);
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
        isModuleEnabled(moduleName: ModuleName): boolean {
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
        public name: ModuleName;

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
        constructor(name: ModuleName) {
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


        async getDataFromDatabase(guildId: GuildId, db: Knex): Promise<Database> {
            // A failed query rejects: an unreachable table must not look like an empty one.
            const results = await Promise.all(
                this.dataTablesList.map(table =>
                    db.table(table.tableName)
                        .where('guild_id', guildId)
                        .then(rows => ({ alias: table.alias, rows }))
                )
            );

            const data = {} as Record<string, any[]>;
            for (const result of results) {
                data[result.alias] = result.rows;
            }
            return data as Database;
        }

        /**
         * Processes the raw data fetched from the database using the defined processing function.
         * If no processing function is defined, it returns an empty object of type Structure.
         * @param guildId - The ID of the guild to fetch data for.
         * @returns {Promise<Structure>} - A promise that resolves to the processed data structure.
         */
        async processData(guildId: GuildId, db: Knex): Promise<Structure> {
            let rawData = await this.getDataFromDatabase(guildId, db);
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
        private loaded: boolean = false;

        private db: Knex;
        private logger?: Logger;
        private isDatabaseUp: () => boolean;

        constructor(moduleTemplate: ModuleConfig<any, ModuleType<Name>>, guildId: GuildId, db: Knex, logger?: Logger, isDatabaseUp: () => boolean = () => true) {
            this.isDatabaseUp = isDatabaseUp;
            this.db = db;
            this.logger = logger;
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
            this.logger?.info(`[Settings] Refreshing data for module: ${this.name} for guild: ${this.guildId}`);
            try {
                const processedData = await this.config.processData(this.guildId, this.db);
                this.data = processedData;
                this.lastFetchTime = Date.now();
            } catch (error) {
                this.logger?.error(`[Settings] Error refreshing data for module: ${this.name} for guild: ${this.guildId}: ${error}`);
                throw error;
            }
        }

        /**
         * Retrieves the module's data, refreshing it if it hasn't been fetched in the last 5 minutes.
         * When the refresh fails, the data fetched before is returned.
         * @throws {Error} If the data could not be fetched and never was before.
         * @returns {Promise<ModuleType<Name>>}
         */
        async getData(): Promise<ModuleType<Name>> {
            if (!this.lastFetchTime || (Date.now() - this.lastFetchTime) > 5 * 60 * 1000) {
                if (this.lastFetchTime && !this.isDatabaseUp()) return this.data;
                try {
                    await this.refreshData();
                } catch (error) {
                    if (!this.lastFetchTime) throw error;
                }
            }
            return this.data;
        }

        isEnabled(): boolean {
            return this.enabled;
        }

        /** Whether the enabled state has been read from the database. */
        isLoaded(): boolean {
            return this.loaded;
        }

        /**
         * Changes the state of the module (enabled/disabled) and updates the database.
         * @param enabled - A boolean indicating whether to enable or disable the module.
         */
        async changeModuleState(enabled: boolean) {
            const settings = {
                guild_id: this.guildId,
                module_name: this.name,
                enabled: enabled,
                created_timestamp: Date.now(),
                edited_timestamp: Date.now()
            };
            await this.db
                .table('modules_settings')
                .insert(settings)
                .onConflict(['guild_id', 'module_name'])
                .merge();
            this.enabled = enabled;
            this.loaded = true;
        }

        /**
         * Loads the guild data for the module from the database.
         * It sets the enabled state based on the database settings.
         */
        async loadGuildData() {
            const settings = await this.db
                .table('modules_settings')
                .where('guild_id', this.guildId)
                .andWhere('module_name', this.name)
                .first();
            if (settings) {
                // PostgreSQL returns a boolean, MySQL returned 0/1.
                this.enabled = settings.enabled === true || settings.enabled === 1;
            }
            this.loaded = true;
        }
    }
}
