import moment from "moment";
import { Database } from "../../../services/database/index.js";
import logger from "../../../services/logger/index.js";
import { NewReminder, Reminder } from "../Types/reminder.js";

/**
 * Inserts a new reminder.
 * @param data - reminder to store.
 * @returns true when the reminder has been saved.
 */
export function addReminder(data: NewReminder): Promise<boolean> {
    return Database()
        .table('memento_data')
        .insert({
            user_id: data.user_id,
            guild_id: data.guild_id,
            channel_id: data.channel_id,
            message_id: data.message_id,
            message_link: data.message_link,
            type: data.type,
            additional_text: data.additional_text,
            created_timestamp: moment().valueOf(),
            fulfillment_timestamp: data.fulfillment_timestamp,
            is_active: 1
        })
        // PostgreSQL only returns the inserted rows when asked to.
        .returning("id")
        .then((rows) => {
            if (rows.length > 0) {
                return true;
            } else {
                logger.error("Reminder: the reminder has not been inserted into the database");
                return false;
            }
        })
        .catch((error) => {
            logger.error("Reminder: Cant add reminder to database");
            logger.error(JSON.stringify(error));
            return false;
        });
}

/**
 * Returns every active reminder of the user, oldest fulfillment time first.
 * Reminders are bound to the account, so reminders created on other guilds and
 * in DMs are returned as well.
 * @param user_id - owner of the reminders.
 */
export function getActiveReminders(user_id: string): Promise<Reminder[]> {
    return Database()
        .table('memento_data')
        .select()
        .where({
            user_id: user_id,
            is_active: 1
        })
        .orderBy('fulfillment_timestamp', 'asc')
        .then((rows) => rows as Reminder[])
        .catch((error) => {
            logger.error("Reminder: Cant fetch user reminders");
            logger.error(JSON.stringify(error));
            return new Array<Reminder>();
        });
}

/**
 * Checks whether the user already owns the maximum number of active reminders.
 * @param user_id - owner of the reminders.
 * @param Limit - maximum number of active reminders.
 */
export function isUserReachActiveReminderLimit(user_id: string, Limit: number): Promise<boolean> {
    return Database()
        .table('memento_data')
        .select()
        .where({
            user_id: user_id,
            is_active: 1
        })
        .then((rows) => {
            return rows.length >= Limit ? true : false;
        })
        .catch((error) => {
            logger.error("Reminder: Error While checking reminders");
            logger.error(JSON.stringify(error));
            return false;
        });
}

/**
 * Returns every active reminder whose time has come.
 */
export function fetchActiveData(): Promise<Reminder[]> {
    return Database()
        .table('memento_data')
        .where({
            is_active: 1
        })
        .andWhere(
            'fulfillment_timestamp', '<', moment().valueOf()
        )
        .then((rows) => rows as Reminder[])
        .catch((error) => {
            logger.error("Reminder updateReminded error");
            logger.error(JSON.stringify(error));
            return new Array<Reminder>();
        });
}

/**
 * Marks a reminder as already sent.
 * @param id - reminder id.
 */
export function updateReminded(id: number) {
    return Database()
        .table('memento_data')
        .update({
            is_active: 0
        })
        .where({
            id: id
        })
        .then()
        .catch((error) => {
            logger.error("Reminder updateReminded error");
            logger.error(JSON.stringify(error));
        });
}
