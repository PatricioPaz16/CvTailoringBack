import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { PhotosController } from './photos.controller';
import { PhotosService } from './photos.service';

@Module({
  imports: [AiModule],
  controllers: [PhotosController],
  providers: [PhotosService],
})
export class PhotosModule {}
