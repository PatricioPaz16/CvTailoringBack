import { Injectable } from '@nestjs/common';
import { AiFailure, AiProvider, AiUnavailableError } from '../ai/ai-provider';
import { CvDocumentDto } from './dto/cv-document.dto';
import { Language, OfferAnalysisDto } from './dto/offer-analysis.dto';
import { ExtractionDto, TailoredContentDto } from './dto/tailored-content.dto';
import {
  ScoreRequestDto,
  TailoringRequestDto,
} from './dto/tailoring-request.dto';
import {
  AtsReportDto,
  EngineInfoDto,
  TailoringResponseDto,
} from './dto/tailoring-response.dto';
import { scoreCv } from './engine/ats-scorer';
import { parseCvByRules } from './engine/cv-rules';
import { fullText, withoutPlaceholders } from './engine/cv-text';
import { applyTailoring } from './engine/integrity-guard';
import { analyzeOfferByRules } from './engine/offer-rules';
import {
  EXTRACTION_SCHEMA,
  extractionPrompt,
  TAILORING_SCHEMA,
  tailoringPrompt,
} from './engine/prompts';
import { reorderByRelevance } from './engine/rules-tailoring';
import { recommendTemplate } from './engine/template-advisor';
import { detectLanguage } from './engine/text-match';

const ONLY_REORDERED =
  'El CV se reordenó según la oferta, sin reescribir textos.';
const FAILURE_NOTICE: Record<AiFailure, string> = {
  rate_limit: `Se agotó la cuota gratuita de IA. ${ONLY_REORDERED} Reintenta en unos minutos.`,
  unavailable: `El proveedor de IA no respondió. ${ONLY_REORDERED}`,
  invalid_output: `La IA devolvió una respuesta inválida y se descartó. ${ONLY_REORDERED}`,
};
const NO_KEY_NOTICE = `Modo sin IA. ${ONLY_REORDERED} Añade una API key gratuita para adaptar la redacción.`;

interface Draft {
  source: CvDocumentDto;
  offer: OfferAnalysisDto;
  cv: CvDocumentDto;
  changes: string[];
  discarded: string[];
  engine: EngineInfoDto;
}

@Injectable()
export class TailoringService {
  constructor(private readonly ai: AiProvider) {}

  async tailor(
    request: TailoringRequestDto,
    apiKey?: string,
  ): Promise<TailoringResponseDto> {
    const language =
      request.language === 'auto'
        ? detectLanguage(request.offerText)
        : request.language;

    const { source, ...draft } = await this.buildDraft(
      request,
      language,
      apiKey,
    );
    return {
      ...draft,
      language,
      ats: {
        before: scoreCv(source, draft.offer.keywords),
        after: scoreCv(draft.cv, draft.offer.keywords),
      },
      recommendation: recommendTemplate(draft.offer, language),
    };
  }

  score({ cv, keywords }: ScoreRequestDto): AtsReportDto {
    return scoreCv(cv, keywords);
  }

  private async buildDraft(
    request: TailoringRequestDto,
    language: Language,
    apiKey?: string,
  ): Promise<Draft> {
    if (!this.ai.isConfigured(apiKey)) {
      return this.draftByRules(request, language, NO_KEY_NOTICE);
    }

    let extraction: ExtractionDto;
    try {
      const result = await this.ai.generateJson({
        ...extractionPrompt(request.offerText, request.cvText, language),
        schemaName: 'extraction',
        schema: EXTRACTION_SCHEMA,
        type: ExtractionDto,
        apiKey,
      });
      extraction = withoutPlaceholders(result.data);
    } catch (error) {
      if (!(error instanceof AiUnavailableError)) throw error;
      return this.draftByRules(request, language, FAILURE_NOTICE[error.reason]);
    }

    const { offer } = extraction;
    const sameLanguage = detectLanguage(request.cvText) === language;
    const source = request.cv && sameLanguage ? request.cv : extraction.cv;
    // Al traducir, el texto original ya no contiene los términos traducidos.
    const evidence = sameLanguage
      ? request.cvText
      : `${request.cvText}\n${fullText(source)}`;

    try {
      const { data, model } = await this.ai.generateJson({
        ...tailoringPrompt(offer, source, language),
        schemaName: 'tailoring',
        schema: TAILORING_SCHEMA,
        type: TailoredContentDto,
        apiKey,
      });
      return {
        source,
        offer,
        ...applyTailoring(source, data, offer.keywords, evidence),
        changes: data.changes,
        engine: { mode: 'ai', model, notice: null },
      };
    } catch (error) {
      if (!(error instanceof AiUnavailableError)) throw error;
      return this.reordered(source, offer, FAILURE_NOTICE[error.reason]);
    }
  }

  private draftByRules(
    request: TailoringRequestDto,
    language: Language,
    notice: string,
  ): Draft {
    const translationNotice =
      detectLanguage(request.cvText) === language
        ? ''
        : ' Tu CV está en otro idioma que el de destino y traducirlo requiere IA.';
    return this.reordered(
      request.cv ?? parseCvByRules(request.cvText),
      analyzeOfferByRules(request.offerText),
      notice + translationNotice,
    );
  }

  private reordered(
    source: CvDocumentDto,
    offer: OfferAnalysisDto,
    notice: string,
  ): Draft {
    return {
      source,
      offer,
      cv: reorderByRelevance(source, offer.keywords),
      changes: [
        'Logros, proyectos y habilidades ordenados por relevancia para la oferta.',
      ],
      discarded: [],
      engine: { mode: 'rules', model: null, notice },
    };
  }
}
