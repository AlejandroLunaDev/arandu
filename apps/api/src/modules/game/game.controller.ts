import type {
  Caixa,
  League,
  Season,
  Shop,
  ShopItemId,
  ShopPurchase,
  Summary,
  Wardrobe,
  WardrobeUpdate,
} from '@arandu/contracts';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { z } from 'zod';
import { UserId } from '../auth/user-id.decorator.js';
import { LEAGUES, LEVELS, SHOP_ITEMS } from './game.logic.js';
import { GameRepository } from './game.repository.js';
import { ProgressRepository } from '../progress/progress.repository.js';
import { ProgressService } from '../progress/progress.service.js';
import { id, param } from '../../core/http/params.js';
import {
  caixaNotFound,
  levelNotFound,
  shopItemNotFound,
} from './game.errors.js';

const level = z.coerce.number().int().min(1).max(LEVELS);
const shopItem = z.enum(['promotion', ...SHOP_ITEMS.map((i) => i.id)] as [
  ShopItemId,
  ...ShopItemId[],
]);
const wardrobeUpdate = z
  .object({
    wearing: z
      .enum(LEAGUES.map((l) => l.id) as [string, ...string[]])
      .nullable()
      .optional(),
    // Others see it in the league: letters, digits, spaces and . _ - only.
    nickname: z
      .string()
      .trim()
      .min(2)
      .max(20)
      .regex(/^[\p{L}\p{N} ._-]+$/u)
      .nullable()
      .optional(),
  })
  .strict();

@Controller('me')
export class GameController {
  constructor(
    private readonly game: GameRepository,
    private readonly progress: ProgressService,
    private readonly progressRepository: ProgressRepository,
  ) {}

  /** The profile: finished experiences (books), careers' first-semester progress, achievements and the caixas collection. */
  @SkipThrottle({ burst: true, daily: true })
  @Get('summary')
  async summary(@UserId() userId: string): Promise<Summary> {
    const [experiences, careers, achievements, caixas] = await Promise.all([
      this.progressRepository.experiences(userId),
      this.progressRepository.careers(userId),
      this.progress.achievements(userId),
      this.game.caixas(userId),
    ]);
    return { experiences, careers, achievements, caixas };
  }

  /** L1: the person's room this round (joined on the first read); reading it settles every finished round. */
  @SkipThrottle({ burst: true, daily: true })
  @Get('league')
  league(@UserId() userId: string): Promise<League> {
    return this.game.league(userId);
  }

  /** L7, or the demotion, was shown. */
  @Post('league/promotion/seen')
  @HttpCode(204)
  promotionSeen(@UserId() userId: string): Promise<void> {
    return this.game.promotionSeen(userId);
  }

  /** L3. */
  @SkipThrottle({ burst: true, daily: true })
  @Get('season')
  season(@UserId() userId: string): Promise<Season> {
    return this.game.season(userId);
  }

  @Post('season/levels/:level/claim')
  @HttpCode(200)
  claim(
    @UserId() userId: string,
    @Param('level', param(level, levelNotFound)) levelNumber: number,
  ): Promise<Season> {
    return this.game.claim(userId, levelNumber);
  }

  /** L4: earned by studying, or bought in the shop with the currency (never with money). */
  @SkipThrottle({ burst: true, daily: true })
  @Get('caixas')
  caixas(@UserId() userId: string): Promise<Caixa[]> {
    return this.game.caixas(userId);
  }

  @Post('caixas/:id/open')
  @HttpCode(200)
  open(
    @UserId() userId: string,
    @Param('id', param(id, caixaNotFound)) caixaId: number,
  ): Promise<Caixa> {
    return this.game.open(userId, caixaId);
  }

  /** The shop (#153): items for the currency, a page marker for peixinhos, and the week's promotion. */
  @SkipThrottle({ burst: true, daily: true })
  @Get('shop')
  shop(@UserId() userId: string): Promise<Shop> {
    return this.game.shop(userId);
  }

  @Post('shop/:item')
  @HttpCode(200)
  buy(
    @UserId() userId: string,
    @Param('item', param(shopItem, shopItemNotFound))
    item: ShopItemId,
  ): Promise<ShopPurchase> {
    return this.game.buy(userId, item);
  }

  /** L6. */
  @SkipThrottle({ burst: true, daily: true })
  @Get('wardrobe')
  wardrobe(@UserId() userId: string): Promise<Wardrobe> {
    return this.game.wardrobe(userId);
  }

  @Put('wardrobe')
  updateWardrobe(
    @UserId() userId: string,
    @Body({ schema: wardrobeUpdate }) body: WardrobeUpdate,
  ): Promise<Wardrobe> {
    return this.game.updateWardrobe(userId, body);
  }
}
