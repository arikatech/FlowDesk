import {
  ApiProperty,
  ApiPropertyOptional,
} from '@nestjs/swagger';

import { Transform } from 'class-transformer';

import {
  IsString,
  IsNotEmpty,
  MaxLength,
  IsBoolean,
  ValidateIf,
} from 'class-validator';

class RolePermissionsDto {
  @ApiPropertyOptional({
    example: false,
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  canManageUsers?: boolean;

  @ApiPropertyOptional({
    example: false,
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  canManageProcesses?: boolean;
}

export class CreateRoleDto extends RolePermissionsDto {
  @ApiProperty({
    example: 'Finance Officer',
  })
  @Transform(({ value }) =>
    typeof value === 'string'
      ? value.trim()
      : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name: string;
}

export class UpdateRoleDto extends RolePermissionsDto {
  @ApiPropertyOptional({
    example: 'Finance Manager',
  })
  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }) =>
    typeof value === 'string'
      ? value.trim()
      : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({
    example: true,
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  isActive?: boolean;
}