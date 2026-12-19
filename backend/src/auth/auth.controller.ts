import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  Res,
  Header,
  HttpCode,
  UseGuards,
  UnsupportedMediaTypeException,
} from '@nestjs/common';

import { ConfigService } from '@nestjs/config';
import { ApiTags } from '@nestjs/swagger';

import {
  Throttle,
  ThrottlerGuard,
} from '@nestjs/throttler';

import type {
  Request,
  Response,
} from 'express';

import { AuthService } from './auth.service';
import { AuthGuard } from './auth.guard';

import { LoginDto } from './dto/login.dto';

import type {
  AuthenticatedRequest,
} from './auth.types';

import {
  AcceptInviteDto,
} from './dto/accept-invite.dto';

import {
  REFRESH_COOKIE,
  CSRF_HEADER,
} from './auth.constants';

import {
  readCookie,
  assertOrigin,
  setAuthCookies,
  clearAuthCookies,
} from './auth.http';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly config: ConfigService,
  ) {}

  private get secureCookies(): boolean {
    return (
      this.config.get<string>('NODE_ENV') ===
      'production'
    );
  }

  private checkOrigin(req: Request): void {
  assertOrigin(
    req,
    this.config.getOrThrow<string>('FRONTEND_ORIGIN'),
    this.config.get<string>('NODE_ENV') === 'development',
  );
}

  @Post('login')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @UseGuards(ThrottlerGuard)
  @Throttle({
    default: {
      limit: 10,
      ttl: 60000,
    },
  })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.checkOrigin(req);

    if (!req.is('application/json')) {
      throw new UnsupportedMediaTypeException(
        'JSON request required',
      );
    }

    const credentials =
      await this.authService.login(dto);

    setAuthCookies(
      res,
      credentials,
      this.secureCookies,
    );

    return {
      user: credentials.user,
      csrfToken: credentials.csrfToken,
    };
  }

  @Post('refresh')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @UseGuards(ThrottlerGuard)
  @Throttle({
    default: {
      limit: 30,
      ttl: 60000,
    },
  })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.checkOrigin(req);

    const refreshToken = readCookie(
      req,
      REFRESH_COOKIE,
    );

    const credentials =
      await this.authService.refresh(
        refreshToken,
        req.get(CSRF_HEADER),
      );

    setAuthCookies(
      res,
      credentials,
      this.secureCookies,
    );

    return {
      user: credentials.user,
      csrfToken: credentials.csrfToken,
    };
  }

  @Get('csrf')
  @Header('Cache-Control', 'no-store')
  @UseGuards(ThrottlerGuard)
  @Throttle({
    default: {
      limit: 30,
      ttl: 60000,
    },
  })
  async csrf(@Req() req: Request) {
    const refreshToken = readCookie(
      req,
      REFRESH_COOKIE,
    );

    return {
      csrfToken:
        await this.authService.getCsrfToken(
          refreshToken,
        ),
    };
  }

  @Get('me')
  @Header('Cache-Control', 'no-store')
  @UseGuards(AuthGuard)
  me(@Req() req: AuthenticatedRequest) {
    return req.auth.user;
  }

  @Post('logout')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  @UseGuards(ThrottlerGuard)
  @Throttle({
    default: {
      limit: 15,
      ttl: 60000,
    },
  })
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    this.checkOrigin(req);

    const refreshToken = readCookie(
      req,
      REFRESH_COOKIE,
    );

    await this.authService.logout(
      refreshToken,
      req.get(CSRF_HEADER),
    );

    clearAuthCookies(
      res,
      this.secureCookies,
    );
  }

  @Post('accept-invite')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @UseGuards(ThrottlerGuard)
  @Throttle({
    default: {
      limit: 10,
      ttl: 60000,
    },
  })
  async acceptInvite(
    @Body() dto: AcceptInviteDto,
    @Req() req: Request,
  ) {
    this.checkOrigin(req);

    if (!req.is('application/json')) {
      throw new UnsupportedMediaTypeException(
        'JSON request required',
      );
    }

    return this.authService.acceptInvite(dto);
  }
}