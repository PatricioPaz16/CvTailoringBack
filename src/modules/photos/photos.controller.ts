import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { PhotoStyleRequestDto, StyledPhotoDto } from './photo-style.dto';
import { PhotosService } from './photos.service';

type Upload = Express.Multer.File[] | undefined;

@ApiTags('photos')
@Controller('photos')
export class PhotosController {
  constructor(private readonly photosService: PhotosService) {}

  @Post('style')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 4, ttl: 60_000 } })
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary:
      'Cambia ropa y fondo de un retrato. Recibe dos JPEG de menos de 512 px: "portrait" y "face"',
  })
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'portrait', maxCount: 1 },
        { name: 'face', maxCount: 1 },
      ],
      { limits: { fileSize: 512 * 1024 } },
    ),
  )
  restyle(
    @UploadedFiles() files: { portrait?: Upload; face?: Upload } | undefined,
    @Body() request: PhotoStyleRequestDto,
    @Headers('x-ai-key') apiKey?: string,
  ): Promise<StyledPhotoDto> {
    return this.photosService.restyle(
      requireJpeg(files?.portrait),
      requireJpeg(files?.face),
      request,
      apiKey?.trim(),
    );
  }
}

function requireJpeg(files: Upload): Buffer {
  const buffer = files?.[0]?.buffer;
  if (buffer?.readUIntBE(0, Math.min(3, buffer.length)) !== 0xffd8ff) {
    throw new BadRequestException('La foto debe ser un JPEG.');
  }
  return buffer;
}
