import { Module } from '@nestjs/common';
import { AudioController } from './audio.controller';
import { AudioService } from './audio.service';
import { S3Module } from '../s3/s3.module';
import { FFmpegModule } from '../ffmpeg/ffmpeg.module';

@Module({
  imports: [S3Module, FFmpegModule],
  controllers: [AudioController],
  providers: [AudioService],
  exports: [AudioService],
})
export class AudioModule {}

