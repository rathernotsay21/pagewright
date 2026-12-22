/// <reference lib="webworker" />
import { fingerprint } from './fingerprint';
import { readBook } from './read-book';
import type { WorkerReply, WorkerRequest } from './protocol';

// pdf.js normally starts its own worker; inside this one it runs in place.
async function preparePdf() {
  const pdfWorker: unknown = await import('pdfjs-dist/legacy/build/pdf.worker.mjs');
  (globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = pdfWorker;
}

const scope = self as unknown as DedicatedWorkerGlobalScope;

scope.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const { id, name, bytes } = event.data;
  let reply: WorkerReply;
  try {
    if (name.toLowerCase().endsWith('.pdf')) await preparePdf();
    const [hash, result] = await Promise.all([fingerprint(bytes), readBook(bytes, name)]);
    reply = { id, hash, result };
  } catch (error) {
    reply = {
      id,
      hash: '',
      result: {
        ok: false,
        problem: {
          kind: 'damaged',
          detail: error instanceof Error ? error.message : String(error),
        },
      },
    };
  }
  scope.postMessage(
    reply,
    reply.result.ok && reply.result.book.cover ? [reply.result.book.cover.bytes.buffer] : [],
  );
};
