import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnvironment } from './config/environment';
import { HealthModule } from './health/health.module';
import { CompaniesModule } from './companies/companies.module';

@Module({
  imports: [
    ConfigModule.forRoot({ 
      isGlobal: true, 
      validate: validateEnvironment 
    }),
    HealthModule,
    CompaniesModule,
  ],
})
export class AppModule {}
