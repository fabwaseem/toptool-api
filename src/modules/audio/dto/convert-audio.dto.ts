import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  IsArray,
  ArrayMinSize,
  ValidateIf,
  Max,
  Min,
  IsBoolean,
} from 'class-validator';
import { Transform } from 'class-transformer';

export enum AudioOutputFormat {
  MP3 = 'mp3',
  WAV = 'wav',
  OGG = 'ogg',
  AAC = 'aac',
  FLAC = 'flac',
  M4A = 'm4a',
  OPUS = 'opus',
  WMA = 'wma',
}

export enum AudioQuality {
  LOW = 'low', // 64kbps
  MEDIUM = 'medium', // 128kbps
  HIGH = 'high', // 192kbps
  VERY_HIGH = 'very_high', // 256kbps
  LOSSLESS = 'lossless', // For formats that support it
}

export enum AudioBitrate {
  KBPS_64 = '64k',
  KBPS_96 = '96k',
  KBPS_128 = '128k',
  KBPS_192 = '192k',
  KBPS_256 = '256k',
  KBPS_320 = '320k',
}

export enum AudioSampleRate {
  HZ_8000 = '8000',
  HZ_11025 = '11025',
  HZ_16000 = '16000',
  HZ_22050 = '22050',
  HZ_44100 = '44100',
  HZ_48000 = '48000',
  HZ_96000 = '96000',
}

export class ConvertAudioDto {
  @ApiPropertyOptional({
    description: 'File URLs to convert (alternative to file upload). Supports URLs from any source (S3, HTTP, etc.)',
    type: [String],
    example: ['https://example.com/audio.mp3', 'https://s3.amazonaws.com/bucket/file.wav'],
  })
  @IsOptional()
  @IsArray()
  @IsUrl({}, { each: true, message: 'Each URL must be valid' })
  urls?: string[];

  @ApiProperty({
    enum: AudioOutputFormat,
    default: AudioOutputFormat.MP3,
    description: 'Output audio format',
  })
  @IsEnum(AudioOutputFormat)
  format: AudioOutputFormat = AudioOutputFormat.MP3;

  @ApiPropertyOptional({
    enum: AudioQuality,
    description: 'Audio quality preset (overrides bitrate if set)',
  })
  @IsOptional()
  @IsEnum(AudioQuality)
  quality?: AudioQuality;

  @ApiPropertyOptional({
    enum: AudioBitrate,
    description: 'Audio bitrate (ignored if quality is set)',
  })
  @IsOptional()
  @IsEnum(AudioBitrate)
  bitrate?: AudioBitrate;

  @ApiPropertyOptional({
    enum: AudioSampleRate,
    description: 'Audio sample rate',
  })
  @IsOptional()
  @IsEnum(AudioSampleRate)
  sampleRate?: AudioSampleRate;

  @ApiPropertyOptional({
    description: 'Number of audio channels (1=mono, 2=stereo)',
    minimum: 1,
    maximum: 2,
    default: 2,
  })
  @IsOptional()
  @Transform(({ value }) => parseInt(value, 10))
  @IsInt()
  @Min(1)
  @Max(2)
  channels?: number = 2;

  @ApiPropertyOptional({
    description: 'Normalize audio volume',
    default: false,
  })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  normalize?: boolean = false;

  @ApiPropertyOptional({
    description: 'Remove silence from audio',
    default: false,
  })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  removeSilence?: boolean = false;

  @ApiPropertyOptional({
    description: 'Fade in duration in seconds',
    minimum: 0,
    maximum: 10,
  })
  @IsOptional()
  @Transform(({ value }) => (value ? parseFloat(value) : undefined))
  @Min(0)
  @Max(10)
  fadeIn?: number;

  @ApiPropertyOptional({
    description: 'Fade out duration in seconds',
    minimum: 0,
    maximum: 10,
  })
  @IsOptional()
  @Transform(({ value }) => (value ? parseFloat(value) : undefined))
  @Min(0)
  @Max(10)
  fadeOut?: number;

  @ApiPropertyOptional({
    description: 'Start time in seconds (trim start)',
    minimum: 0,
  })
  @IsOptional()
  @Transform(({ value }) => (value ? parseFloat(value) : undefined))
  @Min(0)
  startTime?: number;

  @ApiPropertyOptional({
    description: 'Duration in seconds (trim length)',
    minimum: 0,
  })
  @IsOptional()
  @Transform(({ value }) => (value ? parseFloat(value) : undefined))
  @Min(0)
  duration?: number;

  @ApiPropertyOptional({
    description: 'Upload to S3 and return presigned URL',
    default: false,
  })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  uploadToS3?: boolean = false;
}

