import type { ImportResult } from './book';

export interface WorkerRequest {
  readonly id: number;
  readonly name: string;
  readonly bytes: Uint8Array;
}

export interface WorkerReply {
  readonly id: number;
  readonly hash: string;
  readonly result: ImportResult;
}
