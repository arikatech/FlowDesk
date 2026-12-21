import {
  ApiProperty,
  ApiPropertyOptional,
} from '@nestjs/swagger';

import { Transform } from 'class-transformer';

import {
  IsBoolean,
  IsString,
  IsNotEmpty,
  IsInt,
  MaxLength,
  Min,
  Max,
  ValidateIf,
} from 'class-validator';

export class UpdateUserDto {
  @ApiPropertyOptional({
    example: 'Bob Williams',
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
    example: 3,
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  roleId?: number;

  @ApiPropertyOptional({
    example: 2,
    nullable: true,
  })
  @ValidateIf(
    (_, value) =>
      value !== undefined &&
      value !== null,
  )
  @IsInt()
  @Min(1)
  @Max(2147483647)
  departmentId?: number | null;
}

export class UpdateUserStatusDto {
  @ApiProperty({
    example: false,
  })
  @IsBoolean()
  isActive: boolean;
}