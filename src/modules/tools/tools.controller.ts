import { Controller, Get, Post, Body, Param, Query, Req } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import {
  AllowAnonymous,
  OptionalAuth,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import type { Request } from 'express';
import { ToolsService } from './tools.service';
import { TrackUsageDto } from './dto/track-usage.dto';

@ApiTags('tools')
@Controller('tools')
export class ToolsController {
  constructor(private readonly toolsService: ToolsService) {}

  @Get('count')
  @AllowAnonymous()
  @ApiOperation({ summary: 'Get total count of active tools' })
  @ApiResponse({ status: 200, description: 'Total count of active tools' })
  async getToolCount() {
    return { count: await this.toolsService.getToolCount() };
  }

  @Get()
  @OptionalAuth()
  @ApiOperation({ summary: 'Get all tools' })
  @ApiResponse({ status: 200, description: 'List of all active tools' })
  async getAllTools(@Session() session?: UserSession) {
    return this.toolsService.getAllTools(session?.user?.id);
  }

  @Get('stats')
  @AllowAnonymous()
  @ApiOperation({ summary: 'Get global stats' })
  @ApiResponse({ status: 200, description: 'Global usage statistics' })
  async getGlobalStats() {
    return this.toolsService.getGlobalStats();
  }

  @Get('popular')
  @OptionalAuth()
  @ApiOperation({ summary: 'Get popular tools' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'List of popular tools' })
  async getPopularTools(
    @Query('limit') limit?: number,
    @Session() session?: UserSession,
  ) {
    return this.toolsService.getPopularTools(limit || 10, session?.user?.id);
  }

  @Get('new')
  @OptionalAuth()
  @ApiOperation({ summary: 'Get new tools (created within last 30 days)' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'List of new tools' })
  async getNewTools(
    @Query('limit') limit?: number,
    @Session() session?: UserSession,
  ) {
    return this.toolsService.getNewTools(limit || 10, session?.user?.id);
  }

  @Get('category/:category')
  @OptionalAuth()
  @ApiOperation({ summary: 'Get tools by category' })
  @ApiParam({
    name: 'category',
    description: 'Tool category (image, pdf, text, dev)',
  })
  @ApiResponse({ status: 200, description: 'List of tools in the category' })
  async getToolsByCategory(
    @Param('category') category: string,
    @Session() session?: UserSession,
  ) {
    return this.toolsService.getToolsByCategory(category, session?.user?.id);
  }

  @Get(':slug')
  @OptionalAuth()
  @ApiOperation({ summary: 'Get tool by slug' })
  @ApiParam({ name: 'slug', description: 'Tool slug (e.g., image-compressor)' })
  @ApiResponse({ status: 200, description: 'Tool details with stats' })
  async getToolBySlug(
    @Param('slug') slug: string,
    @Session() session?: UserSession,
  ) {
    return this.toolsService.getToolBySlug(slug, session?.user?.id);
  }

  @Get(':slug/stats')
  @AllowAnonymous()
  @ApiOperation({ summary: 'Get tool stats' })
  @ApiParam({ name: 'slug', description: 'Tool slug' })
  @ApiResponse({ status: 200, description: 'Tool usage statistics' })
  async getToolStats(@Param('slug') slug: string) {
    return this.toolsService.getToolStats(slug);
  }

  @Post('track')
  @OptionalAuth()
  @ApiOperation({
    summary: 'Track tool usage',
    description:
      'Track tool usage. Authentication is optional - if authenticated, user ID will be automatically included.',
  })
  @ApiResponse({ status: 201, description: 'Usage tracked successfully' })
  @ApiResponse({
    status: 200,
    description:
      'Usage tracked successfully (works for both authenticated and anonymous users)',
  })
  async trackUsage(
    @Body() dto: TrackUsageDto,
    @Req() req: Request,
    @Session() session?: UserSession,
  ) {
    // Extract IP and user agent if not provided
    if (!dto.ipAddress) {
      dto.ipAddress =
        (req.headers['x-forwarded-for'] as string)?.split(',')[0] ||
        req.ip ||
        'unknown';
    }
    if (!dto.userAgent) {
      dto.userAgent = req.headers['user-agent'] || 'unknown';
    }

    // Use userId from session if authenticated, otherwise use the one from DTO (if provided)
    if (!dto.userId && session?.user?.id) {
      dto.userId = session.user.id;
    }

    return this.toolsService.trackUsage(dto);
  }
}
