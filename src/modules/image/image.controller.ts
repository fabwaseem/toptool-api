import {
  Controller,
  Post,
  Body,
  UseInterceptors,
  UploadedFile,
  UploadedFiles,
  Res,
  BadRequestException,
  HttpStatus,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import {
  ApiTags,
  ApiOperation,
  ApiConsumes,
  ApiResponse,
  ApiBody,
} from '@nestjs/swagger';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import type { Response } from 'express';
import { ImageService } from './image.service';
import { CompressImageDto, OutputFormat } from './dto/compress-image.dto';

@ApiTags('Image')
@Controller('image')
export class ImageController {
  constructor(private readonly imageService: ImageService) {}

  @Post('compress')
  @AllowAnonymous()
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: 50 * 1024 * 1024, // 50MB max
      },
      fileFilter: (req, file, callback) => {
        if (!file.mimetype.startsWith('image/')) {
          callback(
            new BadRequestException('Only image files are allowed'),
            false,
          );
        } else {
          callback(null, true);
        }
      },
    }),
  )
  @ApiOperation({ summary: 'Compress a single image' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'Image file to compress',
        },
        format: {
          type: 'string',
          enum: ['jpeg', 'png', 'webp', 'avif', 'original'],
          default: 'original',
        },
        quality: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 80,
        },
        preset: {
          type: 'string',
          enum: ['low', 'medium', 'high', 'maximum'],
        },
        maxWidth: {
          type: 'integer',
          description: 'Maximum width in pixels',
        },
        maxHeight: {
          type: 'integer',
          description: 'Maximum height in pixels',
        },
        stripMetadata: {
          type: 'boolean',
          default: true,
        },
      },
    },
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Compressed image binary',
    headers: {
      'X-Original-Size': {
        description: 'Original file size in bytes',
        schema: { type: 'integer' },
      },
      'X-Compressed-Size': {
        description: 'Compressed file size in bytes',
        schema: { type: 'integer' },
      },
      'X-Compression-Ratio': {
        description: 'Compression ratio percentage',
        schema: { type: 'integer' },
      },
      'X-Image-Width': {
        description: 'Output image width',
        schema: { type: 'integer' },
      },
      'X-Image-Height': {
        description: 'Output image height',
        schema: { type: 'integer' },
      },
    },
  })
  async compressImage(
    @UploadedFile() file: Express.Multer.File,
    @Body() options: CompressImageDto,
    @Res() res: Response,
  ): Promise<void> {
    if (!file) {
      throw new BadRequestException('No file provided');
    }

    const result = await this.imageService.compressImage(file, options);

    // Set response headers with compression info
    res.setHeader('X-Original-Size', result.originalSize.toString());
    res.setHeader('X-Compressed-Size', result.compressedSize.toString());
    res.setHeader('X-Compression-Ratio', result.compressionRatio.toString());
    res.setHeader('X-Image-Width', result.width.toString());
    res.setHeader('X-Image-Height', result.height.toString());
    res.setHeader('Content-Type', `image/${result.format}`);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="compressed.${result.format}"`,
    );

    res.send(result.buffer);
  }

  @Post('compress/batch')
  @AllowAnonymous()
  @UseInterceptors(
    FilesInterceptor('files', 20, {
      limits: {
        fileSize: 50 * 1024 * 1024, // 50MB max per file
      },
      fileFilter: (req, file, callback) => {
        if (!file.mimetype.startsWith('image/')) {
          callback(
            new BadRequestException('Only image files are allowed'),
            false,
          );
        } else {
          callback(null, true);
        }
      },
    }),
  )
  @ApiOperation({
    summary: 'Compress multiple images (returns JSON with base64)',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['files'],
      properties: {
        files: {
          type: 'array',
          items: {
            type: 'string',
            format: 'binary',
          },
          description: 'Image files to compress (max 20)',
        },
        format: {
          type: 'string',
          enum: ['jpeg', 'png', 'webp', 'avif', 'original'],
          default: 'original',
        },
        quality: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 80,
        },
        preset: {
          type: 'string',
          enum: ['low', 'medium', 'high', 'maximum'],
        },
        stripMetadata: {
          type: 'boolean',
          default: true,
        },
      },
    },
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Array of compressed images with metadata',
  })
  async compressBatch(
    @UploadedFiles() files: Express.Multer.File[],
    @Body() options: CompressImageDto,
  ): Promise<{
    results: Array<{
      originalName: string;
      originalSize: number;
      compressedSize: number;
      compressionRatio: number;
      width: number;
      height: number;
      format: string;
      data: string; // base64
    }>;
    summary: {
      totalOriginal: number;
      totalCompressed: number;
      averageRatio: number;
    };
  }> {
    if (!files || files.length === 0) {
      throw new BadRequestException('No files provided');
    }

    const compressionResults = await this.imageService.batchCompress(
      files,
      options,
    );

    const results = compressionResults.map((result, index) => ({
      originalName: files[index].originalname,
      originalSize: result.originalSize,
      compressedSize: result.compressedSize,
      compressionRatio: result.compressionRatio,
      width: result.width,
      height: result.height,
      format: result.format,
      data: result.buffer.toString('base64'),
    }));

    const totalOriginal = results.reduce((sum, r) => sum + r.originalSize, 0);
    const totalCompressed = results.reduce(
      (sum, r) => sum + r.compressedSize,
      0,
    );

    return {
      results,
      summary: {
        totalOriginal,
        totalCompressed,
        averageRatio:
          totalOriginal > 0
            ? Math.round(
                ((totalOriginal - totalCompressed) / totalOriginal) * 100,
              )
            : 0,
      },
    };
  }

  @Post('info')
  @AllowAnonymous()
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: 50 * 1024 * 1024,
      },
      fileFilter: (req, file, callback) => {
        if (!file.mimetype.startsWith('image/')) {
          callback(
            new BadRequestException('Only image files are allowed'),
            false,
          );
        } else {
          callback(null, true);
        }
      },
    }),
  )
  @ApiOperation({ summary: 'Get image information' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
        },
      },
    },
  })
  async getImageInfo(@UploadedFile() file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('No file provided');
    }

    return this.imageService.getImageInfo(file);
  }

  @Post('convert')
  @AllowAnonymous()
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: 50 * 1024 * 1024,
      },
      fileFilter: (req, file, callback) => {
        if (!file.mimetype.startsWith('image/')) {
          callback(
            new BadRequestException('Only image files are allowed'),
            false,
          );
        } else {
          callback(null, true);
        }
      },
    }),
  )
  @ApiOperation({ summary: 'Convert image to different format' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file', 'format'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
        },
        format: {
          type: 'string',
          enum: ['jpeg', 'png', 'webp', 'avif'],
        },
        quality: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 80,
        },
      },
    },
  })
  async convertImage(
    @UploadedFile() file: Express.Multer.File,
    @Body('format') format: OutputFormat,
    @Body('quality') quality: string,
    @Res() res: Response,
  ): Promise<void> {
    if (!file) {
      throw new BadRequestException('No file provided');
    }

    if (!format || format === OutputFormat.ORIGINAL) {
      throw new BadRequestException('Target format is required');
    }

    const qualityNum = quality ? parseInt(quality, 10) : 80;
    const buffer = await this.imageService.convertFormat(
      file,
      format,
      qualityNum,
    );

    res.setHeader('Content-Type', `image/${format}`);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="converted.${format}"`,
    );

    res.send(buffer);
  }
}
