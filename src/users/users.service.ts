import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './entities';
import { toUserResponse, UserResponseDto } from './dto';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async create(userData: Partial<User>): Promise<User> {
    const user = this.userRepository.create({
      ...userData,
      account: {},
    });
    return this.userRepository.save(user);
  }

  async findAll(page: number = 1, limit: number = 10) {
    const [data, total] = await this.userRepository.findAndCount({
      skip: (page - 1) * limit,
      take: limit,
      relations: ['account'],
    });
    return { data: data.map(toUserResponse), total, page, limit };
  }

  async findOne(id: string): Promise<User> {
    const user = await this.userRepository.findOne({
      where: { id },
      relations: ['account'],
    });
    if (!user) {
      throw new NotFoundException(`User with id ${id} not found`);
    }
    return user;
  }

  async getProfile(id: string): Promise<UserResponseDto> {
    const user = await this.findOne(id);
    return toUserResponse(user);
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.userRepository.findOne({
      where: { email },
      relations: ['account'],
    });
  }

  async deactivate(id: string): Promise<UserResponseDto> {
    const user = await this.findOne(id);
    user.is_active = false;
    const saved = await this.userRepository.save(user);
    return toUserResponse(saved);
  }

  async updateRefreshToken(
    id: string,
    refreshToken: string | null,
  ): Promise<void> {
    await this.userRepository.update(id, { refresh_token: refreshToken });
  }
}
