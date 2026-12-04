import {
  Body,
  Controller,
  Post,
  UseGuards,
} from '@nestjs/common';

import {
  ApiTags,
  ApiOperation,
  ApiCreatedResponse,
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';

import { ThrottlerGuard } from '@nestjs/throttler';
import { CompaniesService } from './companies.service';
import { RegisterCompanyDto } from './dto/register-company.dto';

@ApiTags('Companies')
@Controller('companies')
export class CompaniesController {
  constructor(
    private readonly companiesService: CompaniesService,
  ) {}

  @Post()
  @UseGuards(ThrottlerGuard)    //Limits the rate of registration request
  @ApiOperation({
    summary: 'Register a company and its administrator',
  })
  @ApiCreatedResponse({
    description: 'Company successfully registered',
  })
  @ApiBadRequestResponse({
    description: 'Invalid registration data',
  })
  @ApiConflictResponse({
    description: 'Registration conflict',
  })
  @ApiTooManyRequestsResponse({
    description: 'Too many registration attempts',
  })
  register(@Body() dto: RegisterCompanyDto) {
    return this.companiesService.register(dto);
  }
}