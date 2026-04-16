import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  OneToOne,
} from 'typeorm';
import { Role } from 'src/common/enums';
import { Account } from 'src/billing/entities/account.entity';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  email: string;

  @Column()
  password: string;

  @Column({ type: 'enum', enum: Role, default: Role.CLIENT })
  role: Role;

  @Column({ default: true })
  is_active: boolean;

  @Column({ type: 'text', nullable: true })
  refresh_token: string | null;

  @CreateDateColumn()
  created_at: Date;

  @OneToOne(() => Account, (account) => account.user, { cascade: true })
  account: Account;
}
