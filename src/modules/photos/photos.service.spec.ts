import { ConfigService } from '@nestjs/config';
import { AiProvider } from '../ai/ai-provider';
import { PhotosService } from './photos.service';

const photo = Buffer.from([0xff, 0xd8, 0xff]);
const ai = { apiKey: 'key', imageModels: ['a', 'b'] };
const reply = (parts: object[]) =>
  new Response(JSON.stringify({ candidates: [{ content: { parts } }] }));
const inlineData = { mimeType: 'image/jpeg', data: 'abc' };

describe('PhotosService', () => {
  const generateJson = jest.fn();
  const fetchMock = jest.spyOn(globalThis, 'fetch');
  const service = (config: object = ai) =>
    new PhotosService(new ConfigService({ ai: config }), {
      generateJson,
    } as unknown as AiProvider);
  const sentPrompt = () => fetchMock.mock.calls[0][1]!.body as string;

  beforeEach(() => {
    generateJson.mockReset();
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(
      reply([
        { inlineData: { mimeType: 'image/png', data: 'draft' }, thought: true },
        { inlineData },
      ]),
    );
  });

  it('applies a preset without asking the text model', async () => {
    await expect(
      service().restyle(photo, photo, { style: 'formal' }),
    ).resolves.toEqual({ image: 'data:image/jpeg;base64,abc' });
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

  it('asks for a paid key when the plan has no image quota', async () => {
    const formal = { style: 'formal' } as const;
    await expect(
      service({ ...ai, apiKey: '' }).restyle(photo, photo, formal),
    ).rejects.toThrow('facturación');
    fetchMock.mockResolvedValue(new Response('limit: 0', { status: 429 }));
    await expect(service().restyle(photo, photo, formal)).rejects.toThrow(
      'facturación',
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('tries the next model, and reports a refused photo', async () => {
    const formal = { style: 'formal' } as const;
    fetchMock.mockResolvedValueOnce(new Response('', { status: 503 }));
    await expect(
      service().restyle(photo, photo, formal),
    ).resolves.toHaveProperty('image');
    fetchMock.mockResolvedValue(reply([]));
    await expect(service().restyle(photo, photo, formal)).rejects.toMatchObject(
      { status: 422 },
    );
  });
});
