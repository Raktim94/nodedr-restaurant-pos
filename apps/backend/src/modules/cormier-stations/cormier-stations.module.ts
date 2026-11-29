import { Module } from '@nestjs/common';
import { AuditModule } from '../../audit/audit.module';
import { AuthModule } from '../../auth/auth.module';
import { BranchAccessService } from '../../common/services/branch-access.service';
import { CormierStationsController } from './cormier-stations.controller';
import { CormierStationsService } from './cormier-stations.service';

@Module({
  imports: [AuditModule, AuthModule],
  controllers: [CormierStationsController],
  providers: [CormierStationsService, BranchAccessService],
})
export class CormierStationsModule {}
