import {
  Body,
  Controller,
  Get,
  Post,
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

import type { PublicUser } from '../auth/auth.types';

import {
  PositiveIdPipe,
} from '../organization/positive-id.pipe';

import { RolesService } from './roles.service';

import {
  CreateRoleDto,
  UpdateRoleDto,
} from './dto/role.dto';

@ApiTags('Roles')
@Controller('roles')
@UseGuards(AuthGuard, PermissionsGuard)
@RequirePermissions('canManageUsers')
export class RolesController {
  constructor(
    private readonly roles: RolesService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'List company roles',
  })
  findAll(
    @CurrentUser() user: PublicUser,
  ) {
    return this.roles.findAll(user);
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Get a company role',
  })
  findOne(
    @CurrentUser() user: PublicUser,
    @Param('id', PositiveIdPipe) id: number,
  ) {
    return this.roles.findOne(user, id);
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  @ApiHeader({
    name: 'X-CSRF-Token',
    required: true,
  })
  @ApiOperation({
    summary: 'Create a custom role',
  })
  create(
    @CurrentUser() user: PublicUser,
    @Body() dto: CreateRoleDto,
  ) {
    return this.roles.create(user, dto);
  }

  @Patch(':id')
  @Header('Cache-Control', 'no-store')
  @ApiHeader({
    name: 'X-CSRF-Token',
    required: true,
  })
  @ApiOperation({
    summary: 'Update role permissions or status',
  })
  update(
    @CurrentUser() user: PublicUser,
    @Param('id', PositiveIdPipe) id: number,
    @Body() dto: UpdateRoleDto,
  ) {
    return this.roles.update(user, id, dto);
  }
}