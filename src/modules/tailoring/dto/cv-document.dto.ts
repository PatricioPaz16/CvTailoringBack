import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsObject,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class CvLinkDto {
  @IsString() @MaxLength(80) label: string;
  @IsString() @MaxLength(300) url: string;
}

export class CvContactDto {
  @IsString() @MaxLength(160) fullName: string;
  @IsString() @MaxLength(200) headline: string;
  @IsString() @MaxLength(200) email: string;
  @IsString() @MaxLength(60) phone: string;
  @IsString() @MaxLength(160) location: string;

  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => CvLinkDto)
  links: CvLinkDto[];
}

export class CvExperienceDto {
  @IsString() @MaxLength(200) role: string;
  @IsString() @MaxLength(200) company: string;
  @IsString() @MaxLength(160) location: string;
  @IsString() @MaxLength(40) start: string;
  @IsString() @MaxLength(40) end: string;

  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(1200, { each: true })
  bullets: string[];
}

export class CvProjectDto {
  @IsString() @MaxLength(200) name: string;
  @IsString() @MaxLength(300) url: string;
  @IsString() @MaxLength(2000) description: string;

  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  tech: string[];
}

export class CvEducationDto {
  @IsString() @MaxLength(240) degree: string;
  @IsString() @MaxLength(240) institution: string;
  @IsString() @MaxLength(40) start: string;
  @IsString() @MaxLength(40) end: string;
  @IsString() @MaxLength(1000) details: string;
}

export class CvSkillGroupDto {
  @IsString() @MaxLength(80) name: string;

  @IsArray()
  @ArrayMaxSize(60)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  items: string[];
}

export class CvLanguageDto {
  @IsString() @MaxLength(80) name: string;
  @IsString() @MaxLength(80) level: string;
}

/** Certificaciones, premios, voluntariado… cualquier sección sin modelo propio. */
export class CvExtraSectionDto {
  @IsString() @MaxLength(120) title: string;

  @IsArray()
  @ArrayMaxSize(40)
  @IsString({ each: true })
  @MaxLength(600, { each: true })
  items: string[];
}

export class CvDocumentDto {
  @IsObject()
  @ValidateNested()
  @Type(() => CvContactDto)
  contact: CvContactDto;

  @IsString() @MaxLength(3000) summary: string;

  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => CvExperienceDto)
  experience: CvExperienceDto[];

  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => CvProjectDto)
  projects: CvProjectDto[];

  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => CvEducationDto)
  education: CvEducationDto[];

  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => CvSkillGroupDto)
  skills: CvSkillGroupDto[];

  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => CvLanguageDto)
  languages: CvLanguageDto[];

  @IsArray()
  @ArrayMaxSize(15)
  @ValidateNested({ each: true })
  @Type(() => CvExtraSectionDto)
  extras: CvExtraSectionDto[];
}
