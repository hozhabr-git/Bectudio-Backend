import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserEntity, publicUser } from '../database/user.entity';
import { PageResult, paginationMeta } from '../common/response';
import { UsersQueryDto } from './users-query.dto';
@Injectable()
export class UsersService {
  constructor(@InjectRepository(UserEntity) private readonly users: Repository<UserEntity>) {}
  async list(query: UsersQueryDto) {
    const builder = this.users.createQueryBuilder('user');
    // Example: GET /api/v1/users?search=alex&role=user&sortBy=name&sortOrder=ASC&page=1&limit=10
    // Always bind filter values. Escape SQL LIKE wildcards so search is a literal substring.
    if (query.search)
      builder.andWhere('(user.name ILIKE :search OR user.email ILIKE :search)', {
        search: `%${query.search.replace(/[\\%_]/g, '\\$&')}%`,
      });
    if (query.role) builder.andWhere('user.role = :role', { role: query.role });
    // Extend this allowlist and the DTO together; never interpolate raw query keys.
    const columns = { name: 'user.name', email: 'user.email', createdAt: 'user.createdAt' };
    builder.orderBy(columns[query.sortBy], query.sortOrder).addOrderBy('user.id', 'ASC');
    const [users, total] = await builder
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();
    return new PageResult(users.map(publicUser), paginationMeta(query.page, query.limit, total));
  }
}
