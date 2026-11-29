import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Req,
  Res,
  UsePipes,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  ownPinSchema,
  staffPinSchema,
  stationEnrollSchema,
  stationPinLoginSchema,
  type OwnPinDto,
  type SessionUser,
  type StaffPinDto,
  type StationEnrollDto,
  type StationPinLoginDto,
} from '@nodedr-restaurant/types';
import type { Request, Response } from 'express';
import { Auth } from '../../common/decorators/auth.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { CormierStationsService } from './cormier-stations.service';
import { setStationCookie, stationToken } from './station-cookie';

const SESSION_COOKIE = 'nodedr_session';
const SESSION_MAX_AGE_MS = 12 * 60 * 60 * 1000;

// Cormier RMS — enrolled stations and PIN sign-in (D-007).
@ApiTags('cormier-stations')
@Controller('v1/cormier')
export class CormierStationsController {
  constructor(private readonly stations: CormierStationsService) {}

  // Public: who can sign in on this device (needs the station cookie).
  @Get('stations/current')
  current(@Req() req: Request) {
    return this.stations.current(stationToken(req));
  }

  // Public but tight: a PIN is short. Same limit as NodeDR's own PIN route.
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('stations/pin-login')
  @UsePipes(new ZodValidationPipe(stationPinLoginSchema))
  async pinLogin(
    @Req() req: Request,
    @Body() body: StationPinLoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { token, user } = await this.stations.pinLogin(
      stationToken(req),
      body,
    );
    res.cookie(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.COOKIE_SECURE === 'true',
      maxAge: SESSION_MAX_AGE_MS,
    });
    return { user };
  }

  @Auth('users.manage')
  @Post('stations/enroll')
  @UsePipes(new ZodValidationPipe(stationEnrollSchema))
  async enroll(
    @CurrentUser() u: SessionUser,
    @Body() body: StationEnrollDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { station, token } = await this.stations.enroll(u, body);
    setStationCookie(res, token);
    return station;
  }

  @Auth('users.manage')
  @Get('stations')
  list(@CurrentUser() u: SessionUser) {
    return this.stations.list(u.restaurantId);
  }

  @Auth('users.manage')
  @Post('stations/:id/revoke')
  revoke(@CurrentUser() u: SessionUser, @Param('id') id: string) {
    return this.stations.revoke(u, id);
  }

  @Auth('users.manage')
  @Get('staff')
  staffPins(@CurrentUser() u: SessionUser) {
    return this.stations.staffPins(u.restaurantId);
  }

  @Auth('users.manage')
  @Post('staff/:userId/pin')
  @UsePipes(new ZodValidationPipe(staffPinSchema))
  setStaffPin(
    @CurrentUser() u: SessionUser,
    @Param('userId') userId: string,
    @Body() body: StaffPinDto,
  ) {
    return this.stations.setStaffPin(u, userId, body);
  }

  @Auth('users.manage')
  @Delete('staff/:userId/pin')
  clearStaffPin(
    @CurrentUser() u: SessionUser,
    @Param('userId') userId: string,
  ) {
    return this.stations.setStaffPin(u, userId, null);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Auth()
  @Post('me/pin')
  @UsePipes(new ZodValidationPipe(ownPinSchema))
  setOwnPin(@CurrentUser() u: SessionUser, @Body() body: OwnPinDto) {
    return this.stations.setOwnPin(u, body);
  }
}
