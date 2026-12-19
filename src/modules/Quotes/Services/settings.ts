import { Settings } from "../../../includes/Settings.class.js";
import type { ConfigModule } from "../../../types/module.js";

declare module "../../../types/config.js" {
    interface ConfigModules {
        Quotes: ConfigModule;
    }
}

type DB = Record<string, never>;

/**
 * ModuleConfig for Quotes.
 * The Quotes module has no per-guild settings beyond the enabled flag,
 * which is managed via loadGuildData / isEnabled().
 */
const QuotesModule = new Settings.ModuleConfig<DB, ConfigModule>("Quotes");

QuotesModule.addProcessingFunction((_data) => {
    return { enabled: false };
});

QuotesModule.addDefaults(() => ({
    enabled: false,
}));

export default QuotesModule;
