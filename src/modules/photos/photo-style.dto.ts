import {
  IsBoolean,
  IsIn,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

export const PHOTO_STYLES = ['formal', 'semiformal', 'custom'] as const;
export type PhotoStyle = (typeof PHOTO_STYLES)[number];

export class PhotoStyleRequestDto {
  @IsIn(PHOTO_STYLES)
  style: PhotoStyle;

  /** Solo para `custom`: lo que pide la persona, con sus palabras. */
  @ValidateIf((request: PhotoStyleRequestDto) => request.style === 'custom')
  @IsString()
  @MinLength(4, { message: 'Describe la ropa o el fondo que quieres.' })
  @MaxLength(200, { message: 'La descripción supera los 200 caracteres.' })
  description?: string;
}

/** Cómo entendió la IA de texto un pedido libre. */
export class PhotoLookDto {
  @IsBoolean()
  allowed: boolean;

  @IsString()
  @MaxLength(300)
  clothing: string;

  @IsString()
  @MaxLength(300)
  background: string;
}

export class StyledPhotoDto {
  /** Imagen como data URL. */
  image: string;
}
