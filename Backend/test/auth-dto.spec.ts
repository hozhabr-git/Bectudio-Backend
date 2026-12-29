import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { LoginDto, RegisterDto } from '../src/components/auth/auth.dto';
import { AcceptInviteDto, CreateTeamMemberDto } from '../src/components/team/team.dto';

describe('password policy at authentication boundaries', () => {
  it('accepts a legacy password for login and normalizes email', async () => {
    const dto = plainToInstance(LoginDto, { email: ' OWNER@example.com ', password: 'legacy123' });
    expect(await validate(dto)).toHaveLength(0);
    expect(dto.email).toBe('owner@example.com');
  });

  it('requires six characters for registration, team creation and joining', async () => {
    for (const type of [RegisterDto, CreateTeamMemberDto, AcceptInviteDto]) {
      const dto = plainToInstance(type as typeof RegisterDto, { email: 'owner@example.com', password: 'short', name: 'Owner', token: 't'.repeat(30) });
      expect((await validate(dto)).some(error => error.property === 'password')).toBe(true);
      dto.password = 'six123';
      expect(await validate(dto)).toHaveLength(0);
    }
  });

  it('rejects empty and oversized login passwords', async () => {
    for (const password of ['', 'short', 'a'.repeat(129)]) {
      const dto = plainToInstance(LoginDto, { email: 'owner@example.com', password });
      expect((await validate(dto)).some(error => error.property === 'password')).toBe(true);
    }
  });
});
