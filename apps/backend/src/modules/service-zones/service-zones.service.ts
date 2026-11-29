// Cormier RMS — service zones (Plage, Terrasse, Restaurant, Bar, Chambre…).
// Configured per branch by an admin. A zone that any order has used is only
// deactivated, never deleted, so past bills keep where they were served.
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  CORMIER_DEFAULT_SERVICE_ZONES,
  type ServiceZoneDto,
  type ServiceZoneUpdateDto,
} from '@nodedr-restaurant/types';
import { AuditService } from '../../audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';

const pick = (z: { name: string; sortOrder: number; isActive: boolean }) => ({
  name: z.name,
  sortOrder: z.sortOrder,
  isActive: z.isActive,
});

@Injectable()
export class ServiceZonesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  list(branchId: string, includeInactive = false) {
    return this.prisma.serviceZone.findMany({
      where: { branchId, ...(includeInactive ? {} : { isActive: true }) },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  async create(branchId: string, userId: string, dto: ServiceZoneDto) {
    try {
      const zone = await this.prisma.serviceZone.create({
        data: { ...dto, branchId },
      });
      await this.audit.record({
        userId,
        action: 'service_zone.created',
        entity: 'ServiceZone',
        entityId: zone.id,
        metadata: { after: pick(zone) },
      });
      return zone;
    } catch (e) {
      throw this.duplicate(e);
    }
  }

  async update(
    branchId: string,
    id: string,
    userId: string,
    dto: ServiceZoneUpdateDto,
  ) {
    const before = await this.get(branchId, id);
    try {
      const zone = await this.prisma.serviceZone.update({
        where: { id },
        data: dto,
      });
      await this.audit.record({
        userId,
        action: 'service_zone.updated',
        entity: 'ServiceZone',
        entityId: id,
        metadata: { before: pick(before), after: pick(zone) },
      });
      return zone;
    } catch (e) {
      throw this.duplicate(e);
    }
  }

  /** Deletes an unused zone; a zone with order history is deactivated instead. */
  async remove(branchId: string, id: string, userId: string) {
    const zone = await this.get(branchId, id);
    const used = await this.prisma.order.count({
      where: { serviceZoneId: id },
    });
    if (used > 0) {
      const updated = await this.prisma.serviceZone.update({
        where: { id },
        data: { isActive: false },
      });
      await this.audit.record({
        userId,
        action: 'service_zone.deactivated',
        entity: 'ServiceZone',
        entityId: id,
        metadata: { before: pick(zone), after: pick(updated), orders: used },
      });
      return { deleted: false, deactivated: true, zone: updated };
    }
    await this.prisma.serviceZone.delete({ where: { id } });
    await this.audit.record({
      userId,
      action: 'service_zone.deleted',
      entity: 'ServiceZone',
      entityId: id,
      metadata: { before: pick(zone) },
    });
    return { deleted: true, deactivated: false };
  }

  /** Creates the Cormier default zones on a branch that has none (idempotent). */
  async createDefaults(branchId: string, userId: string) {
    const existing = await this.prisma.serviceZone.count({
      where: { branchId },
    });
    if (existing > 0) return { created: 0, zones: await this.list(branchId) };
    await this.prisma.serviceZone.createMany({
      data: CORMIER_DEFAULT_SERVICE_ZONES.map((name, i) => ({
        branchId,
        name,
        sortOrder: (i + 1) * 10,
      })),
      skipDuplicates: true,
    });
    await this.audit.record({
      userId,
      action: 'service_zone.defaults_created',
      entity: 'ServiceZone',
      metadata: { names: [...CORMIER_DEFAULT_SERVICE_ZONES] },
    });
    const zones = await this.list(branchId);
    return { created: zones.length, zones };
  }

  private async get(branchId: string, id: string) {
    const zone = await this.prisma.serviceZone.findFirst({
      where: { id, branchId },
    });
    if (!zone) throw new NotFoundException('Service zone not found');
    return zone;
  }

  private duplicate(e: unknown) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === 'P2002'
    ) {
      return new ConflictException(
        'A service zone with this name already exists',
      );
    }
    return e;
  }
}
