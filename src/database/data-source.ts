import 'reflect-metadata';
import { config } from 'dotenv';
import { DataSource } from 'typeorm';
import { envFile, validateEnvironment } from '../configuration/environment';
import { UserEntity } from './user.entity';
import { InitialUsers1700000000000 } from './migrations/1700000000000-InitialUsers';
import { AddGoogleAuth1700000000001 } from './migrations/1700000000001-AddGoogleAuth';
config({ path: envFile, quiet: true });
const env = validateEnvironment(process.env);
export default new DataSource({
  type: 'postgres',
  installExtensions: false,
  url: String(env.DATABASE_URL),
  ssl: env.DB_SSL ? { rejectUnauthorized: true } : false,
  entities: [UserEntity],
  migrations: [InitialUsers1700000000000, AddGoogleAuth1700000000001],
  synchronize: false,
});
