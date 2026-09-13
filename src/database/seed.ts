import dataSource from './data-source';
import { UserEntity } from './user.entity';
import { hashPassword } from '../helper/password';
async function seed() {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_PRODUCTION_SEED !== 'true')
    throw new Error('Production seeding requires ALLOW_PRODUCTION_SEED=true');
  const adminPassword = process.env.SEED_ADMIN_PASSWORD,
    userPassword = process.env.SEED_USER_PASSWORD;
  if (
    !adminPassword ||
    !userPassword ||
    [adminPassword, userPassword].some(
      (p) => p.length < 12 || p.length > 128 || p.includes('REPLACE'),
    )
  )
    throw new Error('Set unique SEED_ADMIN_PASSWORD and SEED_USER_PASSWORD (12–128 characters)');
  const adminEmail = (process.env.SEED_ADMIN_EMAIL ?? 'admin@example.com').trim().toLowerCase();
  if (
    !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(adminEmail) ||
    adminEmail.length > 254 ||
    /^member\d+@example.com$/.test(adminEmail)
  )
    throw new Error('Invalid or conflicting SEED_ADMIN_EMAIL');
  await dataSource.initialize();
  try {
    const adminHash = await hashPassword(adminPassword),
      userHash = await hashPassword(userPassword);
    await dataSource.transaction(async (manager) => {
      const users = manager.getRepository(UserEntity);
      // Idempotent: existing users, passwords, and roles are never overwritten.
      await users
        .createQueryBuilder()
        .insert()
        .values({ email: adminEmail, name: 'Alex Morgan', role: 'admin', passwordHash: adminHash })
        .orIgnore()
        .execute();
      const names = [
        'Jordan Lee',
        'Sam Rivera',
        'Taylor Brooks',
        'Casey Chen',
        'Riley Patel',
        'Morgan Blake',
        'Jamie Reed',
        'Avery Kim',
        'Quinn Davis',
        'Drew Ellis',
        'Skyler Adams',
        'Robin Singh',
      ];
      await users
        .createQueryBuilder()
        .insert()
        .values(
          names.map((name, index) => ({
            email: `member${index + 1}@example.com`,
            name,
            role: 'user' as const,
            passwordHash: userHash,
          })),
        )
        .orIgnore()
        .execute();
    });
    console.log('Seed complete: admin and 12 members (existing records preserved).');
  } finally {
    await dataSource.destroy();
  }
}
seed().catch((error) => {
  console.error(error instanceof Error ? error.message : 'Seed failed');
  process.exitCode = 1;
});
