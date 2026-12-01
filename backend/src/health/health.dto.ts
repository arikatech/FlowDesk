import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';

export class HealthQueryDto {
  @ApiPropertyOptional({ enum: ['true', 'false'], default: 'false' })
  @IsOptional()
  @IsIn(['true', 'false'])
  verbose?: string;
}

export class HealthResponseDto {
  @ApiProperty({ example: 'ok' })
  status!: 'ok';

  @ApiProperty({ example: 'FlowDesk API' })
  service!: string;

  @ApiProperty({ example: 'connected' })
  database!: 'connected';

  @ApiPropertyOptional({ type: String, format: 'date-time' })
  databaseTime?: string;
}
