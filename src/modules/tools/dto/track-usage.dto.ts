import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional, IsObject } from 'class-validator';

export class TrackUsageDto {
  @ApiProperty({
    description: 'Tool slug identifier',
    example: 'image-compressor',
  })
  @IsString()
  toolSlug: string;

  @ApiPropertyOptional({
    description: 'User ID if authenticated',
    example: 'clxyz123abc',
  })
  @IsString()
  @IsOptional()
  userId?: string;

  @ApiPropertyOptional({
    description: 'User IP address',
    example: '192.168.1.1',
  })
  @IsString()
  @IsOptional()
  ipAddress?: string;

  @ApiPropertyOptional({
    description: 'User agent string',
  })
  @IsString()
  @IsOptional()
  userAgent?: string;

  @ApiPropertyOptional({
    description: 'Additional metadata (file size, processing time, etc.)',
    example: { fileSize: 1024, processingTime: 150 },
  })
  @IsObject()
  @IsOptional()
  metadata?: Record<string, unknown>;
}
