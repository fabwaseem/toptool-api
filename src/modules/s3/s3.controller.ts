import {
  Controller,
  Get,
  Query,
  BadRequestException,
  HttpStatus,
  Headers,
  Res,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiHeader,
} from '@nestjs/swagger';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import type { Response } from 'express';
import { S3Service } from './s3.service';

@ApiTags('S3')
@Controller('s3')
export class S3Controller {
  constructor(private readonly s3Service: S3Service) {}

  @Get('download')
  @AllowAnonymous()
  @ApiOperation({
    summary: 'Download file from S3 with progress tracking and resume support',
  })
  @ApiQuery({
    name: 'key',
    required: true,
    description: 'S3 object key',
  })
  @ApiQuery({
    name: 'filename',
    required: false,
    description:
      'Optional filename for download (defaults to extracted from key)',
  })
  @ApiHeader({
    name: 'Range',
    required: false,
    description:
      'HTTP Range header for partial content requests (e.g., bytes=0-1023)',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'File download stream',
    content: {
      'application/octet-stream': {
        schema: {
          type: 'string',
          format: 'binary',
        },
      },
    },
  })
  @ApiResponse({
    status: HttpStatus.PARTIAL_CONTENT,
    description: 'Partial content (206) for Range requests',
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid S3 key or parameters',
  })
  async downloadFile(
    @Res() res: Response,
    @Query('key') key: string,
    @Query('filename') filename?: string,
    @Headers('range') range?: string,
  ) {
    if (!key) {
      return res.status(HttpStatus.BAD_REQUEST).json({
        message: 'S3 key is required',
        error: 'Bad Request',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    try {
      // Get file metadata first
      const metadata = await this.s3Service.getFileMetadata(key);

      if (!metadata.contentLength) {
        return res.status(HttpStatus.NOT_FOUND).json({
          message: 'File not found or empty',
          error: 'Not Found',
          statusCode: HttpStatus.NOT_FOUND,
        });
      }

      // Extract filename from key if not provided
      const downloadFilename = filename || key.split('/').pop() || 'download';

      // Parse Range header if present
      let rangeStart: number | undefined;
      let rangeEnd: number | undefined;
      if (range) {
        const rangeMatch = range.match(/bytes=(\d+)-(\d*)/);
        if (rangeMatch) {
          rangeStart = parseInt(rangeMatch[1], 10);
          rangeEnd = rangeMatch[2]
            ? parseInt(rangeMatch[2], 10)
            : metadata.contentLength - 1;
        }
      }

      // Get file stream with range support
      const fileStream = await this.s3Service.getFileWithRange(
        key,
        range || undefined,
      );

      // Set headers
      const headers: Record<string, string> = {
        'Content-Type': fileStream.contentType || 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${encodeURIComponent(downloadFilename)}"`,
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
        Expires: '0',
      };

      // Handle Range request (206 Partial Content)
      if (range && rangeStart !== undefined) {
        const contentLength =
          rangeEnd !== undefined
            ? rangeEnd - rangeStart + 1
            : metadata.contentLength - rangeStart;
        headers['Content-Range'] =
          `bytes ${rangeStart}-${rangeEnd || metadata.contentLength - 1}/${metadata.contentLength}`;
        headers['Content-Length'] = contentLength.toString();
        res.status(HttpStatus.PARTIAL_CONTENT);
      } else {
        // Full file download
        headers['Content-Length'] = metadata.contentLength.toString();
        res.status(HttpStatus.OK);
      }

      // Set all headers
      Object.entries(headers).forEach(([headerKey, value]) => {
        res.setHeader(headerKey, value);
      });

      // Handle stream errors
      fileStream.stream.on('error', (error) => {
        if (!res.headersSent) {
          res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
            message: `Failed to stream file: ${error.message}`,
            error: 'Internal Server Error',
            statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
          });
        }
      });

      // Stream the file
      fileStream.stream.pipe(res);
    } catch (error: any) {
      if (!res.headersSent) {
        const statusCode =
          error instanceof BadRequestException
            ? HttpStatus.BAD_REQUEST
            : HttpStatus.INTERNAL_SERVER_ERROR;

        res.status(statusCode).json({
          message: error.message || 'Failed to download file',
          error:
            statusCode === HttpStatus.BAD_REQUEST
              ? 'Bad Request'
              : 'Internal Server Error',
          statusCode,
        });
      }
    }
  }

  @Get('presigned-url/upload')
  @AllowAnonymous()
  @ApiOperation({ summary: 'Get presigned URL for uploading file to S3' })
  @ApiQuery({
    name: 'filename',
    required: true,
    description: 'Original filename',
  })
  @ApiQuery({
    name: 'contentType',
    required: true,
    description: 'File content type (MIME type)',
  })
  @ApiQuery({
    name: 'folder',
    required: false,
    description: 'S3 folder prefix (e.g., audio-uploads, pdf-files)',
  })
  @ApiQuery({
    name: 'expiresIn',
    required: false,
    description: 'URL expiration in seconds (default: 3600)',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Presigned URL for upload',
    schema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Presigned upload URL' },
        key: {
          type: 'string',
          description: 'S3 key for the uploaded file',
        },
      },
    },
  })
  async getPresignedUploadUrl(
    @Query('filename') filename: string,
    @Query('contentType') contentType: string,
    @Query('folder') folder?: string,
    @Query('expiresIn') expiresIn?: string,
  ) {
    if (!filename || !contentType) {
      throw new BadRequestException('Filename and contentType are required');
    }

    const result = await this.s3Service.generatePresignedUploadUrl({
      filename,
      contentType,
      folder,
      expiresIn: expiresIn ? parseInt(expiresIn, 10) : undefined,
    });

    return result;
  }

  @Get('presigned-url/download')
  @AllowAnonymous()
  @ApiOperation({ summary: 'Get presigned URL for downloading file from S3' })
  @ApiQuery({
    name: 'key',
    required: true,
    description: 'S3 object key',
  })
  @ApiQuery({
    name: 'expiresIn',
    required: false,
    description: 'URL expiration in seconds (default: 3600)',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Presigned URL for download',
    schema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Presigned download URL' },
      },
    },
  })
  async getPresignedDownloadUrl(
    @Query('key') key: string,
    @Query('expiresIn') expiresIn?: string,
  ) {
    if (!key) {
      throw new BadRequestException('S3 key is required');
    }

    const url = await this.s3Service.generatePresignedDownloadUrl(
      key,
      expiresIn ? parseInt(expiresIn, 10) : undefined,
    );

    return { url };
  }
}
