import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class FavoritesService {
  constructor(private prisma: PrismaService) {}

  /**
   * Get user's favorite tools
   */
  async getUserFavorites(userId: string) {
    const favorites = await this.prisma.favorite.findMany({
      where: { userId },
      include: {
        tool: {
          include: {
            categories: true,
            _count: {
              select: { usages: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return favorites.map((f) => f.tool);
  }

  /**
   * Add a tool to favorites
   */
  async addFavorite(userId: string, toolSlug: string) {
    // Find the tool (should exist from seed data)
    const tool = await this.prisma.tool.findUnique({
      where: { slug: toolSlug },
    });

    if (!tool) {
      // Tool not found - tools should be seeded from frontend/lib/tools.ts
      throw new NotFoundException(
        `Tool not found: ${toolSlug}. Run 'npm run generate-seed' then 'npm run db:seed' to sync tools.`,
      );
    }

    // Check if already favorited
    const existing = await this.prisma.favorite.findUnique({
      where: {
        userId_toolId: {
          userId,
          toolId: tool.id,
        },
      },
    });

    if (existing) {
      throw new ConflictException('Tool is already in favorites');
    }

    return this.prisma.favorite.create({
      data: {
        userId,
        toolId: tool.id,
      },
      include: {
        tool: {
          include: {
            categories: true,
            _count: {
              select: { usages: true },
            },
          },
        },
      },
    });
  }

  /**
   * Remove a tool from favorites
   */
  async removeFavorite(userId: string, toolSlug: string) {
    const tool = await this.prisma.tool.findUnique({
      where: { slug: toolSlug },
    });

    if (!tool) {
      throw new NotFoundException('Tool not found');
    }

    const favorite = await this.prisma.favorite.findUnique({
      where: {
        userId_toolId: {
          userId,
          toolId: tool.id,
        },
      },
    });

    if (!favorite) {
      throw new NotFoundException('Favorite not found');
    }

    await this.prisma.favorite.delete({
      where: { id: favorite.id },
    });

    return { success: true };
  }

  /**
   * Check if a tool is favorited by user
   */
  async isFavorited(userId: string, toolSlug: string): Promise<boolean> {
    const tool = await this.prisma.tool.findUnique({
      where: { slug: toolSlug },
    });

    if (!tool) {
      return false;
    }

    const favorite = await this.prisma.favorite.findUnique({
      where: {
        userId_toolId: {
          userId,
          toolId: tool.id,
        },
      },
    });

    return !!favorite;
  }

  /**
   * Toggle favorite status
   */
  async toggleFavorite(userId: string, toolSlug: string) {
    const isFav = await this.isFavorited(userId, toolSlug);

    if (isFav) {
      await this.removeFavorite(userId, toolSlug);
      return { favorited: false };
    } else {
      await this.addFavorite(userId, toolSlug);
      return { favorited: true };
    }
  }
}
