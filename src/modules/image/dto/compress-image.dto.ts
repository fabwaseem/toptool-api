import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';
import { Transform } from 'class-transformer';

export enum OutputFormat {
  JPEG = 'jpeg',
  PNG = 'png',
  WEBP = 'webp',
  AVIF = 'avif',
  ORIGINAL = 'original',
}

export enum CompressionPreset {
  LOW = 'low', // Minimal compression, highest quality
  MEDIUM = 'medium', // Balanced
  HIGH = 'high', // High compression, good quality
  MAXIMUM = 'maximum', // Maximum compression
}

export class CompressImageDto {
  @ApiPropertyOptional({
    enum: OutputFormat,
    default: OutputFormat.ORIGINAL,
    description: 'Output format for the compressed image',
  })
  @IsOptional()
  @IsEnum(OutputFormat)
  format?: OutputFormat = OutputFormat.ORIGINAL;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: 100,
    default: 80,
    description: 'Quality level (1-100)',
  })
  @IsOptional()
  @Transform(({ value }) => parseInt(value, 10))
  @IsInt()
  @Min(1)
  @Max(100)
  quality?: number = 80;

  @ApiPropertyOptional({
    enum: CompressionPreset,
    description: 'Compression preset (overrides quality if set)',
  })
  @IsOptional()
  @IsEnum(CompressionPreset)
  preset?: CompressionPreset;

  @ApiPropertyOptional({
    description: 'Maximum width (maintains aspect ratio)',
  })
  @IsOptional()
  @Transform(({ value }) => (value ? parseInt(value, 10) : undefined))
  @IsInt()
  @Min(1)
  @Max(10000)
  maxWidth?: number;

  @ApiPropertyOptional({
    description: 'Maximum height (maintains aspect ratio)',
  })
  @IsOptional()
  @Transform(({ value }) => (value ? parseInt(value, 10) : undefined))
  @IsInt()
  @Min(1)
  @Max(10000)
  maxHeight?: number;

  @ApiPropertyOptional({
    default: true,
    description: 'Strip metadata (EXIF, etc.) from image',
  })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  stripMetadata?: boolean = true;
}

