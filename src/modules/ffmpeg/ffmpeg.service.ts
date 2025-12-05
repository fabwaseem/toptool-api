import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { exec } from 'child_process';
import { promisify } from 'util';
import { chmod } from 'fs/promises';
import type { AudioConversionOptions } from './dto/ffmpeg-options.dto';

const execAsync = promisify(exec);

// Try to import static binaries - they will be available after npm install
let ffmpegStaticPath: string | null = null;
let ffprobeStaticPath: string | null = null;

try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ffmpegStatic = require('ffmpeg-static');
  // ffmpeg-static exports a string path directly
  ffmpegStaticPath = typeof ffmpegStatic === 'string' ? ffmpegStatic : null;
} catch {
  // Package not available, will use system FFmpeg
}

try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ffprobeStatic = require('ffprobe-static');
  // ffprobe-static exports an object with path property
  ffprobeStaticPath =
    typeof ffprobeStatic === 'object' && ffprobeStatic?.path
      ? ffprobeStatic.path
      : typeof ffprobeStatic === 'string'
        ? ffprobeStatic
        : null;
} catch {
  // Package not available, will use system FFprobe
}

@Injectable()
export class FFmpegService {
  private readonly logger = new Logger(FFmpegService.name);
  private isAvailable = false;
  private ffmpegPath = 'ffmpeg';
  private ffprobePath = 'ffprobe';
  private usingStaticBinaries = false;

  /**
   * Initialize FFmpeg service - automatically detect and set up FFmpeg
   */
  async initialize(): Promise<void> {
    this.logger.log('Initializing FFmpeg service...');

    // First, try system FFmpeg (from PATH)
    const systemAvailable = await this.checkSystemFFmpeg();

    if (systemAvailable) {
      this.logger.log('Using system FFmpeg (from PATH)');
      this.isAvailable = true;
      return;
    }

    // If system FFmpeg not available, try static binaries
    this.logger.log(
      'System FFmpeg not found, attempting to use static binaries...',
    );
    const staticAvailable = await this.setupStaticBinaries();

    if (staticAvailable) {
      this.logger.log('FFmpeg static binaries configured and ready to use');
      this.isAvailable = true;
      this.usingStaticBinaries = true;
      return;
    }

    // If both failed, log error
    this.logger.error(
      'FFmpeg initialization failed: Neither system FFmpeg nor static binaries are available.',
    );
    this.logger.error(
      'Please install FFmpeg: https://ffmpeg.org/download.html or ensure ffmpeg-static and ffprobe-static packages are installed.',
    );
    this.isAvailable = false;
  }

