import { Controller, Get, Req } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { Request } from 'express';
import { setup } from '../src/setup';

@Controller('client')
class ClientController {
  @Get() read(@Req() req: Request) { return { ip: req.ip }; }
}

describe('Explicit proxy trust', () => {
  it.each([
    ['', false],
    ['172.18.0.0/16,172.19.0.0/16', false],
    ['loopback', true],
  ])('trusts only configured networks: %s', async (cidrs, trusted) => {
    const module = await Test.createTestingModule({
      controllers: [ClientController],
      providers: [{ provide: ConfigService, useValue: {
        get: (name: string) => name === 'TRUSTED_PROXY_CIDRS' ? cidrs : undefined,
        getOrThrow: () => 'http://localhost:3000',
      } }],
    }).compile();
    const app = module.createNestApplication();
    setup(app);
    await app.init();
    try {
      const first = await request(app.getHttpServer()).get('/api/v1/client').set('X-Forwarded-For', '203.0.113.7').expect(200);
      const second = await request(app.getHttpServer()).get('/api/v1/client').set('X-Forwarded-For', '203.0.113.8').expect(200);
      expect(first.body.data.ip === '203.0.113.7').toBe(trusted);
      expect(first.body.data.ip !== second.body.data.ip).toBe(trusted);
    } finally { await app.close(); }
  });
});
