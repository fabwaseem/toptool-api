import {
  Controller,
  Post,
  Body,
  UseInterceptors,
  UploadedFile,
  UploadedFiles,
  BadRequestException,
  Res,
  HttpStatus,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiConsumes,
  ApiBody,
} from '@nestjs/swagger';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import type { Response } from 'express';
import { PdfService } from './pdf.service';
import { ProtectPdfDto } from './dto/protect-pdf.dto';
import { UnlockPdfDto } from './dto/unlock-pdf.dto';
import { CompressPdfDto } from './dto/compress-pdf.dto';

// 100MB limit for PDF files
const MAX_FILE_SIZE = 100 * 1024 * 1024;

@ApiTags('PDF')
@Controller('pdf')
export class PdfController {
  constructor(private readonly pdfService: PdfService) {}

  // ==================== COMPRESSION ENDPOINTS ====================

  @Post('compress')
  @AllowAnonymous()
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_FILE_SIZE },
      fileFilter: (req, file, callback) => {
        if (file.mimetype !== 'application/pdf') {
          callback(
            new BadRequestException('Only PDF files are allowed'),
            false,
          );
        } else {
          callback(null, true);
        }
      },
    }),
  )
  @ApiOperation({
    summary: 'Compress a PDF file',
    description:
      'Compress a PDF file using various optimization strategies. Choose from presets or customize compression settings.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'PDF file to compress (max 100MB)',
        },
        preset: {
          type: 'string',
          enum: ['screen', 'ebook', 'printer', 'prepress', 'default'],
          default: 'default',
          description: 'Compression preset',
        },
        imageCompression: {
          type: 'string',
          enum: ['none', 'low', 'medium', 'high', 'maximum'],
          default: 'medium',
        },
        imageQuality: {
          type: 'integer',
          minimum: 10,
          maximum: 100,
          description: 'Image quality (10-100)',
        },
        maxDpi: {
          type: 'integer',
          minimum: 72,
          maximum: 600,
          description: 'Maximum DPI for images',
        },
        removeMetadata: {
          type: 'boolean',
          default: true,
        },
        useObjectStreams: {
          type: 'boolean',
          default: true,
        },
        grayscale: {
          type: 'boolean',
          default: false,
        },
      },
    },
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Compressed PDF binary',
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
      'X-Page-Count': {
        description: 'Number of pages in PDF',
        schema: { type: 'integer' },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - Invalid file or parameters',
  })
  @ApiResponse({ status: 413, description: 'File too large' })
  async compressPdf(
    @UploadedFile() file: Express.Multer.File,
    @Body() options: CompressPdfDto,
    @Res() res: Response,
  ): Promise<void> {
    if (!file) {
      throw new BadRequestException('No file provided');
    }

    const result = await this.pdfService.compressPdf(file, options);

    // Set response headers with compression info
    res.setHeader('X-Original-Size', result.originalSize.toString());
    res.setHeader('X-Compressed-Size', result.compressedSize.toString());
    res.setHeader('X-Compression-Ratio', result.compressionRatio.toString());
    res.setHeader('X-Page-Count', result.pageCount.toString());
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="compressed.pdf"',
    );

    res.send(result.buffer);
  }

  @Post('compress/batch')
  @AllowAnonymous()
  @UseInterceptors(
    FilesInterceptor('files', 10, {
      limits: { fileSize: MAX_FILE_SIZE },
      fileFilter: (req, file, callback) => {
        if (file.mimetype !== 'application/pdf') {
          callback(
            new BadRequestException('Only PDF files are allowed'),
            false,
          );
        } else {
          callback(null, true);
        }
      },
    }),
  )
  @ApiOperation({
    summary: 'Compress multiple PDFs',
    description:
      'Batch compress multiple PDF files. Returns JSON with base64 encoded results.',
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
          description: 'PDF files to compress (max 10)',
        },
        preset: {
          type: 'string',
          enum: ['screen', 'ebook', 'printer', 'prepress', 'default'],
          default: 'default',
        },
        imageCompression: {
          type: 'string',
          enum: ['none', 'low', 'medium', 'high', 'maximum'],
          default: 'medium',
        },
        removeMetadata: {
          type: 'boolean',
          default: true,
        },
      },
    },
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Array of compressed PDFs with metadata',
  })
  async compressBatch(
    @UploadedFiles() files: Express.Multer.File[],
    @Body() options: CompressPdfDto,
  ): Promise<{
    results: Array<{
      originalName: string;
      originalSize: number;
      compressedSize: number;
      compressionRatio: number;
      pageCount: number;
      data: string; // base64
    }>;
    summary: {
      totalOriginal: number;
      totalCompressed: number;
      averageRatio: number;
      totalPages: number;
    };
  }> {
    if (!files || files.length === 0) {
      throw new BadRequestException('No files provided');
    }

    const compressionResults = await this.pdfService.batchCompress(
      files,
      options,
    );

    const results = compressionResults.map((result, index) => ({
      originalName: files[index].originalname,
      originalSize: result.originalSize,
      compressedSize: result.compressedSize,
      compressionRatio: result.compressionRatio,
      pageCount: result.pageCount,
      data: result.buffer.toString('base64'),
    }));

    const totalOriginal = results.reduce((sum, r) => sum + r.originalSize, 0);
    const totalCompressed = results.reduce(
      (sum, r) => sum + r.compressedSize,
      0,
    );
    const totalPages = results.reduce((sum, r) => sum + r.pageCount, 0);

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
        totalPages,
      },
    };
  }

  @Post('info')
  @AllowAnonymous()
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_FILE_SIZE },
      fileFilter: (req, file, callback) => {
        if (file.mimetype !== 'application/pdf') {
          callback(
            new BadRequestException('Only PDF files are allowed'),
            false,
          );
        } else {
          callback(null, true);
        }
      },
    }),
  )
  @ApiOperation({ summary: 'Get PDF information' })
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
  async getPdfInfo(@UploadedFile() file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('No file provided');
    }

    return this.pdfService.getPdfInfo(file);
  }

  // ==================== PROTECTION ENDPOINTS ====================

  @Post('protect')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_FILE_SIZE },
      fileFilter: (req, file, callback) => {
        if (file.mimetype !== 'application/pdf') {
          callback(
            new BadRequestException('Only PDF files are allowed'),
            false,
          );
        } else {
          callback(null, true);
        }
      },
    }),
  )
  @ApiOperation({
    summary: 'Protect a PDF with password',
    description:
      'Add password protection and set permissions on a PDF file. The owner password is required, user password is optional.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    description: 'PDF file and protection options',
    schema: {
      type: 'object',
      required: ['file', 'ownerPassword'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'PDF file to protect (max 100MB)',
        },
        userPassword: {
          type: 'string',
          description: 'Password required to open/view the PDF',
        },
        ownerPassword: {
          type: 'string',
          description: 'Password required to edit/modify the PDF',
        },
        allowPrinting: {
          type: 'boolean',
          default: true,
          description: 'Allow printing the PDF',
        },
        allowCopying: {
          type: 'boolean',
          default: true,
          description: 'Allow copying text from the PDF',
        },
        allowModifying: {
          type: 'boolean',
          default: false,
          description: 'Allow modifying the PDF',
        },
        allowAnnotations: {
          type: 'boolean',
          default: true,
          description: 'Allow adding annotations',
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Protected PDF file',
    content: {
      'application/pdf': {
        schema: {
          type: 'string',
          format: 'binary',
        },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - Invalid file or parameters',
  })
  @ApiResponse({ status: 413, description: 'File too large' })
  @ApiResponse({ status: 429, description: 'Too many requests' })
  async protectPdf(
    @UploadedFile() file: Express.Multer.File,
    @Body() protectPdfDto: ProtectPdfDto,
    @Res() res: Response,
  ) {
    if (!file) {
      throw new BadRequestException('PDF file is required');
    }

    const protectedBuffer = await this.pdfService.protectPdf(
      file,
      protectPdfDto,
    );

    const filename = file.originalname.replace('.pdf', '-protected.pdf');

    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': protectedBuffer.length,
      'Cache-Control': 'no-cache, no-store, must-revalidate',
    });

    res.send(protectedBuffer);
  }

  @Post('unlock')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_FILE_SIZE },
      fileFilter: (req, file, callback) => {
        if (file.mimetype !== 'application/pdf') {
          callback(
            new BadRequestException('Only PDF files are allowed'),
            false,
          );
        } else {
          callback(null, true);
        }
      },
    }),
  )
  @ApiOperation({
    summary: 'Unlock a password-protected PDF',
    description:
      'Remove password protection from a PDF file. Requires the correct password.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    description: 'Protected PDF file and password',
    schema: {
      type: 'object',
      required: ['file', 'password'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'Password-protected PDF file (max 100MB)',
        },
        password: {
          type: 'string',
          description: 'Password to unlock the PDF',
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Unlocked PDF file',
    content: {
      'application/pdf': {
        schema: {
          type: 'string',
          format: 'binary',
        },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - Invalid file, password, or corrupted PDF',
  })
  @ApiResponse({ status: 413, description: 'File too large' })
  @ApiResponse({ status: 429, description: 'Too many requests' })
  async unlockPdf(
    @UploadedFile() file: Express.Multer.File,
    @Body() unlockPdfDto: UnlockPdfDto,
    @Res() res: Response,
  ) {
    if (!file) {
      throw new BadRequestException('PDF file is required');
    }

    const unlockedBuffer = await this.pdfService.unlockPdf(file, unlockPdfDto);

    const filename = file.originalname.replace('.pdf', '-unlocked.pdf');

    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': unlockedBuffer.length,
      'Cache-Control': 'no-cache, no-store, must-revalidate',
    });

    res.send(unlockedBuffer);
  }
}
