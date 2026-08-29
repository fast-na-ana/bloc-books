import { Fyo } from 'fyo';

interface Session {
  user: string;
}

/**
 * Tracks which local user is stamped onto `createdBy` / `modifiedBy`.
 *
 * This is not a login or permission system: the app runs entirely on one
 * machine with no network authentication. Restricted actions are gated by the
 * admin password instead (see `src/utils/adminGuard.ts`).
 */
export class AuthHandler {
  #session: Session;
  fyo: Fyo;

  constructor(fyo: Fyo) {
    this.fyo = fyo;
    this.#session = { user: '' };
  }

  set user(value: string) {
    this.#session.user = value;
  }

  get user(): string {
    return this.#session.user;
  }

  get session(): Readonly<Session> {
    return { ...this.#session };
  }

  init() {
    return null;
  }
}
