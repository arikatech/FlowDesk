import {
  BadRequestException,
  Injectable,
  PipeTransform,
} from '@nestjs/common';

@Injectable()
export class PositiveIdPipe
  implements PipeTransform<string, number>
{
  transform(value: string): number {
    if (!/^[1-9]\d*$/.test(value)) {
      throw new BadRequestException('Invalid ID');
    }

    const id = Number(value);

    if (
      !Number.isSafeInteger(id) ||
      id > 2147483647
    ) {
      throw new BadRequestException('Invalid ID');
    }

    return id;
  }
}