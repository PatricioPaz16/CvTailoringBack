import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { CvDocumentDto } from './cv-document.dto';
import { LANGUAGES, OfferKeywordDto } from './offer-analysis.dto';

export class TailoringRequestDto {
  @IsString()
  @MinLength(80, {
    message: 'La oferta es demasiado corta: pega la descripción completa.',
  })
  @MaxLength(20000, { message: 'La oferta supera los 20 000 caracteres.' })
  offerText: string;

  @IsString()
  @MinLength(80, { message: 'El CV es demasiado corto para analizarlo.' })
  @MaxLength(40000, { message: 'El CV supera los 40 000 caracteres.' })
  cvText: string;

  /** CV ya estructurado (JSON exportado por la app). Evita volver a inferirlo. */
  @IsOptional()
  @ValidateNested()
  @Type(() => CvDocumentDto)
  cv?: CvDocumentDto;

  @IsIn(['auto', ...LANGUAGES])
  language: 'auto' | 'es' | 'en';
}

export class ScoreRequestDto {
  @IsObject()
  @ValidateNested()
  @Type(() => CvDocumentDto)
  cv: CvDocumentDto;

  @IsArray()
  @ArrayMaxSize(60)
  @ValidateNested({ each: true })
  @Type(() => OfferKeywordDto)
  keywords: OfferKeywordDto[];
}
