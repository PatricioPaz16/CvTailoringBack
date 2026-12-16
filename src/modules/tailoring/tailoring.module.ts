import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { TailoringController } from './tailoring.controller';
import { TailoringService } from './tailoring.service';

@Module({
  imports: [AiModule],
  controllers: [TailoringController],
  providers: [TailoringService],
})
export class TailoringModule {}