  /**
   * Check if system FFmpeg is available in PATH
   */
  private async checkSystemFFmpeg(): Promise<boolean> {
    try {
      await execAsync('ffmpeg -version');
      await execAsync('ffprobe -version');
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Set up static FFmpeg binaries from npm packages
   */
  private async setupStaticBinaries(): Promise<boolean> {
    try {
      // Check if static binaries are available
      if (!ffmpegStaticPath || !ffprobeStaticPath) {
        this.logger.warn(
          'Static binaries not available. Install ffmpeg-static and ffprobe-static packages.',
        );
        return false;
      }

      // Make binaries executable (important for Unix-like systems)
      try {
        await chmod(ffmpegStaticPath, 0o755);
        await chmod(ffprobeStaticPath, 0o755);
      } catch (error) {
        // On Windows, chmod might fail but that's okay
        this.logger.debug(
          `Could not set executable permissions (this is normal on Windows): ${error instanceof Error ? error.message : 'Unknown error'}`,
        );
      }

      // Test the binaries (quote paths for Windows compatibility)
      await execAsync(`"${ffmpegStaticPath}" -version`);
      await execAsync(`"${ffprobeStaticPath}" -version`);

      // Set paths (store without quotes, we'll add them when needed)
      this.ffmpegPath = ffmpegStaticPath;
      this.ffprobePath = ffprobeStaticPath;

      this.logger.log(`FFmpeg static binary: ${ffmpegStaticPath}`);
      this.logger.log(`FFprobe static binary: ${ffprobeStaticPath}`);

      return true;
    } catch (error) {
      this.logger.error(
        `Failed to set up static binaries: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
      return false;
    }
  }

  /**
   * Check if FFmpeg is available (public method)
   */
  async checkFFmpeg(): Promise<boolean> {
    if (this.isAvailable) {
      return true;
    }

    // Try to re-initialize if not available
    if (!this.isAvailable) {
      await this.initialize();
    }

    return this.isAvailable;
  }

  /**
   * Convert audio file using FFmpeg
   */
  async convertAudio(
    inputPath: string,
    outputPath: string,
    options: AudioConversionOptions,
  ): Promise<void> {
    if (!this.isAvailable) {
      throw new InternalServerErrorException(
        'FFmpeg is not installed. Please install FFmpeg to use audio conversion.',
      );
    }

    const command = this.buildAudioCommand(inputPath, outputPath, options);

    try {
      await execAsync(command);
    } catch (error) {
      throw new InternalServerErrorException(
        `Audio conversion failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }
  }

  /**
   * Get audio duration using FFprobe
   */
  async getAudioDuration(filePath: string): Promise<number | undefined> {
    if (!this.isAvailable) {
      return undefined;
    }

    try {
      const ffprobeCmd = this.usingStaticBinaries
        ? `"${this.ffprobePath}"`
        : this.ffprobePath;
      const { stdout } = await execAsync(
        `${ffprobeCmd} -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${filePath}"`,
      );
      const duration = parseFloat(stdout.trim());
      return isNaN(duration) ? undefined : duration;
    } catch {
      return undefined;
    }
  }

  /**
   * Get audio metadata using FFprobe
   */
  async getAudioMetadata(filePath: string): Promise<{
    duration?: number;
    bitrate?: number;
    sampleRate?: number;
    channels?: number;
    format?: string;
  }> {
    if (!this.isAvailable) {
      return {};
    }

    try {
      const ffprobeCmd = this.usingStaticBinaries
        ? `"${this.ffprobePath}"`
        : this.ffprobePath;
      const { stdout } = await execAsync(
        `${ffprobeCmd} -v error -show_entries stream=sample_rate,channels,bit_rate,codec_name:format=duration,format_name -of json "${filePath}"`,
      );
      const metadata = JSON.parse(stdout);

      const stream = metadata.streams?.[0] || {};
      const format = metadata.format || {};

      return {
        duration: format.duration ? parseFloat(format.duration) : undefined,
        bitrate: stream.bit_rate ? parseInt(stream.bit_rate) : undefined,
        sampleRate: stream.sample_rate
          ? parseInt(stream.sample_rate)
          : undefined,
        channels: stream.channels ? parseInt(stream.channels) : undefined,
        format: stream.codec_name || format.format_name,
      };
    } catch {
      return {};
    }
  }

  /**
   * Build FFmpeg command for audio conversion
   */
  private buildAudioCommand(
    inputPath: string,
    outputPath: string,
    options: AudioConversionOptions,
  ): string {
    // Quote paths for Windows compatibility
    const ffmpegCmd = this.usingStaticBinaries
      ? `"${this.ffmpegPath}"`
      : this.ffmpegPath;
    const parts: string[] = [ffmpegCmd, '-i', `"${inputPath}"`];

    // Overwrite output file
    parts.push('-y');

    // Trim audio if startTime or duration specified
    if (options.startTime !== undefined || options.duration !== undefined) {
      const start = options.startTime || 0;
      const duration = options.duration || '';
      if (duration) {
        parts.push('-ss', start.toString(), '-t', duration.toString());
      } else {
        parts.push('-ss', start.toString());
      }
    }

    // Audio codec based on format
    const codec = this.getCodecForFormat(options.format);
    parts.push('-acodec', codec);

    // Bitrate
    if (options.bitrate) {
      parts.push('-b:a', options.bitrate);
    }

    // Sample rate
    if (options.sampleRate) {
      parts.push('-ar', options.sampleRate);
    }

    // Channels
    if (options.channels) {
      parts.push('-ac', options.channels.toString());
    }

    // Build audio filters
    const audioFilters: string[] = [];

    // Normalize audio
    if (options.normalize) {
      audioFilters.push('loudnorm=I=-16:TP=-1.5:LRA=11');
    }

    // Remove silence
    if (options.removeSilence) {
      audioFilters.push(
        'silenceremove=stop_periods=-1:stop_duration=0.5:stop_threshold=-50dB',
      );
    }

    // Fade in/out
    if (options.fadeIn || options.fadeOut) {
      if (options.fadeIn) {
        audioFilters.push(`afade=t=in:st=0:d=${options.fadeIn}`);
      }
      if (options.fadeOut && options.duration) {
        const fadeOutStart = options.duration - (options.fadeOut || 0);
        audioFilters.push(
          `afade=t=out:st=${fadeOutStart}:d=${options.fadeOut}`,
        );
      }
    }

    // Apply audio filters if any
    if (audioFilters.length > 0) {
      parts.push('-af', audioFilters.join(','));
    }

    // Format-specific options
    if (options.format === 'mp3') {
      parts.push('-q:a', '2'); // VBR quality (0-9, 2 is high quality)
    } else if (options.format === 'ogg') {
      parts.push('-q:a', '5'); // VBR quality (0-10, 5 is high quality)
    } else if (options.format === 'aac') {
      parts.push('-aac_coder', 'twoloop'); // Better AAC encoding
    }

    parts.push(`"${outputPath}"`);

    return parts.join(' ');
  }

  /**
   * Get codec for audio format
   */
  private getCodecForFormat(format: string): string {
    const codecMap: Record<string, string> = {
      mp3: 'libmp3lame',
      wav: 'pcm_s16le',
      ogg: 'libvorbis',
      aac: 'aac',
      flac: 'flac',
      m4a: 'aac',
      opus: 'libopus',
      wma: 'wmav2',
    };
    return codecMap[format.toLowerCase()] || 'libmp3lame';
  }

  /**
   * Check if FFmpeg is available (public method)
   */
  isFFmpegAvailable(): boolean {
    return this.isAvailable;
  }

  /**
   * Get FFmpeg version
   */
  async getVersion(): Promise<string | null> {
    if (!this.isAvailable) {
      return null;
    }

    try {
      const ffmpegCmd = this.usingStaticBinaries
        ? `"${this.ffmpegPath}"`
        : this.ffmpegPath;
      const { stdout } = await execAsync(`${ffmpegCmd} -version`);
      const versionLine = stdout.split('\n')[0];
      return versionLine || null;
    } catch {
      return null;
    }
  }
}
