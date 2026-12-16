import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { readFileSync } from 'fs';
import { join } from 'path';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AiProvider } from '../src/modules/ai/ai-provider';
import { ExtractedDocumentDto } from '../src/modules/documents/dto/extracted-document.dto';
import { TailoringResponseDto } from '../src/modules/tailoring/dto/tailoring-response.dto';

const fixture = (name: string) =>
  readFileSync(join(__dirname, 'fixtures', name), 'utf8');

describe('CV tailoring (e2e, sin base de datos ni IA)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AiProvider)
      .useValue({ isConfigured: () => false })
      .compile();
    app = module.createNestApplication<NestExpressApplication>();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();
  });

  afterAll(() => app.close());

  const upload = (content: string | Buffer, name: string) =>
    request(app.getHttpServer())
      .post('/api/documents/extract')
      .attach('file', Buffer.from(content), name);

  it('extract → tailor → export → re-import → score', async () => {
    const extracted = await upload(fixture('cv-es.txt'), 'cv.txt').expect(200);
    const { text } = extracted.body as ExtractedDocumentDto;

    const response = await request(app.getHttpServer())
      .post('/api/tailoring')
      .send({
        offerText: fixture('offer-es.txt'),
        cvText: text,
        language: 'auto',
      })
      .expect(200);
    const result = response.body as TailoringResponseDto;
    expect(result).toMatchObject({
      language: 'es',
      engine: { mode: 'rules' },
      recommendation: { templateId: 'technical' },
    });

    const reimported = await upload(
      JSON.stringify(result.cv),
      'cv.json',
    ).expect(200);
    expect((reimported.body as ExtractedDocumentDto).cv).toEqual(result.cv);

    const score = await request(app.getHttpServer())
      .post('/api/tailoring/score')
      .send({ cv: result.cv, keywords: result.offer.keywords })
      .expect(200);
    expect(score.body).toEqual(result.ats.after);
  });

  it('rejects bad input with a clear status', async () => {
    await upload(Buffer.from([1, 0, 2, 0, 3]), 'cv.pdf').expect(415);
    await upload('corto', 'cv.txt').expect(422);
    await request(app.getHttpServer())
      .post('/api/documents/extract')
      .expect(400);
    await request(app.getHttpServer())
      .post('/api/tailoring')
      .send({ offerText: 'x', cvText: 'y', language: 'fr' })
      .expect(400);
    await request(app.getHttpServer())
      .post('/api/tailoring/score')
      .send({ cv: {}, keywords: [] })
      .expect(400);
  });
});
