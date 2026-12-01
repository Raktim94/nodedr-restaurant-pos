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
  approvalDecisionSchema,
  cormierSupplierInvoiceSchema,
  cormierSupplierPaymentSchema,
  purchaseOrderFromRequestSchema,
  purchaseRequestCreateSchema,
  purchaseRequestDecisionSchema,
  quotationCreateSchema,
  type CormierSupplierInvoiceDto,
  type CormierSupplierPaymentDto,
  type PurchaseOrderFromRequestDto,
  type PurchaseRequestCreateDto,
  type PurchaseRequestDecisionDto,
  type QuotationCreateDto,
  receptionSchema,
  type ReceptionDto,
  transformRejectSchema,
  transformRunSchema,
  transformSettingsSchema,
  transformValidateSchema,
  type TransformRejectDto,
  type TransformRunDto,
  type TransformSettingsDto,
  type TransformValidateDto,
  productionSchema,
  stockRuleSchema,
  type ProductionDto,
  type StockRuleDto,
  stockCountSchema,
  stockRequestCreateSchema,
  stockRequestStepSchema,
  stockWasteSchema,
  voidReviewSchema,
  type StockCountDto,
  type StockRequestCreateDto,
  type StockRequestStepDto,
  type StockWasteDto,
  type VoidReviewDto,
  approvalRequestSchema,
  posCompSchema,
  posRefundSchema,
  posTransferSchema,
  type PosCompDto,
  type PosRefundDto,
  posVoidSchema,
  type PosTransferDto,
  type ApprovalDecisionDto,
  type ApprovalRequestDto,
  type PosVoidDto,
  accountPaymentSchema,
  creditAccountSchema,
  creditStatusSchema,
  type AccountPaymentDto,
  type CreditAccountDto,
  type CreditStatusDto,
  cashCloseSchema,
  cashMoveSchema,
  cashOpenSchema,
  type CashCloseDto,
  type CashMoveDto,
  type CashOpenDto,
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
import { CormierCashService } from './cormier-cash.service';
import { CormierCreditService } from './cormier-credit.service';
import { CormierStockService } from './cormier-stock.service';
import { CormierStoreService } from './cormier-store.service';
import { CormierProductionService } from './cormier-production.service';
import {
  CormierFoodCostService,
  type Period,
} from './cormier-foodcost.service';
import { CormierTransformService } from './cormier-transform.service';
import { CormierPurchasingService } from './cormier-purchasing.service';
import { CormierProcurementService } from './cormier-procurement.service';
import { CormierVoidService } from './cormier-void.service';
import { AsiStayService } from './asi-stay.service';
import { CormierPosService } from './cormier-pos.service';

// Cormier RMS — POS of the V15.7 interface (étape 2).
@ApiTags('cormier-pos')
@Controller('v1/cormier/pos')
export class CormierPosController {
  constructor(
    private readonly pos: CormierPosService,
    private readonly billing: CormierBillingService,
    private readonly cash: CormierCashService,
    private readonly credit: CormierCreditService,
    private readonly voids: CormierVoidService,
    private readonly stockSvc: CormierStockService,
    private readonly store: CormierStoreService,
    private readonly production: CormierProductionService,
    private readonly foodCostSvc: CormierFoodCostService,
    private readonly transform: CormierTransformService,
    private readonly purchasing: CormierPurchasingService,
    private readonly procurement: CormierProcurementService,
    private readonly branchAccess: BranchAccessService,
    private readonly asi: AsiStayService,
  ) {}

  // Stock, movements, sales deductions and recipe lines (étape 4a, D-021).
  @Auth()
  @Get('stock')
  async stock(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    const stock = await this.stockSvc.view(u, branchId);
    return {
      ...stock,
      ...(await this.store.view(u, branchId, stock.cost)),
      ...(await this.production.view(branchId, stock.cost)),
      ...(await this.transform.view(branchId)),
      ...(await this.purchasing.view(branchId, stock.cost)),
      ...(await this.procurement.view(branchId, stock.cost)),
    };
  }

