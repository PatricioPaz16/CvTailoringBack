import { CvDocumentDto } from './cv-document.dto';
import type { Language } from './offer-analysis.dto';
import { OfferAnalysisDto } from './offer-analysis.dto';

export type AtsCategoryId = 'keywords' | 'sections' | 'impact' | 'format';
export type TemplateId = 'corporate' | 'technical' | 'contemporary';

export class AtsCategoryDto {
  id: AtsCategoryId;
  label: string;
  score: number;
  max: number;
  detail: string;
}

export class AtsSuggestionDto {
  severity: 'high' | 'medium' | 'low';
  message: string;
}

export class AtsReportDto {
  score: number;
  categories: AtsCategoryDto[];
  matched: string[];
  missingRequired: string[];
  missingPreferred: string[];
  suggestions: AtsSuggestionDto[];
}

export class TemplateRecommendationDto {
  templateId: TemplateId;
  reason: string;
  showPhoto: boolean;
  photoReason: string;
}

export class EngineInfoDto {
  mode: 'ai' | 'rules';
  model: string | null;
  notice: string | null;
}

export class TailoringResponseDto {
  language: Language;
  offer: OfferAnalysisDto;
  cv: CvDocumentDto;
  ats: { before: AtsReportDto; after: AtsReportDto };
  recommendation: TemplateRecommendationDto;
  changes: string[];
  /** Afirmaciones de la IA descartadas por no tener respaldo en el CV original. */
  discarded: string[];
  engine: EngineInfoDto;
}
