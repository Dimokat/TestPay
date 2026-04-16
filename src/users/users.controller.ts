import {
  Controller,
  Get,
  Param,
  Patch,
  UseGuards,
  Query,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiCookieAuth,
  ApiResponse,
} from '@nestjs/swagger';
import { UsersService } from './users.service';
import { JwtAuthGuard, RolesGuard } from 'src/common/guards';
import { Roles } from 'src/common/decorators';
import { Role } from 'src/common/enums';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { User } from './entities';
import { PaginationDto } from 'src/common/dto';
import { UserResponseDto } from './dto';

@ApiTags('users')
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @ApiOperation({ summary: 'Get current user profile' })
  @ApiResponse({ type: UserResponseDto })
  getMe(@CurrentUser() user: User) {
    return this.usersService.getProfile(user.id);
  }

  @Get()
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Get all users with pagination (Admin only)' })
  @ApiResponse({ type: [UserResponseDto] })
  findAll(@Query() paginationDto: PaginationDto) {
    return this.usersService.findAll(paginationDto.page, paginationDto.limit);
  }

  @Get(':id')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Get single user by ID (Admin only)' })
  @ApiResponse({ type: UserResponseDto })
  findOne(@Param('id') id: string) {
    return this.usersService.getProfile(id);
  }

  @Patch(':id/deactivate')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Deactivate a user account (Admin only)' })
  @ApiResponse({ type: UserResponseDto })
  deactivate(@Param('id') id: string) {
    return this.usersService.deactivate(id);
  }
}
