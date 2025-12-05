import { IsString, IsNotEmpty, IsOptional, IsIn } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class DnsLookupDto {
  @ApiProperty({
    description: 'Domain name to lookup',
    example: 'example.com',
  })
  @IsString()
  @IsNotEmpty()
  domain: string;

  @ApiProperty({
    description: 'DNS record type',
    enum: ['A', 'AAAA', 'MX', 'TXT', 'CNAME'],
    default: 'A',
    required: false,
  })
  @IsOptional()
  @IsString()
  @IsIn(['A', 'AAAA', 'MX', 'TXT', 'CNAME'])
  type?: string = 'A';
}

