import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  posDiscountSchema,
  posPaymentSchema,
  posRateSchema,
  posTaxExemptSchema,
  posZoneSchema,
  type PosDiscountDto,
  type PosPaymentDto,
  type PosRateDto,
  type PosTaxExemptDto,
  type PosZoneDto,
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
import { CormierBillingService } from './cormier-billing.service';
import { CormierPosService } from './cormier-pos.service';

// Cormier RMS — POS of the V15.7 interface (étape 2).
@ApiTags('cormier-pos')
@Controller('v1/cormier/pos')
export class CormierPosController {
  constructor(
    private readonly pos: CormierPosService,
    private readonly billing: CormierBillingService,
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

  // --- Encaissement (étape 2d) ---

  @Auth('bills.print')
  @Post('customers/:id/payments')
  async pay(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(posPaymentSchema)) body: PosPaymentDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.billing.pay(u, branchId, id, body);
  }

  @Auth('discounts.apply')
  @Post('customers/:id/discount')
  async discount(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(posDiscountSchema)) body: PosDiscountDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.billing.discount(u, branchId, id, body);
  }

  @Auth('discounts.apply')
  @Delete('customers/:id/discount')
  async removeDiscount(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.billing.removeDiscount(u, branchId, id);
  }

  @Auth('tax.exempt')
  @Post('customers/:id/tax-exempt')
  async exempt(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(posTaxExemptSchema)) body: PosTaxExemptDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.billing.exempt(u, branchId, id, body);
  }

  @Auth('tax.exempt')
  @Delete('customers/:id/tax-exempt')
  async restoreTax(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.billing.exempt(u, branchId, id, null);
  }

  @Auth('orders.edit')
  @Post('customers/:id/zone')
  async zone(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(posZoneSchema)) body: PosZoneDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.billing.changeZone(u, branchId, id, body.zone);
  }

  @Auth('settings.manage')
  @Post('rates')
  async rate(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Body(new ZodValidationPipe(posRateSchema)) body: PosRateDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.billing.setRate(u, branchId, body.usd);
  }
}
