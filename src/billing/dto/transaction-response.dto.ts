import { ApiProperty } from '@nestjs/swagger';
import { TransactionType } from '../enums/transaction-type.enum';
import { TransactionStatus } from '../enums/transaction-status.enum';
import { Transaction } from '../entities/transaction.entity';
import { AccountResponseDto, toAccountResponse } from './account-response.dto';

export class TransactionResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  amount: number;

  @ApiProperty({ enum: TransactionType })
  type: TransactionType;

  @ApiProperty({ enum: TransactionStatus })
  status: TransactionStatus;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty({ type: () => AccountResponseDto, required: false })
  sourceAccount?: AccountResponseDto;

  @ApiProperty({ type: () => AccountResponseDto, required: false })
  destinationAccount?: AccountResponseDto;
}

export function toTransactionResponse(
  transaction: Transaction,
): TransactionResponseDto {
  return {
    id: transaction.id,
    amount: Number(transaction.amount),
    type: transaction.type,
    status: transaction.status,
    createdAt: transaction.created_at,
    sourceAccount: transaction.source_account
      ? toAccountResponse(transaction.source_account)
      : undefined,
    destinationAccount: transaction.destination_account
      ? toAccountResponse(transaction.destination_account)
      : undefined,
  };
}
