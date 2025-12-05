import { Injectable, BadRequestException } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { PDFDocument } from 'pdf-lib';
import { ProtectPdfDto } from './dto/protect-pdf.dto';
import { UnlockPdfDto } from './dto/unlock-pdf.dto';
import {
  CompressPdfDto,
  PdfCompressionPreset,
  ImageCompressionLevel,
} from './dto/compress-pdf.dto';

// Muhammara is a native module without proper TypeScript types
// eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-unsafe-assignment
const muhammara = require('muhammara');

// Type definitions for muhammara
interface MuhammaraReader {
  getPagesCount(): number;
}

interface MuhammaraWriter {
  appendPDFPagesFromPDF(path: string, options?: { password?: string }): void;
  end(): void;
}

interface MuhammaraModule {
  createReader(path: string, options?: { password?: string }): MuhammaraReader;
  createWriter(
    path: string,
    options?: {
      userPassword?: string;
      ownerPassword?: string;
      userProtectionFlag?: number;
    },
  ): MuhammaraWriter;
}

const pdf = muhammara as MuhammaraModule;

interface CompressionResult {
  buffer: Buffer;
  originalSize: number;
  compressedSize: number;
  compressionRatio: number;
  pageCount: number;
}

@Injectable()
export class PdfService {
  private readonly presetSettings: Record<
    PdfCompressionPreset,
    { quality: number; maxDpi: number }
  > = {
    [PdfCompressionPreset.SCREEN]: { quality: 40, maxDpi: 72 },
    [PdfCompressionPreset.EBOOK]: { quality: 60, maxDpi: 150 },
    [PdfCompressionPreset.PRINTER]: { quality: 75, maxDpi: 300 },
    [PdfCompressionPreset.PREPRESS]: { quality: 90, maxDpi: 300 },
    [PdfCompressionPreset.DEFAULT]: { quality: 70, maxDpi: 150 },
  };

  private readonly imageCompressionQuality: Record<ImageCompressionLevel, number> =
    {
      [ImageCompressionLevel.NONE]: 100,
      [ImageCompressionLevel.LOW]: 90,
      [ImageCompressionLevel.MEDIUM]: 70,
      [ImageCompressionLevel.HIGH]: 50,
      [ImageCompressionLevel.MAXIMUM]: 30,
    };

