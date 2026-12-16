import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  ScoreRequestDto,
  TailoringRequestDto,
} from './dto/tailoring-request.dto';
import {
  AtsReportDto,
  TailoringResponseDto,
} from './dto/tailoring-response.dto';
import { TailoringService } from './tailoring.service';

@ApiTags('tailoring')
@Controller('tailoring')
export class TailoringController {
  constructor(private readonly tailoringService: TailoringService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  @ApiHeader({
    name: 'x-ai-key',
    required: false,
    description:
      'API key propia. Tiene prioridad sobre AI_API_KEY y no se guarda.',
  })
  @ApiOperation({ summary: 'Analiza la oferta y devuelve el CV adaptado' })
  tailor(
    @Body() request: TailoringRequestDto,
    @Headers('x-ai-key') apiKey?: string,
  ): Promise<TailoringResponseDto> {
    return this.tailoringService.tailor(request, apiKey?.trim());
  }

  @Post('score')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Recalcula el puntaje ATS de un CV editado (sin IA)',
  })
  score(@Body() request: ScoreRequestDto): AtsReportDto {
    return this.tailoringService.score(request);
  }
}
