import { Module, OnModuleInit } from '@nestjs/common';
import { FFmpegService } from './ffmpeg.service';

@Module({
  providers: [FFmpegService],
  exports: [FFmpegService],
})
export class FFmpegModule implements OnModuleInit {
  constructor(private readonly ffmpegService: FFmpegService) {}

  async onModuleInit() {
    await this.ffmpegService.initialize();
  }
}

