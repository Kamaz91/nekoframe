import { EventEmitter } from "events";

/**
 * In-memory key/value store with optional per-element timeouts.
 * Emits `timeout` with `{ elementId, data }` when an element expires.
 */
export class Store<T> extends EventEmitter {
    public Storage: Map<string, T> = new Map();
    public Timeouts: Map<string, ReturnType<typeof setTimeout>> = new Map();

    addElement(id: string, data: T, timeout?: number) {
        if (this.Storage.has(id)) {
            throw `Element with id:${id} exist`;
        }

        this.Storage.set(id, data);

        if (timeout) {
            this.setTimer(id, timeout);
        }
    }
    editElement(id: string, data: T) {
        if (!this.Storage.has(id)) {
            throw `Element with id:${id} not exist`;
        }
        this.Storage.set(id, data);
    }
    getElement(id: string): T | undefined {
        if (!this.Storage.has(id)) {
            throw `Element with id:${id} not exist`;
        }
        return this.Storage.get(id);
    }
    removeElement(id: string) {
        if (!this.Storage.has(id)) {
            throw `Element with id:${id} not exist`;
        }
        this.Storage.delete(id);
    }
    resetTimer(id: string, timeout: number) {
        if (!this.Timeouts.has(id)) {
            throw "Cannot reset, Timeout not exist id:" + id;
        }
        clearTimeout(this.Timeouts.get(id));
        // Drop the old entry, setTimer refuses to overwrite an existing one.
        this.Timeouts.delete(id);
        this.setTimer(id, timeout);
    }
    setTimer(id: string, timeout: number) {
        if (this.Timeouts.has(id)) {
            throw "Timeout is already set for id:" + id;
        }
        if (!this.Storage.has(id)) {
            throw "Cannot set Timeout element not exist id:" + id;
        }

        const timer = setTimeout(() => {
            this.emit("timeout", { elementId: id, data: this.Storage.get(id) });
            this.Storage.delete(id);
            this.Timeouts.delete(id);
        }, timeout);
        this.Timeouts.set(id, timer);
    }
}
