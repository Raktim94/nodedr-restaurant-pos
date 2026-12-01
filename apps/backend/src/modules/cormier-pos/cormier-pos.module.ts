import { Module } from '@nestjs/common';
import { AuditModule } from '../../audit/audit.module';
import { BranchAccessService } from '../../common/services/branch-access.service';
import { InventoryModule } from '../inventory/inventory.module';
import { OrdersModule } from '../orders/orders.module';
import { CormierBillingService } from './cormier-billing.service';
import { CormierCashService } from './cormier-cash.service';
import { CormierCreditService } from './cormier-credit.service';
import { CormierStockService } from './cormier-stock.service';
import { CormierStoreService } from './cormier-store.service';
import { CormierProductionService } from './cormier-production.service';
import { CormierFoodCostService } from './cormier-foodcost.service';
import { CormierTransformService } from './cormier-transform.service';
import { CormierPurchasingService } from './cormier-purchasing.service';
import { CormierProcurementService } from './cormier-procurement.service';
import { CormierVoidService } from './cormier-void.service';
import { CustomerLockService } from './customer-lock.service';
import { AsiStayService } from './asi-stay.service';
import { CormierPosController } from './cormier-pos.controller';
import { CormierPosService } from './cormier-pos.service';

@Module({
  imports: [AuditModule, OrdersModule, InventoryModule],
  controllers: [CormierPosController],
  providers: [
    CormierPosService,
    AsiStayService,
    CormierBillingService,
    CormierCashService,
    CormierCreditService,
    CormierVoidService,
    CormierStockService,
    CormierStoreService,
    CormierProductionService,
    CormierFoodCostService,
    CormierTransformService,
    CormierPurchasingService,
    CormierProcurementService,
    CustomerLockService,
    BranchAccessService,
  ],
})
export class CormierPosModule {}
