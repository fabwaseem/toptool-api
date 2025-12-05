import { Injectable, BadRequestException } from '@nestjs/common';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  GetObjectCommandOutput,
  HeadObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { v4 as uuidv4 } from 'uuid';

export interface UploadFileOptions {
  file: Buffer;
  filename: string;
  contentType: string;
  folder?: string;
}

export interface PresignedUrlOptions {
  filename: string;
  contentType: string;
  folder?: string;
  expiresIn?: number; // seconds, default 3600 (1 hour)
}

@Injectable()
export class S3Service {
  private readonly s3Client: S3Client;
  private readonly bucketName: string;
  private readonly region: string;

  constructor() {
    this.bucketName = process.env.AWS_S3_BUCKET_NAME || '';
    this.region = process.env.AWS_REGION || 'us-east-1';

    if (!this.bucketName) {
      console.warn('AWS_S3_BUCKET_NAME not set. S3 operations will fail.');
    }

    this.s3Client = new S3Client({
      region: this.region,
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
      },
    });
  }

  /**
   * Generate a presigned URL for uploading a file
   */
  async generatePresignedUploadUrl(
    options: PresignedUrlOptions,
  ): Promise<{ url: string; key: string }> {
    if (!this.bucketName) {
      throw new BadRequestException('S3 bucket not configured');
    }

    const key = this.generateKey(options.filename, options.folder);
    const expiresIn = options.expiresIn || 3600; // 1 hour default

    const command = new PutObjectCommand({
      Bucket: this.bucketName,
      Key: key,
      ContentType: options.contentType,
    });

    const url = await getSignedUrl(this.s3Client, command, { expiresIn });

    return { url, key };
  }

  /**
   * Generate a presigned URL for downloading a file
   */
  async generatePresignedDownloadUrl(
    key: string,
    expiresIn: number = 3600,
  ): Promise<string> {
    if (!this.bucketName) {
      throw new BadRequestException('S3 bucket not configured');
    }

    const command = new GetObjectCommand({
      Bucket: this.bucketName,
      Key: key,
    });

    return await getSignedUrl(this.s3Client, command, { expiresIn });
  }

  /**
   * Upload a file directly to S3
   */
  async uploadFile(
    options: UploadFileOptions,
  ): Promise<{ key: string; url: string }> {
    if (!this.bucketName) {
      throw new BadRequestException('S3 bucket not configured');
    }

    const key = this.generateKey(options.filename, options.folder);

    const command = new PutObjectCommand({
      Bucket: this.bucketName,
      Key: key,
      Body: options.file,
      ContentType: options.contentType,
    });

    await this.s3Client.send(command);

    // Generate a presigned URL for the uploaded file
    const url = await this.generatePresignedDownloadUrl(key);

    return { key, url };
  }

  /**
   * Get a file from S3
   */
  async getFile(key: string): Promise<GetObjectCommandOutput> {
    if (!this.bucketName) {
      throw new BadRequestException('S3 bucket not configured');
    }

    const command = new GetObjectCommand({
      Bucket: this.bucketName,
      Key: key,
    });

    return await this.s3Client.send(command);
  }

  /**
   * Get file metadata from S3 (for Range requests)
   * Uses HeadObjectCommand which only retrieves metadata without downloading the file body
   */
  async getFileMetadata(key: string): Promise<{
    contentLength: number;
    contentType?: string;
    lastModified?: Date;
  }> {
    if (!this.bucketName) {
      throw new BadRequestException('S3 bucket not configured');
    }

    const command = new HeadObjectCommand({
      Bucket: this.bucketName,
      Key: key,
    });

    const response = await this.s3Client.send(command);

    return {
      contentLength: response.ContentLength || 0,
      contentType: response.ContentType,
      lastModified: response.LastModified,
    };
  }

  /**
   * Get a file from S3 with range support for resume capability
   */
  async getFileWithRange(
    key: string,
    range?: string,
  ): Promise<{
    stream: NodeJS.ReadableStream;
    contentLength: number;
    contentType?: string;
    rangeStart?: number;
    rangeEnd?: number;
  }> {
    if (!this.bucketName) {
      throw new BadRequestException('S3 bucket not configured');
    }

    const command = new GetObjectCommand({
      Bucket: this.bucketName,
      Key: key,
      Range: range,
    });

    const response = await this.s3Client.send(command);

    if (!response.Body) {
      throw new BadRequestException('File not found or empty');
    }

    // Parse range if provided
    let rangeStart: number | undefined;
    let rangeEnd: number | undefined;
    if (range) {
      const rangeMatch = range.match(/bytes=(\d+)-(\d*)/);
      if (rangeMatch) {
        rangeStart = parseInt(rangeMatch[1], 10);
        rangeEnd = rangeMatch[2] ? parseInt(rangeMatch[2], 10) : undefined;
      }
    }

    return {
      stream: response.Body as NodeJS.ReadableStream,
      contentLength: response.ContentLength || 0,
      contentType: response.ContentType,
      rangeStart,
      rangeEnd,
    };
  }

  /**
   * Delete a file from S3
   */
  async deleteFile(key: string): Promise<void> {
    if (!this.bucketName) {
      throw new BadRequestException('S3 bucket not configured');
    }

    const command = new DeleteObjectCommand({
      Bucket: this.bucketName,
      Key: key,
    });

    await this.s3Client.send(command);
  }

  /**
   * Generate a unique key for the file
   */
  private generateKey(filename: string, folder?: string): string {
    const timestamp = Date.now();
    const uuid = uuidv4();
    const sanitizedFilename = filename.replace(/[^a-zA-Z0-9.-]/g, '_');
    const key = folder
      ? `${folder}/${timestamp}-${uuid}-${sanitizedFilename}`
      : `${timestamp}-${uuid}-${sanitizedFilename}`;
    return key;
  }

  /**
   * Check if S3 is properly configured
   */
  isConfigured(): boolean {
    return !!(
      this.bucketName &&
      process.env.AWS_ACCESS_KEY_ID &&
      process.env.AWS_SECRET_ACCESS_KEY
    );
  }
}
