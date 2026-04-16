import { IsNumber, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class DepositDto {
  @ApiProperty({ example: 100.5, description: 'Amount to deposit' })
  @IsNumber()
  @Min(0.01)
  amount: number;
}
