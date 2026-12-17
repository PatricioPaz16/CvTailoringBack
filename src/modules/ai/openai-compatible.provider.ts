import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { setTimeout as sleep } from 'timers/promises';
import {
  AiFailure,
  AiJsonRequest,
  AiProvider,
  AiUnavailableError,
} from './ai-provider';

const ROUNDS = 2;
const TOTAL_BUDGET_MS = 90_000;
const ATTEMPT_TIMEOUT_MS = 25_000;
const PAUSE_BETWEEN_ROUNDS_MS = 3_000;
const KEY_PATTERN = /^[\x21-\x7e]{10,300}$/;

interface ChatCompletion {
  choices?: { message?: { content?: string | null } }[];
}

/** Sirve para cualquier API con `/chat/completions`: Gemini, Groq, OpenRouter… */
@Injectable()
export class OpenAiCompatibleProvider extends AiProvider {
  private readonly logger = new Logger(OpenAiCompatibleProvider.name);

  constructor(private readonly config: ConfigService) {
    super();
  }

  isConfigured(apiKey?: string): boolean {
    return Boolean(apiKey || this.config.get<string>('ai.apiKey'));
  }

  async generateJson<T extends object>(
    request: AiJsonRequest<T>,
  ): Promise<{ data: T; model: string }> {
    const key = request.apiKey || this.config.get<string>('ai.apiKey', '');
    if (!KEY_PATTERN.test(key)) {
      throw new UnauthorizedException(
        'La API key de IA no tiene un formato válido.',
      );
    }

    const deadline = Date.now() + TOTAL_BUDGET_MS;
    let failure: AiFailure = 'unavailable';

    // Cada modelo tiene su propia cuota y su propia saturación: ante un fallo rinde
    // más probar el siguiente que insistir con el mismo.
    for (let round = 1; round <= ROUNDS; round++) {
      if (round > 1) await sleep(PAUSE_BETWEEN_ROUNDS_MS);
      for (const model of this.config.getOrThrow<string[]>('ai.models')) {
        const remaining = deadline - Date.now();
        if (remaining <= 0) throw new AiUnavailableError(failure);

        let response: Response;
        let body: string;
        try {
          response = await this.send(
            request,
            model,
            key,
            Math.min(remaining, ATTEMPT_TIMEOUT_MS),
          );
          body = await response.text();
        } catch (error) {
          failure = 'unavailable';
          this.logger.warn(`${model}: ${(error as Error).name}`);
          continue;
        }

        if (response.ok) {
          const data = this.parse(body, request);
          if (data) return { data, model };
          failure = 'invalid_output';
          this.logger.warn(
            `${model}: output did not match ${request.schemaName}`,
          );
          continue;
        }

        this.logger.warn(`${model}: HTTP ${response.status}`);
        this.assertKeyAccepted(response.status, body);

        failure = response.status === 429 ? 'rate_limit' : 'unavailable';
      }
    }

    throw new AiUnavailableError(failure);
  }

  private send(
    request: AiJsonRequest<object>,
    model: string,
    key: string,
    timeoutMs: number,
  ): Promise<Response> {
    const baseUrl = this.config
      .getOrThrow<string>('ai.baseUrl')
      .replace(/\/+$/, '');
    const reasoningEffort = this.config.get<string>('ai.reasoningEffort');

    return fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: request.system },
          { role: 'user', content: request.user },
        ],
        ...(reasoningEffort && { reasoning_effort: reasoningEffort }),
        response_format: {
          type: 'json_schema',
          json_schema: {
            name: request.schemaName,
            strict: true,
            schema: request.schema,
          },
        },
      }),
    });
  }

  private parse<T extends object>(
    body: string,
    request: AiJsonRequest<T>,
  ): T | null {
    try {
      const content = (JSON.parse(body) as ChatCompletion).choices?.[0]?.message
        ?.content;
      if (!content) return null;
      const json: unknown = JSON.parse(
        content.trim().replace(/^```(?:json)?\s*|\s*```$/g, ''),
      );
      if (typeof json !== 'object' || json === null || Array.isArray(json))
        return null;
      const data = plainToInstance(request.type, json);
      return validateSync(data, { whitelist: true }).length === 0 ? data : null;
    } catch {
      return null;
    }
  }

  private assertKeyAccepted(status: number, body: string): void {
    // Gemini responde 400 (no 401) cuando la key es inválida.
    if (
      status === 401 ||
      status === 403 ||
      (status === 400 && /api.?key/i.test(body))
    ) {
      throw new UnauthorizedException(
        'El proveedor de IA rechazó la API key. Revísala o déjala vacía para usar el modo sin IA.',
      );
    }
  }
}
