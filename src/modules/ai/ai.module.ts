import { Module } from '@nestjs/common';
import { AiProvider } from './ai-provider';
import { OpenAiCompatibleProvider } from './openai-compatible.provider';

@Module({
  providers: [{ provide: AiProvider, useClass: OpenAiCompatibleProvider }],
  exports: [AiProvider],
})
export class AiModule {}
