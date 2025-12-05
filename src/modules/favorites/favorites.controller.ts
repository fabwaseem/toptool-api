import { Controller, Get, Post, Delete, Param } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { FavoritesService } from './favorites.service';

@ApiTags('favorites')
@ApiBearerAuth()
@Controller('favorites')
export class FavoritesController {
  constructor(private readonly favoritesService: FavoritesService) {}

  @Get()
  @ApiOperation({ summary: 'Get user favorites' })
  @ApiResponse({ status: 200, description: 'List of user favorite tools' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async getUserFavorites(@Session() session: UserSession) {
    return this.favoritesService.getUserFavorites(session.user.id);
  }

  @Get(':slug/check')
  @ApiOperation({ summary: 'Check if tool is favorited' })
  @ApiParam({ name: 'slug', description: 'Tool slug' })
  @ApiResponse({ status: 200, description: 'Favorite status' })
  async checkFavorite(
    @Session() session: UserSession,
    @Param('slug') slug: string,
  ) {
    const favorited = await this.favoritesService.isFavorited(
      session.user.id,
      slug,
    );
    return { favorited };
  }

  @Post(':slug')
  @ApiOperation({ summary: 'Add tool to favorites' })
  @ApiParam({ name: 'slug', description: 'Tool slug' })
  @ApiResponse({ status: 201, description: 'Tool added to favorites' })
  @ApiResponse({ status: 409, description: 'Tool already in favorites' })
  async addFavorite(
    @Session() session: UserSession,
    @Param('slug') slug: string,
  ) {
    return this.favoritesService.addFavorite(session.user.id, slug);
  }

  @Delete(':slug')
  @ApiOperation({ summary: 'Remove tool from favorites' })
  @ApiParam({ name: 'slug', description: 'Tool slug' })
  @ApiResponse({ status: 200, description: 'Tool removed from favorites' })
  @ApiResponse({ status: 404, description: 'Favorite not found' })
  async removeFavorite(
    @Session() session: UserSession,
    @Param('slug') slug: string,
  ) {
    return this.favoritesService.removeFavorite(session.user.id, slug);
  }

  @Post(':slug/toggle')
  @ApiOperation({ summary: 'Toggle favorite status' })
  @ApiParam({ name: 'slug', description: 'Tool slug' })
  @ApiResponse({ status: 200, description: 'Favorite status toggled' })
  async toggleFavorite(
    @Session() session: UserSession,
    @Param('slug') slug: string,
  ) {
    return this.favoritesService.toggleFavorite(session.user.id, slug);
  }
}
