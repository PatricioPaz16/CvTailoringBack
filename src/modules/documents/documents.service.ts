import {
  Injectable,
  PayloadTooLargeException,
  UnprocessableEntityException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { join } from 'path';
import { Worker } from 'worker_threads';
import { CvDocumentDto } from '../tailoring/dto/cv-document.dto';
import { ExtractedDocumentDto } from './dto/extracted-document.dto';
import { isLatex, latexToText } from './latex';

const PARSE_TIMEOUT_MS = 15_000;
const MAX_UNZIPPED_BYTES = 60 * 1024 * 1024;
const MAX_TEXT_LENGTH = 40_000;
const MAX_LATEX_LENGTH = 200_000;

@Injectable()
export class DocumentsService {
  async extract(file: Express.Multer.File): Promise<ExtractedDocumentDto> {
    // Multer entrega el nombre en latin1.
    const fileName = Buffer.from(file.originalname, 'latin1').toString('utf8');
    const raw = await this.readText(file.buffer);
    const text = this.clean(
      raw.length <= MAX_LATEX_LENGTH && isLatex(raw) ? latexToText(raw) : raw,
    );

    if (text.length < 40) {
      throw new UnprocessableEntityException(
        'No se encontró texto en el archivo. Si es un PDF escaneado, pega el contenido como texto.',
      );
    }
    if (text.length > MAX_TEXT_LENGTH) {
      throw new PayloadTooLargeException(
        'El documento supera los 40 000 caracteres.',
      );
    }
    return { fileName, text, cv: this.asCvDocument(text) };
  }

  /** El formato se decide por el contenido; la extensión y el MIME los elige el cliente. */
  private async readText(buffer: Buffer): Promise<string> {
    if (buffer.subarray(0, 1024).includes('%PDF-')) {
      return this.parseIsolated('pdf', buffer);
    }
    if (buffer.subarray(0, 4).equals(Buffer.from('PK\x03\x04', 'latin1'))) {
      if (this.unzippedSize(buffer) > MAX_UNZIPPED_BYTES) {
        throw new PayloadTooLargeException(
          'El contenido del DOCX es demasiado grande.',
        );
      }
      return this.parseIsolated('docx', buffer);
    }
    if (buffer.includes(0)) {
      throw new UnsupportedMediaTypeException(
        'Formato no soportado. Usa PDF, DOCX, TEX, TXT o JSON.',
      );
    }
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    } catch {
      return new TextDecoder('windows-1252').decode(buffer);
    }
  }

  /** Un archivo malicioso solo puede tumbar su worker, no la API. */
  private parseIsolated(format: 'pdf' | 'docx', buffer: Buffer) {
    return new Promise<string>((resolve, reject) => {
      const worker = new Worker(join(__dirname, 'extract.worker.js'), {
        workerData: { format, bytes: new Uint8Array(buffer) },
        resourceLimits: { maxOldGenerationSizeMb: 256 },
      });
      const fail = () =>
        reject(
          new UnprocessableEntityException(
            `No se pudo leer el ${format.toUpperCase()}. Puede estar dañado o protegido con contraseña.`,
          ),
        );
      const timer = setTimeout(() => void worker.terminate(), PARSE_TIMEOUT_MS);
      worker.once('message', resolve);
      worker.once('error', fail);
      worker.once('exit', () => {
        clearTimeout(timer);
        fail();
      });
    });
  }

  /** Suma los tamaños declarados en el directorio central del ZIP. */
  private unzippedSize(buffer: Buffer): number {
    const signature = Buffer.from('PK\x01\x02', 'latin1');
    let total = 0;
    let offset = buffer.indexOf(signature);
    while (offset !== -1 && offset + 28 <= buffer.length) {
      total += buffer.readUInt32LE(offset + 24);
      offset = buffer.indexOf(signature, offset + 28);
    }
    return total;
  }

  private clean(text: string): string {
    return (
      text
        .replace(/\r\n?/g, '\n')
        .replace(/\u00a0/g, ' ')
        // eslint-disable-next-line no-control-regex
        .replace(/[\u0000-\u0008\u000b-\u001f\ufeff\u200b]/g, '')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
    );
  }

  private asCvDocument(text: string): CvDocumentDto | null {
    if (!text.startsWith('{')) return null;
    try {
      const cv = plainToInstance(CvDocumentDto, JSON.parse(text) as object);
      return cv.contact && validateSync(cv, { whitelist: true }).length === 0
        ? cv
        : null;
    } catch {
      return null;
    }
  }
}
