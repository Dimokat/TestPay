import { ApiProperty } from '@nestjs/swagger';
import { Role } from '../../common/enums/role.enum';
import { User } from '../entities/user.entity';
import {
  AccountResponseDto,
  toAccountResponse,
} from '../../billing/dto/account-response.dto';

export class UserResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  email: string;

  @ApiProperty({ enum: Role })
  role: Role;

  @ApiProperty()
  isActive: boolean;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty({ type: () => AccountResponseDto, required: false })
  account?: AccountResponseDto;
}

export function toUserResponse(user: User): UserResponseDto {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    isActive: user.is_active,
    createdAt: user.created_at,
    account: user.account ? toAccountResponse(user.account) : undefined,
  };
}
