import { ApiProperty } from '@nestjs/swagger';

import {
  IsString,
  Matches,
  MinLength,
  MaxLength,
} from 'class-validator';

export class AcceptInviteDto {
  @ApiProperty({
    minLength: 64,
    maxLength: 64,
    writeOnly: true,
  })
  @IsString()
  @Matches(/^[a-f0-9]{64}$/)
  token: string;

  @ApiProperty({
    format: 'password',
    minLength: 15,
    maxLength: 72,
    writeOnly: true,
  })
  @IsString()
  @MinLength(15)
  @MaxLength(72)
  password: string;
}