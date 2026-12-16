import type { ClassConstructor } from 'class-transformer';

export type AiFailure = 'rate_limit' | 'unavailable' | 'invalid_output';

/** Fallo recuperable: quien llama puede continuar sin IA. */
export class AiUnavailableError extends Error {
  constructor(readonly reason: AiFailure) {
    super(`AI provider failed: ${reason}`);
  }
}

export interface AiJsonRequest<T extends object> {
  system: string;
  user: string;
  schemaName: string;
  schema: object;
  type: ClassConstructor<T>;
  apiKey?: string;
}

export abstract class AiProvider {
  abstract isConfigured(apiKey?: string): boolean;
  /** Devuelve datos ya validados contra `type`, o lanza. Nunca JSON a medias. */
  abstract generateJson<T extends object>(
    request: AiJsonRequest<T>,
  ): Promise<{ data: T; model: string }>;
}
