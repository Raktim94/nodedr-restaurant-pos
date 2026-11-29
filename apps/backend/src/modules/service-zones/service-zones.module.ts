import { Module } from '@nestjs/common';
import { AuditModule } from '../../audit/audit.module';
import { BranchAccessService } from '../../common/services/branch-access.service';
import { ServiceZonesController } from './service-zones.controller';
import { ServiceZonesService } from './service-zones.service';

@Module({
  imports: [AuditModule],
  controllers: [ServiceZonesController],
  providers: [ServiceZonesService, BranchAccessService],
  exports: [ServiceZonesService],
})
export class ServiceZonesModule {}