  /**
   * Compress a PDF file
   */
  async compressPdf(
    file: Express.Multer.File,
    options: CompressPdfDto,
  ): Promise<CompressionResult> {
    if (!file || !file.buffer) {
      throw new BadRequestException('No file provided');
    }

    const originalSize = file.buffer.length;

    try {
      const pdfDoc = await PDFDocument.load(file.buffer, {
        ignoreEncryption: true,
      });

      // Get settings based on preset or custom options
      const presetConfig =
        this.presetSettings[options.preset || PdfCompressionPreset.DEFAULT];
      const imageQuality =
        options.imageQuality ??
        (options.imageCompression
          ? this.imageCompressionQuality[options.imageCompression]
          : presetConfig.quality);

      // Remove metadata if requested
      if (options.removeMetadata !== false) {
        pdfDoc.setTitle('');
        pdfDoc.setAuthor('');
        pdfDoc.setSubject('');
        pdfDoc.setKeywords([]);
        pdfDoc.setProducer('');
        pdfDoc.setCreator('');
      }

      // Save with optimization options
      const compressedBytes = await pdfDoc.save({
        useObjectStreams: options.useObjectStreams !== false,
        addDefaultPage: false,
      });

      const compressedBuffer = Buffer.from(compressedBytes);

      return {
        buffer: compressedBuffer,
        originalSize,
        compressedSize: compressedBuffer.length,
        compressionRatio: Math.round(
          ((originalSize - compressedBuffer.length) / originalSize) * 100,
        ),
        pageCount: pdfDoc.getPageCount(),
      };
    } catch (error) {
      console.error('PDF compression error:', error);
      throw new BadRequestException(
        `Failed to compress PDF: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }
  }

  /**
   * Get PDF information
   */
  async getPdfInfo(file: Express.Multer.File): Promise<{
    pageCount: number;
    size: number;
    metadata: {
      title?: string;
      author?: string;
      subject?: string;
      creator?: string;
    };
  }> {
    const pdfDoc = await PDFDocument.load(file.buffer, {
      ignoreEncryption: true,
    });

    return {
      pageCount: pdfDoc.getPageCount(),
      size: file.buffer.length,
      metadata: {
        title: pdfDoc.getTitle() || undefined,
        author: pdfDoc.getAuthor() || undefined,
        subject: pdfDoc.getSubject() || undefined,
        creator: pdfDoc.getCreator() || undefined,
      },
    };
  }

  /**
   * Batch compress multiple PDFs
   */
  async batchCompress(
    files: Express.Multer.File[],
    options: CompressPdfDto,
  ): Promise<CompressionResult[]> {
    const results: CompressionResult[] = [];

    for (const file of files) {
      try {
        const result = await this.compressPdf(file, options);
        results.push(result);
      } catch (error) {
        console.error(`Failed to compress ${file.originalname}:`, error);
      }
    }

    return results;
  }

  /**
   * Add password protection to a PDF file
   */
  protectPdf(
    file: Express.Multer.File,
    options: ProtectPdfDto,
  ): Promise<Buffer> {
    const tempDir = os.tmpdir();
    const inputPath = path.join(tempDir, `input-${Date.now()}.pdf`);
    const outputPath = path.join(tempDir, `output-${Date.now()}.pdf`);

    return new Promise((resolve, reject) => {
      try {
        // Write uploaded file to temp location
        fs.writeFileSync(inputPath, file.buffer);

        // Calculate permissions flag for PDF encryption
        // PDF 1.4+ permissions (32-bit value)
        let permissions = 0xfffffffc; // Base permissions (bits 1 & 2 must be 0)

        if (!options.allowPrinting) {
          permissions &= ~4; // Clear bit 3 - no printing
          permissions &= ~2048; // Clear bit 12 - no high-quality printing
        }
        if (!options.allowModifying) {
          permissions &= ~8; // Clear bit 4 - no modifications
          permissions &= ~1024; // Clear bit 11 - no assembling
        }
        if (!options.allowCopying) {
          permissions &= ~16; // Clear bit 5 - no copying
          permissions &= ~512; // Clear bit 10 - no accessibility extraction
        }
        if (!options.allowAnnotations) {
          permissions &= ~32; // Clear bit 6 - no annotations
          permissions &= ~256; // Clear bit 9 - no form filling
        }

        // Read the source PDF to verify it's valid
        const reader = pdf.createReader(inputPath);
        const pagesCount = reader.getPagesCount();

        if (pagesCount === 0) {
          throw new BadRequestException('PDF appears to be empty');
        }

        // Determine the user password
        const userPassword = options.userPassword || '';
        const ownerPassword = options.ownerPassword;

        // Create a NEW PDF with encryption enabled
        const writer = pdf.createWriter(outputPath, {
          userPassword: userPassword,
          ownerPassword: ownerPassword,
          userProtectionFlag: permissions,
        });

        // Copy all pages from the original PDF to the new encrypted PDF
        writer.appendPDFPagesFromPDF(inputPath);
        writer.end();

        // Read the protected file
        const protectedBuffer = fs.readFileSync(outputPath);

        // Cleanup temp files
        this.cleanupFile(inputPath);
        this.cleanupFile(outputPath);

        resolve(protectedBuffer);
      } catch (error) {
        // Cleanup temp files
        this.cleanupFile(inputPath);
        this.cleanupFile(outputPath);

        const errorMessage =
          error instanceof Error ? error.message : 'Unknown error';
        reject(
          new BadRequestException(`Failed to protect PDF: ${errorMessage}`),
        );
      }
    });
  }

  /**
   * Remove password protection from a PDF file
   */
  unlockPdf(file: Express.Multer.File, options: UnlockPdfDto): Promise<Buffer> {
    const tempDir = os.tmpdir();
    const inputPath = path.join(tempDir, `input-${Date.now()}.pdf`);
    const outputPath = path.join(tempDir, `output-${Date.now()}.pdf`);

    return new Promise((resolve, reject) => {
      try {
        // Write uploaded file to temp location
        fs.writeFileSync(inputPath, file.buffer);

        // Try to read with password
        const reader = pdf.createReader(inputPath, {
          password: options.password,
        });

        // Verify we can read the PDF
        const pagesCount = reader.getPagesCount();
        if (pagesCount === 0) {
          throw new BadRequestException('PDF appears to be empty or corrupted');
        }

        // Create a new unprotected PDF (no encryption options = no password)
        const writer = pdf.createWriter(outputPath);

        // Copy all pages without encryption
        writer.appendPDFPagesFromPDF(inputPath, {
          password: options.password,
        });

        writer.end();

        // Read the unlocked file
        const unlockedBuffer = fs.readFileSync(outputPath);

        // Cleanup temp files
        this.cleanupFile(inputPath);
        this.cleanupFile(outputPath);

        resolve(unlockedBuffer);
      } catch (error) {
        // Cleanup temp files
        this.cleanupFile(inputPath);
        this.cleanupFile(outputPath);

        const errorMessage =
          error instanceof Error ? error.message : 'Unknown error';

        if (
          errorMessage.includes('password') ||
          errorMessage.includes('decrypt') ||
          errorMessage.includes('encrypted')
        ) {
          reject(
            new BadRequestException(
              'Incorrect password or unable to decrypt PDF',
            ),
          );
        } else {
          reject(
            new BadRequestException(`Failed to unlock PDF: ${errorMessage}`),
          );
        }
      }
    });
  }

  /**
   * Helper to safely delete temp files
   */
  private cleanupFile(filePath: string): void {
    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch {
      // Ignore cleanup errors
    }
  }
}
