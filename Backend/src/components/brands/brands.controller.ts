import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { User } from '../../contracts';
import { BrandOwner, CurrentUser, SuperAdmin } from '../../common/auth.decorators';
import { BrandAccessGuard } from './brand-access.guard';
import {
  AccessKeyListQueryDto,
  BrandListQueryDto,
  CreateAccessKeyDto,
  CreateBrandDto,
  CreatePlanDto,
  GrantEntitlementDto,
  PlanListQueryDto,
  RedeemBrandDto,
  UpdateBrandDto,
  UpdateBrandOwnerNoteDto,
} from './brands.dto';
import { BrandsService } from './brands.service';

@ApiTags('Brands')
@ApiBearerAuth()
@Controller('me/brands')
export class MeBrandsController {
  constructor(private readonly brands: BrandsService) {}

  @Get()
  list(@CurrentUser('id') userId: string, @Query() query: BrandListQueryDto) {
    return this.brands.listForUser(userId, query);
  }

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  redeem(@CurrentUser('id') userId: string, @CurrentUser('email') email: string, @Body() dto: RedeemBrandDto) {
    return this.brands.redeem(userId, email, dto);
  }
}

@ApiTags('Brands')
@ApiBearerAuth()
@UseGuards(BrandAccessGuard)
@Controller('brands')
export class BrandsController {
  constructor(private readonly brands: BrandsService) {}

  @Get(':brandId')
  get(@CurrentUser() user: User, @Param('brandId', ParseUUIDPipe) brandId: string) {
    return this.brands.getForMember(user.id, brandId, user.superAdmin);
  }

  @Get(':brandId/owner-note')
  ownerNote(@Param('brandId', ParseUUIDPipe) brandId: string) {
    return this.brands.getOwnerNote(brandId);
  }

  @BrandOwner()
  @Patch(':brandId/owner-note')
  updateOwnerNote(
    @CurrentUser('id') actorId: string,
    @Param('brandId', ParseUUIDPipe) brandId: string,
    @Body() dto: UpdateBrandOwnerNoteDto,
  ) {
    return this.brands.updateOwnerNote(actorId, brandId, dto);
  }

  @BrandOwner()
  @Patch(':brandId')
  update(
    @CurrentUser() user: User,
    @Param('brandId', ParseUUIDPipe) brandId: string,
    @Body() dto: UpdateBrandDto,
  ) {
    return this.brands.updateForOwner(brandId, dto, user.superAdmin);
  }
}

@ApiTags('Admin')
@ApiBearerAuth()
@SuperAdmin()
@Controller('admin/brands')
export class AdminBrandsController {
  constructor(private readonly brands: BrandsService) {}

  @Get()
  list(@Query() query: BrandListQueryDto) {
    return this.brands.listBrands(query);
  }

  @Post()
  create(@CurrentUser('id') actorId: string, @Body() dto: CreateBrandDto) {
    return this.brands.createBrand(actorId, dto);
  }

  @Get(':brandId/owner-note')
  ownerNote(@Param('brandId', ParseUUIDPipe) brandId: string) {
    return this.brands.getOwnerNote(brandId);
  }

  @Post(':brandId/entitlements')
  grant(
    @CurrentUser('id') actorId: string,
    @Param('brandId', ParseUUIDPipe) brandId: string,
    @Body() dto: GrantEntitlementDto,
  ) {
    return this.brands.grantEntitlement(actorId, brandId, dto);
  }
}

@ApiTags('Admin')
@ApiBearerAuth()
@SuperAdmin()
@Controller('admin/plans')
export class AdminPlansController {
  constructor(private readonly brands: BrandsService) {}

  @Get()
  list(@Query() query: PlanListQueryDto) {
    return this.brands.listPlans(query);
  }

  @Post()
  create(@Body() dto: CreatePlanDto) {
    return this.brands.createPlan(dto);
  }
}

@ApiTags('Admin')
@ApiBearerAuth()
@SuperAdmin()
@Controller('admin/access-keys')
export class AdminAccessKeysController {
  constructor(private readonly brands: BrandsService) {}

  @Get()
  list(@Query() query: AccessKeyListQueryDto) {
    return this.brands.listAccessKeys(query);
  }

  @Post()
  create(@CurrentUser('id') actorId: string, @Body() dto: CreateAccessKeyDto) {
    return this.brands.createAccessKey(actorId, dto);
  }
}
