import * as argon2 from 'argon2';
import bcrypt from 'bcryptjs';

export type PasswordAlgo = 'argon2' | 'bcrypt';

export const hashPassword = (password: string) => argon2.hash(password, { type: argon2.argon2id });

export function passwordAlgoFor(hash: string): PasswordAlgo {
  return hash.startsWith('$2') ? 'bcrypt' : 'argon2';
}

export function verifyPassword(hash: string, password: string) {
  return passwordAlgoFor(hash) === 'bcrypt' ? bcrypt.compare(password, hash) : argon2.verify(hash, password);
}
