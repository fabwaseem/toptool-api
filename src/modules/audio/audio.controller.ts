import {
  Controller,
  Post,
  UseInterceptors,
  UploadedFiles,
  Body,
  Res,
  BadRequestException,
  HttpStatus,
  Req,
} from '@nestjs/common';
import { AnyFilesInterceptor } from '@nestjs/platform-express';
import {
  ApiTags,
  ApiOperation,
  ApiConsumes,
  ApiResponse,
} from '@nestjs/swagger';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import type { Request, Response } from 'express';
import { AudioService } from './audio.service';
import { ConvertAudioDto } from './dto/convert-audio.dto';

@ApiTags('Audio')
@Controller('audio')
export class AudioController {
  constructor(private readonly audioService: AudioService) {}

  @Post('convert')
  @AllowAnonymous()
  @UseInterceptors(AnyFilesInterceptor())
  @ApiOperation({
    summary: 'Convert audio files - accepts file uploads or URLs from any source with batch support',
    description: 'Supports batch conversion. Accepts files via multipart/form-data or URLs via JSON. All converted files are uploaded to S3 and S3 URLs are returned.',
  })
  @ApiConsumes('multipart/form-data', 'application/json')
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Converted audio files with S3 URLs',
    schema: {
      type: 'object',
      properties: {
        results: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              originalUrl: { type: 'string', description: 'Original URL if provided' },
              originalFilename: { type: 'string', description: 'Original filename if file uploaded' },
              convertedS3Url: { type: 'string', description: 'S3 URL for converted file' },
              s3Key: { type: 'string', description: 'S3 key for converted file' },
              format: { type: 'string', description: 'Output format' },
              originalSize: { type: 'number', description: 'Original file size in bytes' },
              convertedSize: { type: 'number', description: 'Converted file size in bytes' },
              duration: { type: 'number', description: 'Audio duration in seconds' },
            },
          },
        },
      },
    },
  })
  async convertAudio(
    @Req() req: Request,
    @UploadedFiles() files: Express.Multer.File[] | undefined,
    @Body() dto: ConvertAudioDto,
    @Res() res: Response,
  ) {
    const fileArray = files || [];
    const hasFiles = fileArray.length > 0;

    // Handle URLs - parse from body
    let urls: string[] = [];

    // Try to get URLs from DTO (works for multipart/form-data)
    if (dto.urls) {
      if (Array.isArray(dto.urls)) {
        urls = dto.urls;
      } else if (typeof dto.urls === 'string') {
        urls = [dto.urls];
      }
    }

    // For JSON requests, parse body manually if needed
    const contentType = req.headers['content-type'] || '';
    if (!hasFiles && contentType.includes('application/json')) {
      // For JSON, the body should already be parsed by NestJS
      // But if not, we can get it from req.body
      if (req.body && req.body.urls) {
        const urlList = Array.isArray(req.body.urls) ? req.body.urls : [req.body.urls];
        urls = urlList;
      }
      // Also merge with dto if present
      if (dto.urls) {
        const dtoUrls = Array.isArray(dto.urls) ? dto.urls : [dto.urls];
        urls = [...new Set([...urls, ...dtoUrls])]; // Remove duplicates
      }
    }

    if (!hasFiles && urls.length === 0) {
      throw new BadRequestException(
        'Either files (multipart/form-data) or URLs (JSON body) must be provided for conversion',
      );
    }

    // Process batch conversion
    const results = await this.audioService.convertAudioBatch({
      files: fileArray,
      urls: urls,
      options: dto,
    });

    // Return JSON response with S3 URLs
    return res.json({ results });
  }
}
