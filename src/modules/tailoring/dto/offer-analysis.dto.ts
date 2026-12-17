import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export const LANGUAGES = ['es', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

export const SENIORITIES = [
  'intern',
  'junior',
  'mid',
  'senior',
  'lead',
  'executive',
  'unspecified',
] as const;

export const SECTORS = [
  'finance',
  'enterprise',
  'public',
  'technology',
  'data',
  'product',
  'startup',
  'design',
  'marketing',
  'other',
] as const;
export type Sector = (typeof SECTORS)[number];

export const KEYWORD_KINDS = ['hard', 'soft'] as const;
export const KEYWORD_IMPORTANCES = ['required', 'preferred'] as const;

export class OfferKeywordDto {
  @IsString() @MaxLength(120) term: string;

  @IsArray()
  @ArrayMaxSize(12)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  aliases: string[];

  /** Herramientas concretas o vecinas (Git → GitHub). Solo se sugieren, nunca puntúan. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  related?: string[];

  @IsIn(KEYWORD_KINDS) kind: (typeof KEYWORD_KINDS)[number];
  @IsIn(KEYWORD_IMPORTANCES) importance: (typeof KEYWORD_IMPORTANCES)[number];
}

export class OfferAnalysisDto {
  @IsString() @MaxLength(240) title: string;
  @IsString() @MaxLength(240) company: string;
  @IsIn(SENIORITIES) seniority: (typeof SENIORITIES)[number];
  @IsIn(SECTORS) sector: Sector;

  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(600, { each: true })
  responsibilities: string[];

  @IsArray()
  @ArrayMaxSize(60)
  @ValidateNested({ each: true })
  @Type(() => OfferKeywordDto)
  keywords: OfferKeywordDto[];
}
