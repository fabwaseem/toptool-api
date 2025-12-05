import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength, MaxLength } from 'class-validator';

export class UnlockPdfDto {
  @ApiProperty({
    description: 'Password to unlock the protected PDF',
    example: 'password123',
    minLength: 1,
  })
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password: string;
}
