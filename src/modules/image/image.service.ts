import { Injectable, BadRequestException } from '@nestjs/common';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import sharp = require('sharp');
import {
  CompressImageDto,
  OutputFormat,
  CompressionPreset,
} from './dto/compress-image.dto';

interface CompressionResult {
  buffer: Buffer;
  format: string;
  originalSize: number;
  compressedSize: number;
  width: number;
  height: number;
  compressionRatio: number;
}

@Injectable()
export class ImageService {
  private readonly presetQuality: Record<CompressionPreset, number> = {
    [CompressionPreset.LOW]: 90,
    [CompressionPreset.MEDIUM]: 75,
    [CompressionPreset.HIGH]: 60,
    [CompressionPreset.MAXIMUM]: 40,
  };

  async compressImage(
    file: Express.Multer.File,
    options: CompressImageDto,
  ): Promise<CompressionResult> {
    if (!file || !file.buffer) {
      throw new BadRequestException('No file provided');
    }

    const originalSize = file.buffer.length;

    // Determine quality based on preset or direct value
    const quality = options.preset
      ? this.presetQuality[options.preset]
      : (options.quality ?? 80);

    // Get original image metadata
    const metadata = await sharp(file.buffer).metadata();
    const originalFormat = metadata.format;

    if (!originalFormat) {
      throw new BadRequestException('Unable to determine image format');
    }

    // Determine output format
    let outputFormat: keyof sharp.FormatEnum =
      originalFormat as keyof sharp.FormatEnum;
    if (options.format && options.format !== OutputFormat.ORIGINAL) {
      outputFormat = options.format as keyof sharp.FormatEnum;
    }

    // Start building the sharp pipeline
    let pipeline = sharp(file.buffer);

    // Resize if max dimensions specified
    if (options.maxWidth || options.maxHeight) {
      pipeline = pipeline.resize({
        width: options.maxWidth,
        height: options.maxHeight,
        fit: 'inside',
        withoutEnlargement: true,
      });
    }

    // Strip metadata if requested
    if (options.stripMetadata !== false) {
      pipeline = pipeline.rotate(); // Auto-rotate based on EXIF, then strip
    }

    // Apply format-specific compression
    switch (outputFormat) {
      case 'jpeg':
      case 'jpg':
        pipeline = pipeline.jpeg({
          quality,
          mozjpeg: true, // Use mozjpeg for better compression
          chromaSubsampling: quality < 80 ? '4:2:0' : '4:4:4',
        });
        outputFormat = 'jpeg';
        break;

      case 'png':
        pipeline = pipeline.png({
          compressionLevel: Math.round((100 - quality) / 10), // 0-9
          palette: quality < 60, // Use palette for high compression
          effort: 10, // Maximum compression effort
        });
        break;

      case 'webp':
        pipeline = pipeline.webp({
          quality,
          effort: 6, // Higher effort for better compression
          smartSubsample: true,
          nearLossless: quality > 90,
        });
        break;

      case 'avif':
        pipeline = pipeline.avif({
          quality,
          effort: 9, // Maximum effort for best compression
          chromaSubsampling: quality < 80 ? '4:2:0' : '4:4:4',
        });
        break;

      case 'gif':
        pipeline = pipeline.gif({
          effort: 10,
        });
        break;

      default:
        // For other formats, try to apply basic optimization
        pipeline = pipeline.toFormat(outputFormat as keyof sharp.FormatEnum);
    }

    const result = await pipeline.toBuffer({ resolveWithObject: true });

    return {
      buffer: result.data,
      format: outputFormat,
      originalSize,
      compressedSize: result.data.length,
      width: result.info.width,
      height: result.info.height,
      compressionRatio: Math.round(
        ((originalSize - result.data.length) / originalSize) * 100,
      ),
    };
  }

  async getImageInfo(file: Express.Multer.File): Promise<{
    format: string;
    width: number;
    height: number;
    size: number;
    hasAlpha: boolean;
    colorSpace: string;
  }> {
    const metadata = await sharp(file.buffer).metadata();

    return {
      format: metadata.format || 'unknown',
      width: metadata.width || 0,
      height: metadata.height || 0,
      size: file.buffer.length,
      hasAlpha: metadata.hasAlpha || false,
      colorSpace: metadata.space || 'unknown',
    };
  }

  async convertFormat(
    file: Express.Multer.File,
    targetFormat: OutputFormat,
    quality: number = 80,
  ): Promise<Buffer> {
    let pipeline = sharp(file.buffer);

    switch (targetFormat) {
      case OutputFormat.JPEG:
        pipeline = pipeline.jpeg({ quality, mozjpeg: true });
        break;
      case OutputFormat.PNG:
        pipeline = pipeline.png({ compressionLevel: 9 });
        break;
      case OutputFormat.WEBP:
        pipeline = pipeline.webp({ quality });
        break;
      case OutputFormat.AVIF:
        pipeline = pipeline.avif({ quality });
        break;
      default:
        throw new BadRequestException(`Unsupported format: ${targetFormat}`);
    }

    return pipeline.toBuffer();
  }

  async batchCompress(
    files: Express.Multer.File[],
    options: CompressImageDto,
  ): Promise<CompressionResult[]> {
    const results: CompressionResult[] = [];

    for (const file of files) {
      try {
        const result = await this.compressImage(file, options);
        results.push(result);
      } catch (error) {
        // Continue with other files, but log the error
        console.error(`Failed to compress ${file.originalname}:`, error);
      }
    }

    return results;
  }
}
