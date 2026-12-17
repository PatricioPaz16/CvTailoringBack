import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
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
const OUTPUT = { width: 768, height: 960 };

/** Cambia ropa y fondo con FLUX.2 en Cloudflare Workers AI. No guarda las fotos. */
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
    const account = this.config.get<string>('images.accountId');
    const token = this.config.get<string>('images.apiToken');
    if (!account || !token) {
      throw new ServiceUnavailableException(
        'El cambio de ropa con IA todavía no está activado en el servidor. Puedes usar "Solo el fondo".',
      );
    }

    const look =
      request.style === 'custom'
        ? await this.interpret(request.description!, apiKey)
        : LOOKS[request.style];

    const form = new FormData();
    form.append('prompt', photoPrompt(look));
    form.append('input_image_0', jpeg(portrait), 'portrait.jpg');
    form.append('input_image_1', jpeg(face), 'face.jpg');
    form.append('width', String(OUTPUT.width));
    form.append('height', String(OUTPUT.height));

    let response: Response;
    let body: string;
    try {
      response = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${this.config.getOrThrow<string>('images.model')}`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: form,
          signal: AbortSignal.timeout(TIMEOUT_MS),
        },
      );
      body = await response.text();
    } catch (error) {
      this.logger.warn(`Workers AI: ${(error as Error).name}`);
      throw unavailable();
    }

    const image = response.ok ? readImage(body) : null;
    if (image) return { image };

    this.logger.warn(
      `Workers AI: HTTP ${response.status} ${body.slice(0, 300)}`,
    );
    if (response.status === 429) {
      throw new HttpException(
        'Se agotaron las fotos gratuitas de hoy. Inténtalo mañana o usa "Solo el fondo".',
        HttpStatus.TOO_MANY_REQUESTS,
      );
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

const jpeg = (buffer: Buffer) =>
  new Blob([new Uint8Array(buffer)], { type: 'image/jpeg' });

const unavailable = () =>
  new ServiceUnavailableException(
    'La IA de imágenes no respondió. Inténtalo de nuevo en un momento.',
  );

function readImage(body: string): string | null {
  try {
    const { result } = JSON.parse(body) as { result?: { image?: unknown } };
    const image = result?.image;
    if (typeof image !== 'string' || !image) return null;
    const type = image.startsWith('/9j/') ? 'jpeg' : 'png';
    return `data:image/${type};base64,${image}`;
  } catch {
    return null;
  }
}
