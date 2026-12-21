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

import {
  DepartmentsService,
} from './departments.service';

import {
  CreateDepartmentDto,
  UpdateDepartmentDto,
} from './dto/department.dto';

@ApiTags('Departments')
@Controller('departments')
@UseGuards(AuthGuard, PermissionsGuard)
@RequirePermissions('canManageUsers')
export class DepartmentsController {
  constructor(
    private readonly departments: DepartmentsService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'List company departments',
  })
  findAll(
    @CurrentUser() user: PublicUser,
  ) {
    return this.departments.findAll(user);
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Get a company department',
  })
  findOne(
    @CurrentUser() user: PublicUser,
    @Param('id', PositiveIdPipe) id: number,
  ) {
    return this.departments.findOne(user, id);
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  @ApiHeader({
    name: 'X-CSRF-Token',
    required: true,
  })
  @ApiOperation({
    summary: 'Create a department',
  })
  create(
    @CurrentUser() user: PublicUser,
    @Body() dto: CreateDepartmentDto,
  ) {
    return this.departments.create(user, dto);
  }

  @Patch(':id')
  @Header('Cache-Control', 'no-store')
  @ApiHeader({
    name: 'X-CSRF-Token',
    required: true,
  })
  @ApiOperation({
    summary: 'Update or deactivate a department',
  })
  update(
    @CurrentUser() user: PublicUser,
    @Param('id', PositiveIdPipe) id: number,
    @Body() dto: UpdateDepartmentDto,
  ) {
    return this.departments.update(user, id, dto);
  }
}