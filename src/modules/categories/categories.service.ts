import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class CategoriesService {
  constructor(private prisma: PrismaService) {}

  /**
   * Get all categories with tool counts
   */
  async getAllCategories() {
    const categories = await this.prisma.category.findMany({
      include: {
        _count: {
          select: {
            tools: {
              where: {
                isActive: true,
              },
            },
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    return categories.map((category) => ({
      ...category,
      toolCount: category._count.tools,
      _count: undefined,
    }));
  }

  /**
   * Get a single category by slug with tool count
   */
  async getCategoryBySlug(slug: string) {
    const category = await this.prisma.category.findUnique({
      where: { slug },
      include: {
        _count: {
          select: {
            tools: {
              where: {
                isActive: true,
              },
            },
          },
        },
      },
    });

    if (!category) {
      return null;
    }

    return {
      ...category,
      toolCount: category._count.tools,
      _count: undefined,
    };
  }

  /**
   * Get popular categories (based on total tool usage in category)
   */
  async getPopularCategories(limit = 10) {
    const categories = await this.prisma.category.findMany({
      include: {
        tools: {
          include: {
            _count: {
              select: { usages: true },
            },
          },
        },
      },
    });

    // Calculate total usage count for each category
    const categoriesWithUsage = categories.map((category) => {
      const totalUsages = category.tools.reduce(
        (sum, tool) => sum + tool._count.usages,
        0,
      );
      return {
        ...category,
        totalUsages,
      };
    });

    // Sort by total usage and return top N
    return categoriesWithUsage
      .sort((a, b) => b.totalUsages - a.totalUsages)
      .slice(0, limit)
      .map(({ totalUsages, ...category }) => category);
  }
}
