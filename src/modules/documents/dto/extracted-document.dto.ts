import { CvDocumentDto } from '../../tailoring/dto/cv-document.dto';

export class ExtractedDocumentDto {
  fileName: string;
  text: string;
  /** Solo cuando el archivo es un JSON exportado por la propia aplicación. */
  cv: CvDocumentDto | null;
}
