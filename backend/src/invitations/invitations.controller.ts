import {
  Body,
  Controller,
  Post,
  Param,
  ParseIntPipe,
  UseGuards,
  Header,
  HttpCode,
  BadRequestException,
} from '@nestjs/common';

import {
  ApiTags,
  ApiHeader,
  ApiOperation,
} from '@nestjs/swagger';

import {
  ThrottlerGuard,
  Throttle,
} from '@nestjs/throttler';

import { AuthGuard } from '../auth/auth.guard';

import {
  PermissionsGuard,
} from '../auth/guards/permissions.guard';

import {
  RequirePermissions,
} from '../auth/decorators/require-permissions.decorator';

import {
  CurrentUser,
} from '../auth/decorators/current-user.decorator';

import type { PublicUser } from '../auth/auth.types';

import {
  InvitationsService,
} from './invitations.service';

import { CreateInvitationDto, } from './dto/create-invitation.dto';
import { PositiveIdPipe } from '../organization/positive-id.pipe';

@ApiTags('Invitations')
@ApiHeader({
  name: 'X-CSRF-Token',
  description: 'Current session CSRF token',
  required: true,
})
@Controller('invitations')
@UseGuards(
  AuthGuard,
  PermissionsGuard,
  ThrottlerGuard,
)
@RequirePermissions('canManageUsers')
@Throttle({
  default: {
    limit: 20,
    ttl: 60000,
  },
})
export class InvitationsController {
  constructor(
    private readonly invitations: InvitationsService,
  ) {}

  @Post()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Invite an employee to the company',
  })
  invite(
    @CurrentUser() user: PublicUser,
    @Body() dto: CreateInvitationDto,
  ) {
    return this.invitations.invite(user, dto);
  }

  @Post(':userId/reissue')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Replace a pending invitation',
  })
  reissue(
    @CurrentUser() user: PublicUser,
    @Param('userId', ParseIntPipe) userId: number,
  ) {
    if (
      userId < 1 ||
      userId > 2147483647
    ) {
      throw new BadRequestException(
        'Invalid user ID',
      );
    }

    return this.invitations.reissue(user, userId);
  }

  @Post(':userId/cancel')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Cancel a pending invitation',
  })
  cancel(
    @CurrentUser() user: PublicUser,
    @Param('userId', PositiveIdPipe) userId: number,
  ) {
    return this.invitations.cancel(
      user,
      userId,
    );
  }
}