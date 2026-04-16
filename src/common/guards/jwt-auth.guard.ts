import {
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  canActivate(context: ExecutionContext) {
    return super.canActivate(context);
  }
  handleRequest<TUser = any>(err: unknown, user: unknown): TUser {
    if (err || !user) {
      throw err instanceof Error
        ? err
        : new UnauthorizedException('Authentication required');
    }
    // ensure the user is active
    if ((user as { is_active?: boolean }).is_active === false) {
      throw new UnauthorizedException('Account is deactivated');
    }
    return user as TUser;
  }
}
