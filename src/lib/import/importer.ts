import { refused, type ImportResult } from './book';
import type { WorkerReply, WorkerRequest } from './protocol';

export interface Imported {
  readonly hash: string;
  readonly result: ImportResult;
}

/** Runs imports in a Web Worker so the window stays responsive while a big book is read. */
export class Importer {
  #worker: Worker | undefined;
  #next = 0;
  readonly #waiting = new Map<number, (reply: Imported) => void>();

  #start(): Worker {
    if (this.#worker) return this.#worker;
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<WorkerReply>) => {
      this.#waiting.get(event.data.id)?.(event.data);
      this.#waiting.delete(event.data.id);
    };
    // A crash (out of memory, a script that failed to load) fails what was waiting; the next read starts afresh.
    worker.onerror = (event) => {
      event.preventDefault();
      this.#stop(event.message || 'The importer stopped unexpectedly.');
    };
    this.#worker = worker;
    return worker;
  }

  #stop(detail: string) {
    this.#worker?.terminate();
    this.#worker = undefined;
    for (const resolve of this.#waiting.values()) {
      resolve({ hash: '', result: refused({ kind: 'damaged', detail }) });
    }
    this.#waiting.clear();
  }

  read(name: string, bytes: Uint8Array): Promise<Imported> {
    const worker = this.#start();
    const id = (this.#next += 1);
    return new Promise((resolve) => {
      this.#waiting.set(id, resolve);
      const request: WorkerRequest = { id, name, bytes };
      worker.postMessage(request, [bytes.buffer]);
    });
  }

  dispose() {
    this.#stop('Pagewright closed the importer.');
  }
}
