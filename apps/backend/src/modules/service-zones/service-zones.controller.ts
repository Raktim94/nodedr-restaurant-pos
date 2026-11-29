import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UsePipes,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  serviceZoneSchema,
  serviceZoneUpdateSchema,
  type ServiceZoneDto,
  type ServiceZoneUpdateDto,
  type SessionUser,
} from '@nodedr-restaurant/types';
import { Auth } from '../../common/decorators/auth.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { BranchAccessService } from '../../common/services/branch-access.service';
import { ServiceZonesService } from './service-zones.service';

// Cormier RMS — service zones. Listing is open to anyone who takes orders;
// changes need tables.manage and are audit-logged with before/after values.
@ApiTags('service-zones')
@Controller('v1/service-zones')
export class ServiceZonesController {
  constructor(
    private readonly zones: ServiceZonesService,
    private readonly branchAccess: BranchAccessService,
  ) {}

  @Auth('orders.create')
  @Get()
  async list(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Query('all') all?: string,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.zones.list(branchId, all === '1' || all === 'true');
  }

  @Auth('tables.manage')
  @Post()
  @UsePipes(new ZodValidationPipe(serviceZoneSchema))
  async create(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Body() body: ServiceZoneDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.zones.create(branchId, u.id, body);
  }

  @Auth('tables.manage')
  @Post('defaults')
  async defaults(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.zones.createDefaults(branchId, u.id);
  }

  @Auth('tables.manage')
  @Patch(':id')
  @UsePipes(new ZodValidationPipe(serviceZoneUpdateSchema))
  async update(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body() body: ServiceZoneUpdateDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.zones.update(branchId, id, u.id, body);
  }

  @Auth('tables.manage')
  @Delete(':id')
  async remove(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.zones.remove(branchId, id, u.id);
  }
}
