import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiProvider, AiUnavailableError } from '../ai/ai-provider';
import {
  LOOK_SCHEMA,
  lookPrompt,
  LOOKS,
  PhotoLook,
  photoPrompt,
} from './photo-prompts';
import {
  PhotoLookDto,
  PhotoStyleRequestDto,
  StyledPhotoDto,
} from './photo-style.dto';

const TIMEOUT_MS = 60_000;
const API = 'https://generativelanguage.googleapis.com/v1beta/models';

interface GeneratedContent {
  candidates?: {
    content?: {
      parts?: {
        thought?: boolean;
        inlineData?: { mimeType: string; data: string };
      }[];
    };
  }[];
}

/** Cambia ropa y fondo con los modelos de imagen de Gemini. No guarda las fotos. */
@Injectable()
export class PhotosService {
  private readonly logger = new Logger(PhotosService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly ai: AiProvider,
  ) {}

  async restyle(
    portrait: Buffer,
    face: Buffer,
    request: PhotoStyleRequestDto,
    apiKey?: string,
  ): Promise<StyledPhotoDto> {
    const key = apiKey || this.config.get<string>('ai.apiKey');
    if (!key) throw needsPaidKey();

    const look =
      request.style === 'custom'
        ? await this.interpret(request.description!, apiKey)
        : LOOKS[request.style];

    const body = JSON.stringify({
      contents: [
        {
          parts: [{ text: photoPrompt(look) }, jpeg(portrait), jpeg(face)],
        },
      ],
      generationConfig: {
        responseModalities: ['IMAGE'],
        imageConfig: { aspectRatio: '4:5', imageSize: '1K' },
      },
    });

    for (const model of this.config.getOrThrow<string[]>('ai.imageModels')) {
      let response: Response;
      let text: string;
      try {
        response = await fetch(`${API}/${model}:generateContent`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': key,
          },
          body,
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        text = await response.text();
      } catch (error) {
        this.logger.warn(`${model}: ${(error as Error).name}`);
        continue;
      }

      if (response.ok) {
        const image = readImage(text);
        if (image) return { image };
        this.logger.warn(`${model}: no image returned`);
        throw new UnprocessableEntityException(
          'La IA no quiso editar esta foto. Prueba con otra foto u otro estilo.',
        );
      }

      this.logger.warn(`${model}: HTTP ${response.status}`);
      // "limit: 0" no es cuota agotada: el plan gratuito no incluye imágenes.
      if (response.status === 429 && /limit: 0\b/.test(text)) {
        throw needsPaidKey();
      }
      if (
        response.status === 401 ||
        response.status === 403 ||
        (response.status === 400 && /api.?key/i.test(text))
      ) {
        throw new UnauthorizedException(
          'El proveedor de IA rechazó la API key.',
        );
      }
    }
    throw unavailable();
  }

  private async interpret(
    description: string,
    apiKey?: string,
  ): Promise<PhotoLook> {
    let look: PhotoLookDto;
    try {
      ({ data: look } = await this.ai.generateJson({
        ...lookPrompt(description),
        schemaName: 'look',
        schema: LOOK_SCHEMA,
        type: PhotoLookDto,
        apiKey,
      }));
    } catch (error) {
      if (!(error instanceof AiUnavailableError)) throw error;
      throw unavailable();
    }
    if (!look.allowed || !look.clothing || !look.background) {
      throw new UnprocessableEntityException(
        'Ese cambio no se puede hacer. Pide solo ropa de trabajo o un fondo, por ejemplo "uniforme de chef en una cocina".',
      );
    }
    return look;
  }
}

const jpeg = (buffer: Buffer) => ({
  inlineData: { mimeType: 'image/jpeg', data: buffer.toString('base64') },
});

const unavailable = () =>
  new ServiceUnavailableException(
    'La IA de imágenes no respondió. Inténtalo de nuevo en un momento.',
  );

const needsPaidKey = () =>
  new ServiceUnavailableException(
    'Cambiar la ropa necesita una key de Gemini con facturación activada. Mientras tanto puedes usar "Solo el fondo".',
  );

function readImage(body: string): string | null {
  const parts =
    (JSON.parse(body) as GeneratedContent).candidates?.[0]?.content?.parts ??
    [];
  const image = parts.findLast((part) => part.inlineData && !part.thought);
  return image?.inlineData
    ? `data:${image.inlineData.mimeType};base64,${image.inlineData.data}`
    : null;
}
