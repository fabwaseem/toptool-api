import { Module } from '@nestjs/common';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { AuthModule } from '@thallesp/nestjs-better-auth';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { PdfModule } from './modules/pdf/pdf.module';
import { ImageModule } from './modules/image/image.module';
import { ToolsModule } from './modules/tools/tools.module';
import { CategoriesModule } from './modules/categories/categories.module';
import { FavoritesModule } from './modules/favorites/favorites.module';
import { NetworkModule } from './modules/network/network.module';
import { AudioModule } from './modules/audio/audio.module';
import { FFmpegModule } from './modules/ffmpeg/ffmpeg.module';
import { S3Module } from './modules/s3/s3.module';
import { auth } from './auth/auth';

@Module({
  imports: [
    // Rate limiting - 100 requests per minute per IP
    ThrottlerModule.forRoot([
      {
        name: 'short',
        ttl: 1000, // 1 second
        limit: 10, // 10 requests per second
      },
      {
        name: 'medium',
        ttl: 60000, // 1 minute
        limit: 100, // 100 requests per minute
      },
      {
        name: 'long',
        ttl: 3600000, // 1 hour
        limit: 1000, // 1000 requests per hour
      },
    ]),
    // Better Auth integration
    AuthModule.forRoot({ auth }),
    // Database
    PrismaModule,
    // Feature modules
    PdfModule,
    ImageModule,
    ToolsModule,
    CategoriesModule,
    FavoritesModule,
    NetworkModule,
    AudioModule,
    FFmpegModule,
    S3Module,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // Apply rate limiting globally
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
