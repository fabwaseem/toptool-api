import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsInt, IsOptional, Max, Min, IsBoolean } from 'class-validator';
import { Transform } from 'class-transformer';

export enum PdfCompressionPreset {
  SCREEN = 'screen', // 72 DPI - smallest size, for on-screen viewing
  EBOOK = 'ebook', // 150 DPI - good for e-readers
  PRINTER = 'printer', // 300 DPI - for printing
  PREPRESS = 'prepress', // 300 DPI with preservation - for professional printing
  DEFAULT = 'default', // Balanced compression
}

export enum ImageCompressionLevel {
  NONE = 'none',
  LOW = 'low', // Quality ~90
  MEDIUM = 'medium', // Quality ~70
  HIGH = 'high', // Quality ~50
  MAXIMUM = 'maximum', // Quality ~30
}

export class CompressPdfDto {
  @ApiPropertyOptional({
    enum: PdfCompressionPreset,
    default: PdfCompressionPreset.DEFAULT,
    description: 'Compression preset determining overall compression strategy',
  })
  @IsOptional()
  @IsEnum(PdfCompressionPreset)
  preset?: PdfCompressionPreset = PdfCompressionPreset.DEFAULT;

  @ApiPropertyOptional({
    enum: ImageCompressionLevel,
    default: ImageCompressionLevel.MEDIUM,
    description: 'Level of compression for embedded images',
  })
  @IsOptional()
  @IsEnum(ImageCompressionLevel)
  imageCompression?: ImageCompressionLevel = ImageCompressionLevel.MEDIUM;

  @ApiPropertyOptional({
    minimum: 10,
    maximum: 100,
    default: 70,
    description: 'Image quality (10-100) - only used if imageCompression is not set',
  })
  @IsOptional()
  @Transform(({ value }) => parseInt(value, 10))
  @IsInt()
  @Min(10)
  @Max(100)
  imageQuality?: number;

  @ApiPropertyOptional({
    minimum: 72,
    maximum: 600,
    description: 'Maximum DPI for images (will downscale if higher)',
  })
  @IsOptional()
  @Transform(({ value }) => (value ? parseInt(value, 10) : undefined))
  @IsInt()
  @Min(72)
  @Max(600)
  maxDpi?: number;

  @ApiPropertyOptional({
    default: true,
    description: 'Remove document metadata (author, title, etc.)',
  })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  removeMetadata?: boolean = true;

  @ApiPropertyOptional({
    default: true,
    description: 'Use object streams for better compression',
  })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  useObjectStreams?: boolean = true;

  @ApiPropertyOptional({
    default: false,
    description: 'Convert color images to grayscale',
  })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  grayscale?: boolean = false;
}

