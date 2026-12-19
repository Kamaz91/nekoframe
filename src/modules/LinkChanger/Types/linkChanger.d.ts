import { ConfigModule } from "../../../types/module.js";

/** A single domain replacement rule. */
export type LinkChangerUrl = {
    type: "reply" | "delete";
    removeText: boolean;
    domain: string;
    domainChangeTo: string;
    tld: string;
    tldChangeTo: string;
    checkEmbed: boolean;
    bots: boolean;
};

/** Per-guild LinkChanger configuration. */
export interface LinkChanger extends ConfigModule {
    urls: Array<LinkChangerUrl>;
}

/** Row of the `link_changer_domains` table. */
export interface LinkChangerSettings {
    id: number;
    guild_id: string;
    type: "reply" | "delete";
    remove_text: boolean;
    domain: string;
    domain_change_to: string;
    check_embed: boolean;
    tld: string;
    tld_change_to: string;
    bots: boolean;
    on: boolean;
}
