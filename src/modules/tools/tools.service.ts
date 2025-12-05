import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { TrackUsageDto } from './dto/track-usage.dto';

@Injectable()
export class ToolsService {
  constructor(private prisma: PrismaService) {}

  /**
   * Get total count of active tools
   */
  async getToolCount() {
    return this.prisma.tool.count({
      where: { isActive: true },
    });
  }

  /**
   * Helper method to enrich tools with isPopular, isNew, and isFavorite flags
   */
  private async enrichToolsWithFlags(tools: any[], userId?: string) {
    if (tools.length === 0) return tools;

    // Get popular tools (top 10% or top 20, whichever is larger)
    const allTools = await this.prisma.tool.findMany({
      where: { isActive: true },
      include: {
        _count: {
          select: { usages: true },
        },
      },
    });

    const sortedByUsage = allTools.sort(
      (a, b) => b._count.usages - a._count.usages,
    );
    const popularThreshold = Math.max(Math.floor(allTools.length * 0.1), 20);
    const popularToolIds = new Set(
      sortedByUsage.slice(0, popularThreshold).map((t) => t.id),
    );

    // Check if tool is new (created within last 30 days)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    // Get user's favorite tool IDs if userId is provided
    let favoriteToolIds = new Set<string>();
    if (userId) {
      const favorites = await this.prisma.favorite.findMany({
        where: { userId },
        select: { toolId: true },
      });
      favoriteToolIds = new Set(favorites.map((f) => f.toolId));
    }

    return tools.map((tool) => ({
      ...tool,
      isPopular: popularToolIds.has(tool.id),
      isNew: tool.createdAt >= thirtyDaysAgo,
      isFavorite: userId ? favoriteToolIds.has(tool.id) : false,
    }));
  }

  /**
   * Get all tools with their categories
   */
  async getAllTools(userId?: string) {
    const tools = await this.prisma.tool.findMany({
      where: { isActive: true },
      include: {
        categories: true,
        _count: {
          select: { usages: true },
        },
      },
      orderBy: { name: 'asc' },
    });

    return this.enrichToolsWithFlags(tools, userId);
  }

  /**
   * Get a single tool by slug
   */
  async getToolBySlug(slug: string, userId?: string) {
    const tool = await this.prisma.tool.findUnique({
      where: { slug },
      include: {
        categories: true,
        seo: true,
        _count: {
          select: { usages: true },
        },
      },
    });

    if (!tool) {
      return null;
    }

    const enriched = await this.enrichToolsWithFlags([tool], userId);
    return enriched[0];
  }

  /**
   * Get tools by category slug
   */
  async getToolsByCategory(categorySlug: string, userId?: string) {
    const tools = await this.prisma.tool.findMany({
      where: {
        isActive: true,
        categories: {
          some: {
            slug: categorySlug,
          },
        },
      },
      include: {
        categories: true,
        _count: {
          select: { usages: true },
        },
      },
      orderBy: { name: 'asc' },
    });

    return this.enrichToolsWithFlags(tools, userId);
  }

  /**
   * Track tool usage
   */
  async trackUsage(dto: TrackUsageDto) {
    // Find the tool (should exist from seed data)
    const tool = await this.prisma.tool.findUnique({
      where: { slug: dto.toolSlug },
    });

    if (!tool) {
      // Tool not found - log warning but don't create
      // Tools should be seeded from frontend/lib/tools.ts using 'npm run generate-seed'
      console.warn(`⚠️  Tool not found: ${dto.toolSlug}.`);
      return { success: false, error: 'Tool not found' };
    }

    // Create usage record
    await this.prisma.toolUsage.create({
      data: {
        toolId: tool.id,
        userId: dto.userId || null,
        ipAddress: dto.ipAddress || null,
        userAgent: dto.userAgent || null,
        metadata: dto.metadata as object | undefined,
      },
    });

    return { success: true };
  }

  /**
   * Get popular tools (based on usage count)
   */
  async getPopularTools(limit = 10, userId?: string) {
    const tools = await this.prisma.tool.findMany({
      where: { isActive: true },
      include: {
        categories: true,
        _count: {
          select: { usages: true },
        },
      },
    });

    // Sort by usage count and return top N
    const sortedTools = tools
      .sort((a, b) => b._count.usages - a._count.usages)
      .slice(0, limit);

    return this.enrichToolsWithFlags(sortedTools, userId);
  }

  /**
   * Get new tools (recently created, within last 30 days)
   */
  async getNewTools(limit = 10, userId?: string) {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const tools = await this.prisma.tool.findMany({
      where: {
        isActive: true,
        createdAt: {
          gte: thirtyDaysAgo,
        },
      },
      include: {
        categories: true,
        _count: {
          select: { usages: true },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
      take: limit,
    });

    return this.enrichToolsWithFlags(tools, userId);
  }

  /**
   * Get tool stats (calculated from usage records)
   */
  async getToolStats(slug: string) {
    const tool = await this.prisma.tool.findUnique({
      where: { slug },
    });

    if (!tool) {
      return null;
    }

    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const oneMonthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [totalUsages, dailyUsages, weeklyUsages, monthlyUsages, lastUsage] =
      await Promise.all([
        this.prisma.toolUsage.count({
          where: { toolId: tool.id },
        }),
        this.prisma.toolUsage.count({
          where: {
            toolId: tool.id,
            createdAt: { gte: oneDayAgo },
          },
        }),
        this.prisma.toolUsage.count({
          where: {
            toolId: tool.id,
            createdAt: { gte: oneWeekAgo },
          },
        }),
        this.prisma.toolUsage.count({
          where: {
            toolId: tool.id,
            createdAt: { gte: oneMonthAgo },
          },
        }),
        this.prisma.toolUsage.findFirst({
          where: { toolId: tool.id },
          orderBy: { createdAt: 'desc' },
          select: { createdAt: true },
        }),
      ]);

    return {
      totalUsages,
      dailyUsages,
      weeklyUsages,
      monthlyUsages,
      lastUsedAt: lastUsage?.createdAt || null,
    };
  }

  /**
   * Get global stats
   */
  async getGlobalStats() {
    const [totalUsages, totalTools, recentUsages] = await Promise.all([
      this.prisma.toolUsage.count(),
      this.prisma.tool.count({ where: { isActive: true } }),
      this.prisma.toolUsage.count({
        where: {
          createdAt: {
            gte: new Date(Date.now() - 24 * 60 * 60 * 1000), // Last 24 hours
          },
        },
      }),
    ]);

    return {
      totalUsages,
      totalTools,
      usagesLast24Hours: recentUsages,
    };
  }
}
