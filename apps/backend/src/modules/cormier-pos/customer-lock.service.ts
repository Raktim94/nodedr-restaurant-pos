import { Injectable } from '@nestjs/common';

// One operation at a time per customer fiche on this (local) server: two
// waiters sending, or a payment racing a send, never interleave (TEST 02).
@Injectable()
export class CustomerLockService {
  private readonly locks = new Map<string, Promise<unknown>>();

  async run<T>(customerId: string, fn: () => Promise<T>): Promise<T> {
    const key = `c:${customerId}`;
    const prev = this.locks.get(key) ?? Promise.resolve();
    const run = prev.catch(() => undefined).then(fn);
    this.locks.set(key, run);
    try {
      return await run;
    } finally {
      if (this.locks.get(key) === run) this.locks.delete(key);
    }
  }
}
