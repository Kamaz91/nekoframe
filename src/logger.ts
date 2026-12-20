import fs from "fs";
import path from "path";
import winston from "winston";

export type Logger = winston.Logger;

export type LogLevelName = "error" | "warn" | "info" | "debug";

export interface LoggerOptions {
    /** 0 error, 1 warn, 2 info, 3 debug - or the level name. Default: info. */
    level?: number | LogLevelName;
    /** Directory for the daily log file. Console only when omitted. */
    dir?: string;
}

const levels = {
    error: 0,
    warn: 1,
    info: 2,
    debug: 3,
};

const pad = (value: number, length = 2) => String(value).padStart(length, "0");

/** YYYY-MM-DD HH:mm:ss.SSS in local time. */
function timestamp(date = new Date()) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} `
        + `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
}

function resolveLevel(level: LoggerOptions["level"]): LogLevelName {
    if (typeof level === "string" && level in levels) {
        return level;
    }
    if (typeof level === "number" && !Number.isNaN(level)) {
        const index = Math.min(Math.abs(Math.trunc(level)), 3);
        return Object.keys(levels)[index] as LogLevelName;
    }
    return "info";
}

/**
 * Creates the winston logger used by the framework.
 * Messages are printed as `[timestamp] [LEVEL] message`, the file (if any) is
 * named after the day the process started: `DD-MM-YYYY_all.log`.
 */
export function createLogger(options: LoggerOptions = {}): Logger {
    const level = resolveLevel(options.level);
    const transports: winston.transport[] = [new winston.transports.Console()];

    if (options.dir) {
        fs.mkdirSync(options.dir, { recursive: true });
        const now = new Date();
        const fileName = `${pad(now.getDate())}-${pad(now.getMonth() + 1)}-${now.getFullYear()}_all.log`;
        transports.push(new winston.transports.File({ filename: path.join(options.dir, fileName), level }));
    }

    return winston.createLogger({
        levels,
        level,
        format: winston.format.printf(({ level, message }) => `[${timestamp()}] [${level.toUpperCase()}] ${message}`),
        transports,
    });
}
