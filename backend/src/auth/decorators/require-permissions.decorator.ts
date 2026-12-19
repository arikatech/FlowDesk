import { SetMetadata } from '@nestjs/common';
import type { Permission } from '../permissions';

export const PERMISSIONS_KEY = 'flowdesk:permissions';

export const RequirePermissions = (
  ...permissions: Permission[]
) => SetMetadata(PERMISSIONS_KEY, permissions); 

//This is the decorator code that attaches permission to metadata