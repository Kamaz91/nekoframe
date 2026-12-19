import { Embed, Message } from "discord.js";
import Client from "../../../core/Connection.js";
import { settingsManager } from "../../../core/Settings.js";
import logger from "../../../services/logger/index.js";
import { wait } from "../../../utils/index.js";

import { LinkChangerUrl as Url } from "../Types/linkChanger.js";

function detectURLToReplace(url: string, object: { domain: string; tld: string }): boolean {
    const { domain, tld } = object;
    const pattern = new RegExp(`(^|\\s)(https?:\\/\\/)(www\\.)?${domain}\\.${tld}(\\S*)`, "i");
    return pattern.test(url);
}

function detectURLs(text: string): boolean {
    return /(https?:\/\/[^\s]+)/gi.test(text);
}

function replaceDomain(url: string, object: { domain: string; tld: string; domainChangeTo: string; tldChangeTo: string }): string {
    const { domain, tld, domainChangeTo, tldChangeTo } = object;
    const pattern = new RegExp(`(^|\\s)(https?:\\/\\/)(www\\.)?${domain}\\.${tld}(\\S*)`, "gi");
    return url.replace(pattern, `$1$2$3${domainChangeTo}.${tldChangeTo}$4`);
}

function extractURLsFromString(text: string): string {
    const matches = text.match(/(https?:\/\/[^\s]+)/gi);
    return matches?.join("\n") ?? "";
}

function processText(message: Message, url: Url): void {
    const data = { domain: url.domain, tld: url.tld, domainChangeTo: url.domainChangeTo, tldChangeTo: url.tldChangeTo };
    if (detectURLToReplace(message.content, data) && url.bots && message.author.id !== Client.user.id) {
        let replacedText = replaceDomain(message.content, data);
        replacedText = url.removeText ? extractURLsFromString(replacedText) : replacedText;
        if (!message.channel.isSendable()) return;

        if (url.type === "reply") {
            message.reply({ content: replacedText, allowedMentions: { repliedUser: false } }).catch((e) => {
                logger.error("[LinkChanger] reply error");
                logger.error(JSON.stringify(e));
            });
        }
        if (url.type === "delete") {
            message.channel.send({ content: replacedText, allowedMentions: { repliedUser: false } }).catch((e) => {
                logger.error("[LinkChanger] send error");
                logger.error(JSON.stringify(e));
            });
            message.delete().catch((e) => {
                logger.error("[LinkChanger] delete error");
                logger.error(JSON.stringify(e));
            });
        }
    }
}

function isEmbeds(embeds: Embed[], url: Url): boolean {
    if (!url.checkEmbed || embeds.length === 0) return false;
    return embeds.some((e) => e.data.url || e.data.title || e.data.description);
}

export async function processMessage(message: Message): Promise<void> {
    if (!message.inGuild() || !detectURLs(message.content)) return;

    try {
        if (!settingsManager.hasGuild(message.guildId)) return;
        if (!settingsManager.isModuleEnabled(message.guildId, "LinkChanger")) return;

        const settings = await settingsManager.getModule(message.guildId, "LinkChanger").getData();

        await wait(1500);
        for (const url of settings.urls) {
            if (!isEmbeds(message.embeds, url)) {
                processText(message, url);
            }
        }
    } catch (error) {
        logger.error("[LinkChanger] processMessage error");
        logger.error(error);
    }
}
