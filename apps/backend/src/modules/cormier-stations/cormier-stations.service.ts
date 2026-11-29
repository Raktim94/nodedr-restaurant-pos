// Cormier RMS — shared stations and PIN sign-in (D-007).
// An admin enrols a browser (tablet, till PC) as a station of one branch. The
// station then lists the staff of that branch who have a PIN; each signs in with
// their own PIN, checked by the server. Nothing secret is ever sent to the page.
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type {
  OwnPinDto,
  SessionUser,
  StaffPinDto,
  StationEnrollDto,
  StationPinLoginDto,
} from '@nodedr-restaurant/types';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'crypto';
import { AuditService } from '../../audit/audit.service';
import { AuthService } from '../../auth/auth.service';
import { BranchAccessService } from '../../common/services/branch-access.service';
import { PrismaService } from '../../prisma/prisma.service';

const hash = (token: string) =>
  createHash('sha256').update(token).digest('hex');
const PUBLIC_FIELDS = {
  id: true,
  name: true,
  serial: true,
  model: true,
  location: true,
  branchId: true,
  enrolledAt: true,
  lastSeenAt: true,
  revokedAt: true,
} as const;

@Injectable()
export class CormierStationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
    private readonly branchAccess: BranchAccessService,
  ) {}

  /** Enrol (or re-enrol after a browser reset) this browser as a station. Returns the secret once. */
  async enroll(user: SessionUser, dto: StationEnrollDto) {
    await this.branchAccess.assertAccess(user.restaurantId, dto.branchId);
    const token = randomBytes(32).toString('base64url');
    const existing = await this.prisma.cormierStation.findUnique({
      where: {
        restaurantId_serial: {
          restaurantId: user.restaurantId,
          serial: dto.serial,
        },
      },
    });
    const data = {
      branchId: dto.branchId,
      name: dto.name,
      model: dto.model ?? null,
      location: dto.location ?? null,
      tokenHash: hash(token),
      enrolledById: user.id,
      enrolledAt: new Date(),
      lastSeenAt: new Date(),
      revokedAt: null,
      revokedById: null,
    };
    const station = existing
      ? await this.prisma.cormierStation.update({
          where: { id: existing.id },
          data,
          select: PUBLIC_FIELDS,
        })
      : await this.prisma.cormierStation.create({
          data: {
            ...data,
            restaurantId: user.restaurantId,
            serial: dto.serial,
          },
          select: PUBLIC_FIELDS,
        });
    await this.audit.record({
      userId: user.id,
      action: existing ? 'station.reenrolled' : 'station.enrolled',
      entity: 'CormierStation',
      entityId: station.id,
      metadata: {
        name: station.name,
        serial: station.serial,
        branchId: station.branchId,
      },
    });
    return { station, token };
  }

  /** The station behind a cookie, or 401 (unknown) / 403 (revoked). */
  async fromToken(token: string | undefined) {
    if (!token)
      throw new UnauthorizedException({
        message: 'This device is not enrolled',
        code: 'STATION_NOT_ENROLLED',
      });
    const station = await this.prisma.cormierStation.findUnique({
      where: { tokenHash: hash(token) },
      include: {
        branch: { select: { id: true, name: true, restaurantId: true } },
      },
    });
    if (!station)
      throw new UnauthorizedException({
        message: 'This device is not enrolled',
        code: 'STATION_NOT_ENROLLED',
      });
    if (station.revokedAt)
      throw new ForbiddenException({
        message: 'This device was removed by an administrator',
        code: 'STATION_REVOKED',
      });
    if (Date.now() - station.lastSeenAt.getTime() > 60_000) {
      await this.prisma.cormierStation.update({
        where: { id: station.id },
        data: { lastSeenAt: new Date() },
      });
    }
    return station;
  }

  /** Staff who can sign in on this station: active, in its branch, with a PIN, without 2FA. */
  private staffOf(station: { restaurantId: string; branchId: string }) {
    return this.prisma.user.findMany({
      where: {
        restaurantId: station.restaurantId,
        isActive: true,
        pinHash: { not: null },
        twoFactorEnabled: false,
        branches: { some: { branchId: station.branchId } },
      },
      select: { id: true, name: true, role: { select: { name: true } } },
      orderBy: { name: 'asc' },
    });
  }

  async current(token: string | undefined) {
    const station = await this.fromToken(token);
    const staff = await this.staffOf(station);
    return {
      station: {
        id: station.id,
        name: station.name,
        serial: station.serial,
        location: station.location,
        branchId: station.branchId,
        branchName: station.branch.name,
      },
      staff: staff.map((u) => ({
        id: u.id,
        name: u.name,
        roleName: u.role.name,
      })),
    };
  }

  async pinLogin(token: string | undefined, dto: StationPinLoginDto) {
    const station = await this.fromToken(token);
    const staff = await this.staffOf(station);
    if (!staff.some((u) => u.id === dto.userId)) {
      throw new UnauthorizedException(
        'This profile cannot sign in on this device',
      );
    }
    try {
      const session = await this.auth.pinLogin(dto);
      await this.audit.record({
        userId: dto.userId,
        action: 'station.pin_login',
        entity: 'CormierStation',
        entityId: station.id,
        metadata: { station: station.name, serial: station.serial },
      });
      return session;
    } catch (e) {
      await this.audit.record({
        userId: dto.userId,
        action: 'station.pin_failed',
        entity: 'CormierStation',
        entityId: station.id,
        metadata: { station: station.name },
      });
      throw e;
    }
  }

  list(restaurantId: string) {
    return this.prisma.cormierStation.findMany({
      where: { restaurantId },
      select: PUBLIC_FIELDS,
      orderBy: { lastSeenAt: 'desc' },
    });
  }

  async revoke(user: SessionUser, id: string) {
    const station = await this.prisma.cormierStation.findFirst({
      where: { id, restaurantId: user.restaurantId },
    });
    if (!station) throw new NotFoundException('Station not found');
    await this.prisma.cormierStation.update({
      where: { id },
      data: { revokedAt: new Date(), revokedById: user.id },
    });
    await this.audit.record({
      userId: user.id,
      action: 'station.revoked',
      entity: 'CormierStation',
      entityId: id,
      metadata: { name: station.name, serial: station.serial },
    });
    return { ok: true };
  }

  /** Staff list for PIN management: never the hash, only whether a PIN exists. */
  async staffPins(restaurantId: string) {
    const users = await this.prisma.user.findMany({
      where: { restaurantId },
      select: {
        id: true,
        name: true,
        isActive: true,
        twoFactorEnabled: true,
        pinHash: true,
        role: { select: { name: true } },
      },
      orderBy: { name: 'asc' },
    });
    return users.map((u) => ({
      id: u.id,
      name: u.name,
      roleName: u.role.name,
      isActive: u.isActive,
      twoFactorEnabled: u.twoFactorEnabled,
      hasPin: !!u.pinHash,
    }));
  }

  /** An administrator sets or clears a colleague's PIN (never their own through this route). */
  async setStaffPin(
    actor: SessionUser,
    userId: string,
    dto: StaffPinDto | null,
  ) {
    if (actor.id === userId) {
      throw new BadRequestException('Change your own PIN with your password');
    }
    const target = await this.prisma.user.findFirst({
      where: { id: userId, restaurantId: actor.restaurantId },
      select: { id: true, name: true },
    });
    if (!target) throw new NotFoundException('User not found');
    await this.prisma.user.update({
      where: { id: userId },
      data: { pinHash: dto ? await bcrypt.hash(dto.pin, 10) : null },
    });
    await this.audit.record({
      userId: actor.id,
      action: dto ? 'user.pin_set' : 'user.pin_cleared',
      entity: 'User',
      entityId: userId,
      metadata: { name: target.name },
    });
    return { ok: true, hasPin: !!dto };
  }

  async setOwnPin(user: SessionUser, dto: OwnPinDto) {
    const row = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { passwordHash: true },
    });
    if (
      !row ||
      !(await bcrypt.compare(dto.currentPassword, row.passwordHash))
    ) {
      throw new UnauthorizedException('Incorrect password');
    }
    await this.prisma.user.update({
      where: { id: user.id },
      data: { pinHash: await bcrypt.hash(dto.pin, 10) },
    });
    await this.audit.record({
      userId: user.id,
      action: 'user.own_pin_set',
      entity: 'User',
      entityId: user.id,
    });
    return { ok: true };
  }
}