  // --- étape 4f-2 : achats (D-027) ---
  @Auth()
  @Post('purchasing/requests')
  async purchaseRequest(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Body(new ZodValidationPipe(purchaseRequestCreateSchema))
    dto: PurchaseRequestCreateDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.procurement.createRequest(u, branchId, dto);
  }

  @Auth()
  @Post('purchasing/requests/:id/decision')
  async purchaseDecision(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(purchaseRequestDecisionSchema))
    dto: PurchaseRequestDecisionDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.procurement.decide(u, branchId, id, dto);
  }

  @Auth()
  @Post('purchasing/requests/:id/quotes')
  async purchaseQuote(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(quotationCreateSchema)) dto: QuotationCreateDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.procurement.addQuote(u, branchId, id, dto);
  }

  @Auth()
  @Post('purchasing/requests/:id/order')
  async purchaseOrder(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(purchaseOrderFromRequestSchema))
    dto: PurchaseOrderFromRequestDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.procurement.order(u, branchId, id, dto);
  }

  @Auth()
  @Post('purchasing/receptions/:id/invoice')
  async supplierInvoice(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(cormierSupplierInvoiceSchema))
    dto: CormierSupplierInvoiceDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.procurement.invoice(u, branchId, id, dto);
  }

  @Auth()
  @Post('purchasing/invoices/:id/payments')
  async supplierPayment(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(cormierSupplierPaymentSchema))
    dto: CormierSupplierPaymentDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.procurement.pay(u, branchId, id, dto);
  }

  // --- étape 4f-1 : réceptions (D-026) ---
  @Auth()
  @Post('stock/receptions')
  async reception(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Body(new ZodValidationPipe(receptionSchema)) dto: ReceptionDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.purchasing.receive(u, branchId, dto);
  }

  // --- étape 4e : transformations (D-025) ---
  @Auth()
  @Post('stock/transformations/:id/runs')
  async transformRun(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(transformRunSchema)) dto: TransformRunDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.transform.submit(u, branchId, id, dto);
  }

  @Auth()
  @Post('stock/transformation-runs/:id/validate')
  async transformValidate(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(transformValidateSchema))
    dto: TransformValidateDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.transform.validate(u, branchId, id, dto);
  }

  @Auth()
  @Post('stock/transformation-runs/:id/reject')
  async transformReject(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(transformRejectSchema)) dto: TransformRejectDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.transform.reject(u, branchId, id, dto);
  }

  @Auth()
  @Post('stock/transformations/:id/settings')
  async transformSettings(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(transformSettingsSchema))
    dto: TransformSettingsDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.transform.settings(u, branchId, id, dto);
  }

  // --- étape 4d : food cost réel par département (D-024) ---
  @Auth()
  @Get('stock/foodcost')
  async foodCost(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Query('period') period: Period = 'week',
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.foodCostSvc.report(u, branchId, period);
  }

  // --- étape 4c : règles de stock et production (D-023) ---
  @Auth()
  @Post('stock/rules/:menuItemId')
  async stockRule(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('menuItemId') menuItemId: string,
    @Body(new ZodValidationPipe(stockRuleSchema)) dto: StockRuleDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.production.setRule(u, branchId, menuItemId, dto);
  }

  @Auth()
  @Post('stock/production')
  async produce(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Body(new ZodValidationPipe(productionSchema)) dto: ProductionDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.production.produce(u, branchId, dto);
  }

  // --- étape 4b : mouvements du store (D-022) ---
  @Auth()
  @Post('stock/requests')
  async stockRequest(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Body(new ZodValidationPipe(stockRequestCreateSchema))
    dto: StockRequestCreateDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.store.createRequest(u, branchId, dto);
  }

  @Auth()
  @Post('stock/requests/:id')
  async stockRequestStep(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(stockRequestStepSchema))
    dto: StockRequestStepDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.store.stepRequest(u, branchId, id, dto);
  }

  @Auth()
  @Post('stock/waste')
  async stockWaste(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Body(new ZodValidationPipe(stockWasteSchema)) dto: StockWasteDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.store.waste(u, branchId, dto);
  }

  @Auth()
  @Post('stock/counts')
  async stockCount(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Body(new ZodValidationPipe(stockCountSchema)) dto: StockCountDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.store.count(u, branchId, dto);
  }

  @Auth()
  @Post('voids/:id/review')
  async voidReview(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(voidReviewSchema)) dto: VoidReviewDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.store.reviewVoid(u, branchId, id, dto);
  }

  @Auth()
  @Get('bootstrap')
  async bootstrap(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    const data = await this.pos.bootstrap(u, branchId);
    return { ...data, asi: this.asi.view(data.rates.usd) };
  }

  /** One immediate read. Cashiers still receive the cache, not a SQL session. */
  @Auth()
  @Post('asi/sync')
  async asiSync(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    await this.asi.refresh();
    const usd = await this.billing.usdRate(branchId);
    return this.asi.view(usd);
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

  // --- Caisse (étape 3a) ---

  @Auth('bills.print')
  @Get('cash')
  async cashX(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    const s = await this.cash.open(branchId);
    return s
      ? { open: true, id: s.id, x: await this.cash.summary(s.id) }
      : { open: false };
  }

  @Auth('cash.manage')
  @Post('cash/open')
  async cashOpen(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Body(new ZodValidationPipe(cashOpenSchema)) body: CashOpenDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.cash.openOrAssign(u, branchId, body);
  }

  @Auth('bills.print')
  @Post('cash/move')
  async cashMove(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Body(new ZodValidationPipe(cashMoveSchema)) body: CashMoveDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.cash.move(u, branchId, body);
  }

  @Auth('bills.print')
  @Post('cash/close')
  async cashClose(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Body(new ZodValidationPipe(cashCloseSchema)) body: CashCloseDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.cash.close(u, branchId, body);
  }

  // --- Comptes de crédit (étape 3b) ---

  @Auth('credit.manage')
  @Post('accounts')
  async openAccount(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Body(new ZodValidationPipe(creditAccountSchema)) body: CreditAccountDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.credit.create(u, branchId, body);
  }

  @Auth('credit.manage')
  @Post('accounts/:id/status')
  async accountStatus(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(creditStatusSchema)) body: CreditStatusDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.credit.setStatus(u, branchId, id, body.status);
  }

  @Auth()
  @Post('accounts/:id/payments')
  async accountPayment(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(accountPaymentSchema)) body: AccountPaymentDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.credit.collect(u, branchId, id, body);
  }

  // --- Annulations et approbations (étape 3c) ---

  @Auth('orders.create')
  @Post('void')
  async voidItems(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Body(new ZodValidationPipe(posVoidSchema)) body: PosVoidDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.voids.void(u, branchId, body);
  }

  @Auth('orders.create')
  @Post('rounds/:id/drop')
  async dropHeld(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.voids.dropHeld(u, branchId, id);
  }

  @Auth('orders.create')
  @Post('approvals')
  async askApproval(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Body(new ZodValidationPipe(approvalRequestSchema))
    body: ApprovalRequestDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.voids.request(u, branchId, body);
  }

  @Auth()
  @Get('approvals')
  async approvals(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.voids.list(u, branchId);
  }

  @Auth()
  @Post('approvals/:id/decide')
  async decide(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(approvalDecisionSchema))
    body: ApprovalDecisionDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.voids.decide(u, branchId, id, body.decision);
  }

  @Auth('orders.create')
  @Post('transfer')
  async transfer(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Body(new ZodValidationPipe(posTransferSchema)) body: PosTransferDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.voids.transfer(u, branchId, body);
  }

  @Auth('orders.create')
  @Post('comp')
  async comp(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Body(new ZodValidationPipe(posCompSchema)) body: PosCompDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.voids.comp(u, branchId, body);
  }

  @Auth('bills.print')
  @Post('refunds')
  async refund(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Body(new ZodValidationPipe(posRefundSchema)) body: PosRefundDto,
  ) {
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return this.voids.refund(u, branchId, body);
  }
}
