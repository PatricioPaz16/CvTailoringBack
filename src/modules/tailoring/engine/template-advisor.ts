import { Language, OfferAnalysisDto, Sector } from '../dto/offer-analysis.dto';
import {
  TemplateId,
  TemplateRecommendationDto,
} from '../dto/tailoring-response.dto';

const TEMPLATE_BY_SECTOR: Record<Sector, TemplateId> = {
  finance: 'corporate',
  enterprise: 'corporate',
  public: 'corporate',
  other: 'corporate',
  technology: 'technical',
  data: 'technical',
  product: 'technical',
  startup: 'contemporary',
  design: 'contemporary',
  marketing: 'contemporary',
};

const REASON: Record<TemplateId, string> = {
  corporate:
    'Entorno formal: conviene una jerarquía clásica que ponga cargos y fechas por delante.',
  technical:
    'Perfil técnico: conviene densidad alta y stack visible en la primera lectura.',
  contemporary:
    'Equipo de diseño, marketing o startup: conviene una estructura más abierta y con carácter.',
};

export function recommendTemplate(
  offer: OfferAnalysisDto,
  language: Language,
): TemplateRecommendationDto {
  const templateId = TEMPLATE_BY_SECTOR[offer.sector];
  const showPhoto = language === 'es';
  return {
    templateId,
    reason: REASON[templateId],
    showPhoto,
    photoReason: showPhoto
      ? 'En España y buena parte de Latinoamérica la foto es habitual, aunque opcional.'
      : 'En EE. UU., Reino Unido y Canadá se recomienda enviar el CV sin foto.',
  };
}
