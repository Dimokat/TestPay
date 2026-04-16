import { ApiProperty } from '@nestjs/swagger';
import { Account } from '../entities/account.entity';

export class AccountResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  balance: number;

  @ApiProperty()
  currency: string;
}

export function toAccountResponse(account: Account): AccountResponseDto {
  return {
    id: account.id,
    balance: Number(account.balance),
    currency: account.currency,
  };
}
