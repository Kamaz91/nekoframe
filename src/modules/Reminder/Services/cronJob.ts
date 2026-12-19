import { CronJob } from "cron";
import Client from "../../../core/Connection.js";
import logger from "../../../services/logger/index.js";
import { EmbedBuilder } from "discord.js";
import { fetchActiveData, updateReminded } from "./database.js";

var reminderLoop = new CronJob('0 */1 * * * *', ReminderJob);

process.on("SIGINT", () => {
    reminderLoop.stop();
});

export function StartCron() {
    logger.info("Reminder: cronJob started");
    reminderLoop.start();
}

async function ReminderJob() {
    logger.info("Reminder: checking...");
    var data = await fetchActiveData();
    if (data.length > 0) {
        for (let el of data) {
            var user = await Client.users.fetch(el.user_id);

            const embed = new EmbedBuilder()
                .setTimestamp()
                .setDescription('Reminder')
                .addFields({ name: 'Link to the message', value: el.message_link })
                .setColor([37, 154, 72]) //#259A48
                .addFields({ name: 'Text:', value: el.additional_text });

            user.send({ embeds: [embed] })
                .catch((error) => {
                    logger.error("Reminder ReminderJob user send error");
                    logger.error(JSON.stringify(error));
                });

            updateReminded(el.id);
        }
    }
}
