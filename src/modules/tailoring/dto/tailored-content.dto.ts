import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsObject,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { CvDocumentDto, CvSkillGroupDto } from './cv-document.dto';
import { OfferAnalysisDto } from './offer-analysis.dto';

/** Salida de la primera llamada a la IA. */
export class ExtractionDto {
  @IsObject()
  @ValidateNested()
  @Type(() => OfferAnalysisDto)
  offer: OfferAnalysisDto;

  @IsObject()
  @ValidateNested()
  @Type(() => CvDocumentDto)
  cv: CvDocumentDto;
}

export class TailoredBulletDto {
  @IsInt() source: number;
  @IsString() @MaxLength(1200) text: string;
}

export class TailoredExperienceDto {
  @IsInt() index: number;

  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => TailoredBulletDto)
  bullets: TailoredBulletDto[];
}

export class TailoredProjectDto {
  @IsInt() index: number;
  @IsString() @MaxLength(2000) description: string;
}

export class RequirementMatchDto {
  @IsString() @MaxLength(600) requirement: string;
  @IsString() @MaxLength(1200) evidence: string;
}

/** Salida de la segunda: solo redacción y orden, con referencias al original. */
export class TailoredContentDto {
  @IsArray()
  @ArrayMaxSize(90)
  @ValidateNested({ each: true })
  @Type(() => RequirementMatchDto)
  matches: RequirementMatchDto[];

  @IsString() @MaxLength(200) headline: string;
  @IsString() @MaxLength(3000) summary: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TailoredExperienceDto)
  experience: TailoredExperienceDto[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TailoredProjectDto)
  projects: TailoredProjectDto[];

  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => CvSkillGroupDto)
  skills: CvSkillGroupDto[];

  @IsArray()
  @ArrayMaxSize(12)
  @IsString({ each: true })
  @MaxLength(400, { each: true })
  changes: string[];
}
