import type { Avatar, AvatarUpdate, CatAvatar } from '@arandu/contracts';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Logger,
  Put,
} from '@nestjs/common';
import { z } from 'zod';
import { UserId } from '../auth/user-id.decorator.js';
import { AccountRepository } from './account.repository.js';

// Every cat a person can be; `satisfies` keeps it the same set as CatAvatar, and the migration's list matches it.
const CATS = {
  apontador: true,
  'atlas-aberto': true,
  'biblioteca-viva': true,
  'borracha-fiel': true,
  'caderno-azul': true,
  'cafe-e-livros': true,
  'clipe-dourado': true,
  'coruja-noturna': true,
  'dever-de-casa': true,
  'estojo-cheio': true,
  eureka: true,
  fichamento: true,
  'folha-pautada': true,
  'giz-de-cera': true,
  glossario: true,
  'grifo-verde': true,
  'hora-do-estudo': true,
  'ideia-fixa': true,
  'lapis-veloz': true,
  'leitora-voraz': true,
  'lousa-limpa': true,
  'lupa-curiosa': true,
  'mapa-mental': true,
  'marca-texto': true,
  'marcador-roxo': true,
  'nota-dez': true,
  'pergunta-boa': true,
  'ponto-e-virgula': true,
  'post-it-amarelo': true,
  'prova-surpresa': true,
  rascunho: true,
  'regua-e-compasso': true,
  'resumo-bom': true,
  sublinhado: true,
  'tinta-fresca': true,
} satisfies Record<CatAvatar, true>;
export const avatarUpdate = z
  .object({
    cat: z.enum(Object.keys(CATS) as [CatAvatar, ...CatAvatar[]]),
  })
  .strict();

@Controller('me')
export class AccountController {
  private readonly logger = new Logger(AccountController.name);

  constructor(private readonly account: AccountRepository) {}

  /** K5: everything the API keeps about the person, as JSON. */
  @Get('export')
  export(
    @UserId() userId: string,
  ): Promise<Record<string, readonly unknown[]>> {
    return this.account.export(userId);
  }

  /** The person's avatar: one of the cats, never a photo (#183). */
  @Put('avatar')
  avatar(
    @UserId() userId: string,
    @Body({ schema: avatarUpdate }) body: AvatarUpdate,
  ): Promise<Avatar> {
    return this.account.setAvatar(userId, `/img/npcs/${body.cat}.webp`);
  }

  /** K5: deletes the account and all its data. The client signs out after it. */
  @Delete()
  @HttpCode(204)
  async delete(@UserId() userId: string): Promise<void> {
    this.logger.log(`Deleting user ${userId}`);
    await this.account.delete(userId);
  }
}
