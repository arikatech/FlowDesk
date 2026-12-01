import { Controller, Get, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiOkResponse, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';
import { HealthQueryDto, HealthResponseDto } from './health.dto';
import { HealthService } from './health.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get()
  @ApiOkResponse({ type: HealthResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid query parameters' })
  @ApiServiceUnavailableResponse({ description: 'Database unavailable' })
  check(@Query() query: HealthQueryDto) {
    return this.health.check(query.verbose === 'true');
  }
}
