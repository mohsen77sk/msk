import { Injectable } from '@angular/core';
import { openDB } from 'idb';
import { HttpContextToken, HttpErrorResponse } from '@angular/common/http';
import { TimeoutError } from 'rxjs';

export const POS_OFFLINE_READ = new HttpContextToken(() => false);

/** Only transport failures are eligible for offline acceptance/cache fallback. */
export function isOfflineError(error: unknown): boolean {
  return error instanceof TimeoutError || (error instanceof HttpErrorResponse && error.status === 0);
}

/** Mirza's durable local data. No tokens are stored here. Writes resolve after commit. */
@Injectable({ providedIn: 'root' })
export class OfflineStorageService {
  private _db = openDB('mirza-pos-offline', 1, {
    upgrade(db) {
      db.createObjectStore('data');
    },
  });

  async get<T>(key: string): Promise<T | undefined> {
    return (await this._db).get('data', key);
  }

  async put<T>(key: string, value: T): Promise<void> {
    await (await this._db).put('data', value, key);
  }

  async remove(key: string): Promise<void> {
    await (await this._db).delete('data', key);
  }

  async list<T>(prefix: string): Promise<T[]> {
    return (await this._db).getAll('data', IDBKeyRange.bound(prefix, `${prefix}\uffff`));
  }
}
