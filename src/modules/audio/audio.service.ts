import {
  Injectable,
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';
import { S3Service } from '../s3/s3.service';
import { FFmpegService } from '../ffmpeg/ffmpeg.service';
import {
  ConvertAudioDto,
  AudioQuality,
  AudioBitrate,
  AudioOutputFormat,
} from './dto/convert-audio.dto';
import { writeFile, unlink, readFile } from 'fs/promises';
import { join } from 'path';
import { tmpdir } from 'os';
import { v4 as uuidv4 } from 'uuid';
import type { AudioConversionOptions } from '../ffmpeg/dto/ffmpeg-options.dto';

interface ConversionResult {
  buffer: Buffer;
  format: string;
  originalSize: number;
  convertedSize: number;
  duration?: number;
  s3Key?: string;
  s3Url?: string;
}

interface BatchConversionResult {
  originalUrl?: string;
  originalFilename?: string;
  convertedS3Url: string;
  s3Key: string;
  format: string;
  originalSize: number;
  convertedSize: number;
  duration?: number;
}

interface BatchConversionInput {
  files: Express.Multer.File[];
  urls: string[];
  options: ConvertAudioDto;
}

@Injectable()
export class AudioService {
  private readonly tempDir: string;

  constructor(
    private readonly s3Service: S3Service,
    private readonly ffmpegService: FFmpegService,
  ) {
    this.tempDir = tmpdir();
  }

  /**
   * Convert a single file (for batch processing, always uploads to S3)
   */
  private async convertSingleFile(
    file: Express.Multer.File,
    options: ConvertAudioDto,
  ): Promise<ConversionResult> {
    if (!file || !file.buffer) {
      throw new BadRequestException('No file provided');
    }

    const originalSize = file.buffer.length;
    const inputPath = join(
      this.tempDir,
      `input-${uuidv4()}.${this.getFileExtension(file.originalname)}`,
    );
    const outputPath = join(
      this.tempDir,
      `output-${uuidv4()}.${options.format}`,
    );

    try {
      // Write input file
      await writeFile(inputPath, file.buffer);

      // Convert using FFmpeg service
      const ffmpegOptions = this.mapToFFmpegOptions(options);
      await this.ffmpegService.convertAudio(
        inputPath,
        outputPath,
        ffmpegOptions,
      );

      // Read converted file
      const convertedBuffer = await readFile(outputPath);
      const convertedSize = convertedBuffer.length;

      // Get audio duration
      const duration = await this.ffmpegService.getAudioDuration(outputPath);

      let s3Key: string | undefined;
      let s3Url: string | undefined;

      // Always upload to S3 for batch conversion
      if (!this.s3Service.isConfigured()) {
        throw new BadRequestException(
          'S3 is not configured. S3 is required for batch conversion.',
        );
      }

      const filename = `${file.originalname.split('.')[0]}.${options.format}`;
      const result = await this.s3Service.uploadFile({
        file: convertedBuffer,
        filename,
        contentType: this.getMimeType(options.format),
        folder: 'audio-conversions',
      });
      s3Key = result.key;
      s3Url = result.url;

      return {
        buffer: convertedBuffer,
        format: options.format,
        originalSize,
        convertedSize,
        duration,
        s3Key,
        s3Url,
      };
    } catch (error) {
      throw new InternalServerErrorException(
        `Audio conversion failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    } finally {
      // Cleanup temp files
      try {
        await unlink(inputPath).catch(() => {});
        await unlink(outputPath).catch(() => {});
      } catch {
        // Ignore cleanup errors
      }
    }
  }

  /**
   * Map ConvertAudioDto to FFmpeg AudioConversionOptions
   */
  private mapToFFmpegOptions(dto: ConvertAudioDto): AudioConversionOptions {
    return {
      format: dto.format,
      bitrate: this.getBitrate(dto),
      sampleRate: dto.sampleRate,
      channels: dto.channels,
      normalize: dto.normalize,
      removeSilence: dto.removeSilence,
      fadeIn: dto.fadeIn,
      fadeOut: dto.fadeOut,
      startTime: dto.startTime,
      duration: dto.duration,
    };
  }

  /**
   * Get bitrate from options
   */
  private getBitrate(options: ConvertAudioDto): string | undefined {
    if (options.quality) {
      const qualityBitrateMap: Record<AudioQuality, AudioBitrate> = {
        [AudioQuality.LOW]: AudioBitrate.KBPS_64,
        [AudioQuality.MEDIUM]: AudioBitrate.KBPS_128,
        [AudioQuality.HIGH]: AudioBitrate.KBPS_192,
        [AudioQuality.VERY_HIGH]: AudioBitrate.KBPS_320,
        [AudioQuality.LOSSLESS]: AudioBitrate.KBPS_320, // Use highest for lossless
      };
      return qualityBitrateMap[options.quality];
    }
    return options.bitrate;
  }

  /**
   * Get file extension from filename
   */
  private getFileExtension(filename: string): string {
    return filename.split('.').pop()?.toLowerCase() || 'mp3';
  }

  /**
   * Convert audio files in batch - accepts files and/or URLs from any source
   */
  async convertAudioBatch(
    input: BatchConversionInput,
  ): Promise<BatchConversionResult[]> {
    if (!this.s3Service.isConfigured()) {
      throw new BadRequestException('S3 is not configured');
    }

    const results: BatchConversionResult[] = [];
    const { files, urls, options } = input;

    // Process files
    for (const file of files) {
      try {
        const result = await this.convertSingleFile(file, options);
        if (!result.s3Url || !result.s3Key) {
          throw new InternalServerErrorException(
            'Failed to upload converted file to S3',
          );
        }
        results.push({
          originalFilename: file.originalname,
          convertedS3Url: result.s3Url,
          s3Key: result.s3Key,
          format: result.format,
          originalSize: result.originalSize,
          convertedSize: result.convertedSize,
          duration: result.duration,
        });
      } catch (error) {
        throw new InternalServerErrorException(
          `Failed to convert ${file.originalname}: ${error instanceof Error ? error.message : 'Unknown error'}`,
        );
      }
    }

    // Process URLs
    for (const url of urls) {
      try {
        // Download file from URL (any source - S3, HTTP, etc.)
        const fileBuffer = await this.downloadFileFromUrl(url);
        const originalSize = fileBuffer.length;

        // Extract filename from URL or generate one
        let originalFilename = 'audio-input';
        try {
          const urlObj = new URL(url);
          const pathParts = urlObj.pathname.split('/').filter(Boolean);
          if (pathParts.length > 0) {
            originalFilename = decodeURIComponent(
              pathParts[pathParts.length - 1],
            );
            // Remove timestamp-uuid prefix if present (for S3 uploaded files)
            originalFilename = originalFilename.replace(/^\d+-[\w-]+-/, '');
          }
        } catch {
          // Use default filename
        }

        const inputExtension = this.getFileExtension(originalFilename);
        const inputPath = join(
          this.tempDir,
          `input-${uuidv4()}.${inputExtension}`,
        );
        const outputPath = join(
          this.tempDir,
          `output-${uuidv4()}.${options.format}`,
        );

        try {
          // Write input file
          await writeFile(inputPath, fileBuffer);

          // Convert using FFmpeg service
          const ffmpegOptions = this.mapToFFmpegOptions(options);
          await this.ffmpegService.convertAudio(
            inputPath,
            outputPath,
            ffmpegOptions,
          );

          // Read converted file
          const convertedBuffer = await readFile(outputPath);
          const convertedSize = convertedBuffer.length;

          // Get audio duration
          const duration =
            await this.ffmpegService.getAudioDuration(outputPath);

          // Upload converted file to S3
          const outputFilename = `${originalFilename.split('.')[0]}.${options.format}`;
          const uploadResult = await this.s3Service.uploadFile({
            file: convertedBuffer,
            filename: outputFilename,
            contentType: this.getMimeType(options.format),
            folder: 'audio-conversions',
          });

          results.push({
            originalUrl: url,
            convertedS3Url: uploadResult.url,
            s3Key: uploadResult.key,
            format: options.format,
            originalSize,
            convertedSize,
            duration,
          });
        } finally {
          // Cleanup temp files
          try {
            await unlink(inputPath).catch(() => {});
            await unlink(outputPath).catch(() => {});
          } catch {
            // Ignore cleanup errors
          }
        }
      } catch (error) {
        throw new InternalServerErrorException(
          `Failed to convert ${url}: ${error instanceof Error ? error.message : 'Unknown error'}`,
        );
      }
    }

    return results;
  }

  /**
   * Download file from URL and return buffer
   */
  private async downloadFileFromUrl(url: string): Promise<Buffer> {
    const response = await fetch(url);
    if (!response.ok) {
      throw new BadRequestException(`Failed to download file from URL: ${url}`);
    }
    const arrayBuffer = await response.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  /**
   * Get MIME type for audio format
   */
  private getMimeType(format: string): string {
    const mimeMap: Record<string, string> = {
      mp3: 'audio/mpeg',
      wav: 'audio/wav',
      ogg: 'audio/ogg',
      aac: 'audio/aac',
      flac: 'audio/flac',
      m4a: 'audio/mp4',
      opus: 'audio/opus',
      wma: 'audio/x-ms-wma',
    };
    return mimeMap[format.toLowerCase()] || 'audio/mpeg';
  }
}
