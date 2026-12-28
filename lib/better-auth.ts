import { randomBytes } from 'crypto';
import Database from 'better-sqlite3';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';
import { betterAuth } from 'better-auth';

const OPENCLAW_DIR = join(homedir(), '.openclaw');
const AUTH_SECRET_FILE = join(OPENCLAW_DIR, '.openclawfice-auth-secret');
const AUTH_DATABASE_FILE = join(OPENCLAW_DIR, 'openclawfice-auth.sqlite');

function getOrCreateAuthSecret(): string {
  mkdirSync(OPENCLAW_DIR, { recursive: true });

  if (existsSync(AUTH_SECRET_FILE)) {
    const storedSecret = readFileSync(AUTH_SECRET_FILE, 'utf-8').trim();
    if (storedSecret.length >= 32) return storedSecret;
    throw new Error(`Better Auth secret at ${AUTH_SECRET_FILE} must be at least 32 characters.`);
  }

  const secret = randomBytes(32).toString('base64url');
  try {
    writeFileSync(AUTH_SECRET_FILE, secret, { encoding: 'utf-8', flag: 'wx', mode: 0o600 });
    return secret;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    const storedSecret = readFileSync(AUTH_SECRET_FILE, 'utf-8').trim();
    if (storedSecret.length >= 32) return storedSecret;
    throw new Error(`Better Auth secret at ${AUTH_SECRET_FILE} must be at least 32 characters.`);
  }
}

mkdirSync(OPENCLAW_DIR, { recursive: true });
const database = new Database(AUTH_DATABASE_FILE);
database.pragma('journal_mode = WAL');
database.pragma('foreign_keys = ON');

const configuredOrigins = (process.env.BETTER_AUTH_TRUSTED_ORIGINS || '')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL || 'http://localhost:3333',
  trustedOrigins: [
    process.env.BETTER_AUTH_URL || 'http://localhost:3333',
    'http://127.0.0.1:3333',
    ...configuredOrigins,
  ],
  secret: process.env.BETTER_AUTH_SECRET || getOrCreateAuthSecret(),
  database,
  emailAndPassword: {
    enabled: true,
  },
});

let migrationPromise: Promise<void> | undefined;

export function ensureAuthDatabase(): Promise<void> {
  if (!migrationPromise) {
    migrationPromise = auth.$context
      .then(context => context.runMigrations())
      .catch(error => {
        migrationPromise = undefined;
        throw error;
      });
  }
  return migrationPromise;
}
