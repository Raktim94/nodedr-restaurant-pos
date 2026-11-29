import { Module } from '@nestjs/common';
import { AuditModule } from '../../audit/audit.module';
import { BranchAccessService } from '../../common/services/branch-access.service';
import { OrdersModule } from '../orders/orders.module';
import { CormierPosController } from './cormier-pos.controller';
import { CormierPosService } from './cormier-pos.service';

@Module({
  imports: [AuditModule, OrdersModule],
  controllers: [CormierPosController],
  providers: [CormierPosService, BranchAccessService],
})
export class CormierPosModule {}
