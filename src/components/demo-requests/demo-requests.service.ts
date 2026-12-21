import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DemoRequestEntity } from '../../database/demo-request.entity';

@Injectable()
export class DemoRequestsService {
  constructor(@InjectRepository(DemoRequestEntity) private readonly requests: Repository<DemoRequestEntity>) {}

  async create(userId: string, email: string, message?: string) {
    const pending = await this.requests.findOne({ where: { userId, status: 'PENDING' } });
    if (pending) throw new ConflictException('You already have a pending demo request. Our team will reach out shortly.');
    const saved = await this.requests.save(
      this.requests.create({ userId, email, message: message ?? null, status: 'PENDING' }),
    );
    return {
      id: saved.id,
      email: saved.email,
      message: saved.message,
      status: saved.status,
      createdAt: saved.createdAt.toISOString(),
    };
  }
}
