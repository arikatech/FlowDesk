import {
  Body,
  Controller,
  Get,
  Patch,
  Param,
  UseGuards,
  Header,
} from '@nestjs/common';

import {
  ApiTags,
  ApiOperation,
  ApiHeader,
} from '@nestjs/swagger';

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

import type {
  PublicUser,
} from '../auth/auth.types';

import {
  PositiveIdPipe,
} from '../organization/positive-id.pipe';

import {
  UsersService,
} from './users.service';

import {
  UpdateUserDto,
  UpdateUserStatusDto,
} from './dto/user.dto';

@ApiTags('Users')
@Controller('users')
@UseGuards(AuthGuard, PermissionsGuard)
@RequirePermissions('canManageUsers')
export class UsersController {
  constructor(
    private readonly users: UsersService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'List company employees',
  })
  findAll(
    @CurrentUser() user: PublicUser,
  ) {
    return this.users.findAll(user);
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Retrieve an employee',
  })
  findOne(
    @CurrentUser() user: PublicUser,
    @Param('id', PositiveIdPipe) id: number,
  ) {
    return this.users.findOne(user, id);
  }

  @Patch(':id')
  @Header('Cache-Control', 'no-store')
  @ApiHeader({
    name: 'X-CSRF-Token',
    required: true,
  })
  @ApiOperation({
    summary:
      'Update employee name, role or department',
  })
  update(
    @CurrentUser() user: PublicUser,
    @Param('id', PositiveIdPipe) id: number,
    @Body() dto: UpdateUserDto,
  ) {
    return this.users.update(user, id, dto);
  }

  @Patch(':id/status')
  @Header('Cache-Control', 'no-store')
  @ApiHeader({
    name: 'X-CSRF-Token',
    required: true,
  })
  @ApiOperation({
    summary:
      'Deactivate or reactivate an employee',
  })
  updateStatus(
    @CurrentUser() user: PublicUser,
    @Param('id', PositiveIdPipe) id: number,
    @Body() dto: UpdateUserStatusDto,
  ) {
    return this.users.updateStatus(
      user,
      id,
      dto,
    );
  }
}