import {
  BadRequestException,
  Injectable,
} from '@nestjs/common';

import { hash, compare } from 'bcryptjs';

@Injectable()
export class PasswordService {
  private readonly saltRounds = 12;

  async hashPassword(password: string): Promise<string> {
    if (
      [...password].length < 15 ||
      Buffer.byteLength(password, 'utf8') > 72
    ) {
      throw new BadRequestException(
        'Password must contain at least 15 characters and at most 72 UTF-8 bytes',
      );
    }

    return hash(password, this.saltRounds);
  }

  async verifyPassword(
    password: string,
    passwordHash: string,
  ): Promise<boolean> {
    if (Buffer.byteLength(password, 'utf8') > 72) {
      return false;
    }

    return compare(password, passwordHash);
  }
}