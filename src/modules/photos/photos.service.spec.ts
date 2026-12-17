import { ConfigService } from '@nestjs/config';
import { AiProvider } from '../ai/ai-provider';
import { PhotosService } from './photos.service';

const photo = Buffer.from([0xff, 0xd8, 0xff]);
const images = { accountId: 'acc', apiToken: 'tok', model: '@cf/m' };

describe('PhotosService', () => {
  const generateJson = jest.fn();
  const fetchMock = jest.spyOn(globalThis, 'fetch');
  const service = (config: object = images) =>
    new PhotosService(new ConfigService({ images: config }), {
      generateJson,
    } as unknown as AiProvider);
  const sentPrompt = () =>
    (fetchMock.mock.calls[0][1]!.body as FormData).get('prompt');

  beforeEach(() => {
    generateJson.mockReset();
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ result: { image: '/9j/abc' } })),
    );
  });

  it('applies a preset without asking the text model', async () => {
    await expect(
      service().restyle(photo, photo, { style: 'formal' }),
    ).resolves.toEqual({ image: 'data:image/jpeg;base64,/9j/abc' });
    expect(sentPrompt()).toContain('dark tie');
    expect(generateJson).not.toHaveBeenCalled();
  });

  it('turns a free request into a description', async () => {
    generateJson.mockResolvedValue({
      data: {
        allowed: true,
        clothing: 'a chef jacket',
        background: 'a kitchen',
      },
    });
    await service().restyle(photo, photo, {
      style: 'custom',
      description: 'Ponme ropa de chef',
    });
    expect(sentPrompt()).toContain('wears a chef jacket');
  });

  it('refuses disallowed requests before sending the photo', async () => {
    generateJson.mockResolvedValue({
      data: { allowed: false, clothing: '', background: '' },
    });
    await expect(
      service().restyle(photo, photo, { style: 'custom', description: 'x' }),
    ).rejects.toMatchObject({ status: 422 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('explains missing configuration and exhausted quota', async () => {
    await expect(
      service({}).restyle(photo, photo, { style: 'formal' }),
    ).rejects.toMatchObject({ status: 503 });
    fetchMock.mockResolvedValue(new Response('{}', { status: 429 }));
    await expect(
      service().restyle(photo, photo, { style: 'formal' }),
    ).rejects.toMatchObject({ status: 429 });
  });
});
