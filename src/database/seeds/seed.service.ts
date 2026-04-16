import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { User } from '../../users/entities/user.entity';
import { Account } from '../../billing/entities/account.entity';
import { Role } from '../../common/enums/role.enum';

@Injectable()
export class SeedService implements OnModuleInit {
  private readonly logger = new Logger(SeedService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly configService: ConfigService,
  ) {}

  async onModuleInit() {
    this.logger.log('Database sync / seeding starting...');
    const adminEmail = this.configService.get<string>('ADMIN_EMAIL');
    const adminPassword = this.configService.get<string>('ADMIN_PASSWORD');

    if (!adminEmail || !adminPassword) {
      this.logger.warn(
        'ADMIN_EMAIL or ADMIN_PASSWORD not set in env, skipping admin seed.',
      );
      return;
    }

    const adminExists = await this.userRepository.findOne({
      where: { email: adminEmail },
    });
    if (!adminExists) {
      const hashedPassword = await bcrypt.hash(adminPassword, 10);
      const adminUser = this.userRepository.create({
        email: adminEmail,
        password: hashedPassword,
        role: Role.ADMIN,
        account: new Account(),
      });
      await this.userRepository.save(adminUser);
      this.logger.log(`Admin user created with email: ${adminEmail}`);
    } else {
      this.logger.log('Admin user already exists.');
    }
  }
}
