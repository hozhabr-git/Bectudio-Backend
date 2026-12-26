import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { Repository } from 'typeorm';
import { AuthRequest, BRAND_OWNER_KEY } from '../../common/auth.decorators';
import { isBrandOwnerRole } from '../../helper/access';
import { BrandEntity, BrandMembershipEntity } from '../../database/brand.entity';

@Injectable()
export class BrandAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @InjectRepository(BrandEntity) private readonly brands: Repository<BrandEntity>,
    @InjectRepository(BrandMembershipEntity) private readonly memberships: Repository<BrandMembershipEntity>,
  ) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AuthRequest & { params: { brandId?: string } }>();
    const brandId = request.params.brandId;
    const header = request.header('x-brand-id');
    if (!brandId || !isUUID(brandId) || (header && header !== brandId))
      throw new ForbiddenException('You do not have access to this brand');
    const brand = await this.brands.findOne({ where: { id: brandId } });
    if (!brand) throw new NotFoundException('Resource not found');
    if (request.superAdmin) return true;
    const membership = await this.memberships.findOne({
      where: { brandId, userId: request.userId, status: 'ACTIVE' },
    });
    const ownerOnly = this.reflector.getAllAndOverride<boolean>(BRAND_OWNER_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!membership || (ownerOnly && !isBrandOwnerRole(membership.role)))
      throw new ForbiddenException('You do not have access to this brand');
    return true;
  }
}
