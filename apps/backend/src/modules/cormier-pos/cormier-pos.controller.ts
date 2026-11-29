import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  posCustomerCreateSchema,
  posRoundSchema,
  posTicketStatusSchema,
  type PosCustomerCreateDto,
  type PosRoundDto,
  type PosTicketStatusDto,
  type SessionUser,
} from '@nodedr-restaurant/types';
import { Auth } from '../../common/decorators/auth.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { BranchAccessService } from '../../common/services/branch-access.service';
import { CormierPosService } from './cormier-pos.service';

// Cormier RMS — POS of the V15.7 interface (étape 2).
@ApiTags('cormier-pos')
@Controller('v1/cormier/pos')
export class CormierPosController {
  constructor(
    private readonly pos: CormierPosService,
    private readonly branchAccess: BranchAccessService,
  ) {}

  @Auth()
  @Get('bootstrap')
  async bootstrap(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.pos.bootstrap(u, branchId);
  }

  @Auth('orders.create')
  @Post('customers')
  async createCustomer(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Body(new ZodValidationPipe(posCustomerCreateSchema))
    body: PosCustomerCreateDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.pos.createCustomer(u, branchId, body);
  }

  @Auth('orders.create')
  @Post('customers/:id/rounds')
  async sendRound(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(posRoundSchema)) body: PosRoundDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.pos.sendRound(u, branchId, id, body);
  }

  @Auth('orders.create')
  @Post('rounds/:id/launch')
  async launch(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.pos.launchRound(u, branchId, id);
  }

  @Auth('kds.manage')
  @Post('tickets/:id/status')
  async ticketStatus(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(posTicketStatusSchema))
    body: PosTicketStatusDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.pos.setTicketStatus(u, branchId, id, body.status);
  }
}
