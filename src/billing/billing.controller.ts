import {
  Controller,
  Post,
  Get,
  Patch,
  UseGuards,
  Body,
  Param,
  Query,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiCookieAuth,
  ApiResponse,
} from '@nestjs/swagger';
import { BillingService } from './billing.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { User } from 'src/users/entities/user.entity';
import { DepositDto, TransferDto, TransactionResponseDto } from './dto';
import { PaginationDto } from 'src/common/dto';

@ApiTags('billing')
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('billing')
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Post('deposit')
  @Roles(Role.CLIENT)
  @ApiOperation({ summary: 'Deposit money into account (Client only)' })
  @ApiResponse({ type: TransactionResponseDto })
  deposit(@CurrentUser() user: User, @Body() depositDto: DepositDto) {
    return this.billingService.deposit(user.id, depositDto.amount);
  }

  @Post('transfer')
  @Roles(Role.CLIENT)
  @ApiOperation({ summary: 'Transfer money to another user (Client only)' })
  @ApiResponse({ type: TransactionResponseDto })
  transfer(@CurrentUser() user: User, @Body() transferDto: TransferDto) {
    return this.billingService.transfer(
      user.id,
      transferDto.toUserEmail,
      transferDto.amount,
    );
  }

  @Get('transactions')
  @Roles(Role.CLIENT, Role.ADMIN)
  @ApiOperation({ summary: 'Get transactions list' })
  @ApiResponse({ type: [TransactionResponseDto] })
  getTransactions(
    @CurrentUser() user: User,
    @Query() paginationDto: PaginationDto,
  ) {
    return this.billingService.getTransactions(
      user.id,
      paginationDto.page || 1,
      paginationDto.limit || 10,
      user.role,
    );
  }

  @Patch('transactions/:id/cancel')
  @Roles(Role.CLIENT, Role.ADMIN)
  @ApiOperation({ summary: 'Cancel a transaction and refund money' })
  @ApiResponse({ type: TransactionResponseDto })
  cancelTransaction(@Param('id') id: string, @CurrentUser() user: User) {
    return this.billingService.cancelTransaction(id, user.id, user.role);
  }
}
