import type { LinkChanger, LinkChangerSettings } from "../Types/linkChanger.js";
import { Settings } from "../../../includes/Settings.class.js";

declare module "../../../types/config.js" {
    interface ConfigModules {
        LinkChanger: LinkChanger;
    }
}

type DB = {
    domains: LinkChangerSettings[];
};

/**
 * ModuleConfig for LinkChanger.
 * processData(guildId) returns LinkChanger config for ONE guild.
 * The `enabled` state is managed separately via loadGuildData / isEnabled().
 */
const LinkChangerModule = new Settings.ModuleConfig<DB, LinkChanger>("LinkChanger");

LinkChangerModule.addTables([
    { tableName: "link_changer_domains", alias: "domains" },
]);

LinkChangerModule.addProcessingFunction((data) => {
    const urls = (data.domains ?? [])
        .filter((el) => el.on)
        .map((el) => ({
            type: el.type,
            removeText: el.remove_text,
            domain: el.domain,
            domainChangeTo: el.domain_change_to,
            checkEmbed: el.check_embed,
            tld: el.tld,
            tldChangeTo: el.tld_change_to,
            bots: el.bots,
        }));
    return { enabled: false, urls };
});

LinkChangerModule.addDefaults(() => ({
    enabled: false,
    urls: [],
}));

export default LinkChangerModule;
