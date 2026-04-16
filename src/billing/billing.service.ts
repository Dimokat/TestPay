import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Account } from './entities/account.entity';
import { Transaction } from './entities/transaction.entity';
import { TransactionType } from './enums/transaction-type.enum';
import { TransactionStatus } from './enums/transaction-status.enum';
import { TransactionEventPayload } from '../webhooks/events/transaction.event';
import { Role } from '../common/enums/role.enum';
import { toTransactionResponse } from './dto';

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(
    @InjectRepository(Account)
    private readonly accountRepository: Repository<Account>,
    @InjectRepository(Transaction)
    private readonly transactionRepository: Repository<Transaction>,
    private readonly dataSource: DataSource,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async deposit(userId: string, amount: number) {
    let completedTx: Transaction = undefined!;

    await this.dataSource.transaction(async (manager) => {
      const account = await manager.findOne(Account, {
        where: { user: { id: userId } },
        relations: ['user'],
        lock: { mode: 'pessimistic_write' },
      });

      if (!account) throw new NotFoundException('Account not found');

      // Add to balance (handling decimals carefully with parsed floats)
      account.balance = parseFloat(account.balance.toString()) + amount;
      await manager.save(account);

      const tx = manager.create(Transaction, {
        destination_account: account,
        amount,
        type: TransactionType.DEPOSIT,
        status: TransactionStatus.DONE,
      });

      completedTx = await manager.save(tx);
    });

    // Emit event outside TX
    this.emitTransactionEvent(completedTx);
    return toTransactionResponse(completedTx);
  }

  async transfer(fromUserId: string, toUserEmail: string, amount: number) {
    let completedTx: Transaction = undefined!;

    await this.dataSource.transaction(async (manager) => {
      // Find both IDs
      const source = await manager.findOne(Account, {
        where: { user: { id: fromUserId } },
        relations: ['user'],
        lock: { mode: 'pessimistic_write' },
      });
      const dest = await manager.findOne(Account, {
        where: { user: { email: toUserEmail } },
        relations: ['user'],
        lock: { mode: 'pessimistic_write' },
      });

      if (!source) throw new NotFoundException('Source account not found');
      if (source.user.email === toUserEmail) {
        throw new BadRequestException('Cannot transfer to yourself');
      }
      if (!dest) throw new NotFoundException('Destination account not found');
      if (!dest.user.is_active) {
        throw new BadRequestException('Destination user is deactivated');
      }

      const sourceBalance = parseFloat(source.balance.toString());
      if (sourceBalance < amount) {
        throw new BadRequestException('Insufficient funds');
      }

      // Execute transfer
      source.balance = sourceBalance - amount;
      dest.balance = parseFloat(dest.balance.toString()) + amount;

      await manager.save([source, dest]);

      const tx = manager.create(Transaction, {
        source_account: source,
        destination_account: dest,
        amount,
        type: TransactionType.TRANSFER,
        status: TransactionStatus.DONE,
      });

      completedTx = await manager.save(tx);
    });

    this.emitTransactionEvent(completedTx);
    return toTransactionResponse(completedTx);
  }

  async getTransactions(
    userId: string,
    page: number,
    limit: number,
    role: Role,
  ) {
    const query = this.transactionRepository
      .createQueryBuilder('tx')
      .leftJoinAndSelect('tx.source_account', 'source')
      .leftJoinAndSelect('source.user', 'sourceUser')
      .leftJoinAndSelect('tx.destination_account', 'dest')
      .leftJoinAndSelect('dest.user', 'destUser');

    if (role !== Role.ADMIN) {
      query.where('sourceUser.id = :userId OR destUser.id = :userId', {
        userId,
      });
    }

    query.orderBy('tx.created_at', 'DESC');
    query.skip((page - 1) * limit);
    query.take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data: data.map(toTransactionResponse), total, page, limit };
  }

  async cancelTransaction(
    transactionId: string,
    requestingUserId: string,
    requestingRole: Role,
  ) {
    let canceledTx: Transaction = undefined!;

    await this.dataSource.transaction(async (manager) => {
      const txLocked = await manager.findOne(Transaction, {
        where: { id: transactionId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!txLocked) throw new NotFoundException('Transaction not found');

      if (txLocked.status === TransactionStatus.CANCELLED) {
        throw new BadRequestException('Transaction is already cancelled');
      }

      const tx = (await manager.findOne(Transaction, {
        where: { id: transactionId },
        relations: [
          'source_account',
          'source_account.user',
          'destination_account',
          'destination_account.user',
        ],
      }))!;

      if (requestingRole !== Role.ADMIN) {
        if (tx.type === TransactionType.DEPOSIT) {
          if (tx.destination_account.user.id !== requestingUserId) {
            throw new ForbiddenException('Cannot cancel someone else deposit');
          }
        } else if (tx.type === TransactionType.TRANSFER) {
          if (tx.source_account?.user?.id !== requestingUserId) {
            throw new ForbiddenException('Cannot cancel someone else transfer');
          }
        }
      }

      // Revert balances
      if (tx.type === TransactionType.DEPOSIT) {
        const dest = await manager.findOne(Account, {
          where: { id: tx.destination_account.id },
          lock: { mode: 'pessimistic_write' },
        });
        if (!dest) throw new NotFoundException('Account not found');
        dest.balance =
          parseFloat(dest.balance.toString()) -
          parseFloat(tx.amount.toString());
        await manager.save(dest);
      } else if (tx.type === TransactionType.TRANSFER) {
        const source = await manager.findOne(Account, {
          where: { id: tx.source_account.id },
          lock: { mode: 'pessimistic_write' },
        });
        const dest = await manager.findOne(Account, {
          where: { id: tx.destination_account.id },
          lock: { mode: 'pessimistic_write' },
        });
        if (!source) throw new NotFoundException('Source account not found');
        if (!dest) throw new NotFoundException('Destination account not found');

        source.balance =
          parseFloat(source.balance.toString()) +
          parseFloat(tx.amount.toString());
        dest.balance =
          parseFloat(dest.balance.toString()) -
          parseFloat(tx.amount.toString());
        await manager.save([source, dest]);
      }

      tx.status = TransactionStatus.CANCELLED;
      canceledTx = await manager.save(tx);
    });

    this.emitTransactionEvent(canceledTx);
    return toTransactionResponse(canceledTx);
  }

  private emitTransactionEvent(tx: Transaction) {
    const payload: TransactionEventPayload = {
      transactionId: tx.id,
      type: tx.type,
      status: tx.status,
      amount: tx.amount,
      sourceAccountId: tx.source_account?.id,
      destinationAccountId: tx.destination_account?.id,
      occurredAt: new Date().toISOString(),
    };
    this.eventEmitter.emit('transaction.completed', payload);
  }
}
