import { IsString, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class WhoisLookupDto {
  @ApiProperty({
    description: 'Domain name to lookup',
    example: 'example.com',
  })
  @IsString()
  @IsNotEmpty()
  domain: string;
}
