import { TransactionType, TransactionStatus } from '../../billing/enums';

export class TransactionEventPayload {
  transactionId: string;
  type: TransactionType;
  status: TransactionStatus;
  amount: number;
  sourceAccountId?: string;
  destinationAccountId?: string;
  occurredAt: string;
}
