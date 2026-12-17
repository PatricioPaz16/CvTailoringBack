import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IsString } from 'class-validator';
import { OpenAiCompatibleProvider } from './openai-compatible.provider';

jest.mock('timers/promises', () => ({ setTimeout: () => Promise.resolve() }));

class Answer {
  @IsString() value: string;
}

const reply = (status: number, content: string, headers = {}) =>
  new Response(
    status === 200
      ? JSON.stringify({ choices: [{ message: { content } }] })
      : content,
    { status, headers },
  );

describe('OpenAiCompatibleProvider', () => {
  const provider = new OpenAiCompatibleProvider(
    new ConfigService({
      ai: {
        baseUrl: 'https://ai.test/v1/',
        apiKey: 'test-key-123',
        models: ['a', 'b'],
      },
    }),
  );
  const fetchMock = jest.spyOn(globalThis, 'fetch');
  const run = () =>
    provider.generateJson({
      system: 's',
      user: 'u',
      schemaName: 'answer',
      schema: {},
      type: Answer,
    });
  const modelsUsed = () =>
    fetchMock.mock.calls.map(
      ([, init]) =>
        (JSON.parse(init!.body as string) as { model: string }).model,
    );

  beforeEach(() => fetchMock.mockReset());

  it('gives every model a second chance after a pause', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(503, ''))
      .mockResolvedValueOnce(reply(429, ''))
      .mockResolvedValueOnce(reply(200, '```json\n{"value":"ok"}\n```'));
    await expect(run()).resolves.toMatchObject({
      data: { value: 'ok' },
      model: 'a',
    });
  });

  it('moves to the next model when the quota is exhausted', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(429, '', { 'retry-after': '3600' }))
      .mockResolvedValueOnce(reply(200, '{"value":"ok"}'));
    await expect(run()).resolves.toMatchObject({ model: 'b' });
    expect(modelsUsed()).toEqual(['a', 'b']);
  });

  it('moves to the next model when one hangs', async () => {
    fetchMock
      .mockRejectedValueOnce(new DOMException('', 'TimeoutError'))
      .mockResolvedValueOnce(reply(200, '{"value":"ok"}'));
    await expect(run()).resolves.toMatchObject({ model: 'b' });
  });

  it('never returns output that breaks the schema', async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(reply(200, '{"value":1}')),
    );
    await expect(run()).rejects.toMatchObject({ reason: 'invalid_output' });
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('reports a rejected key instead of falling back', async () => {
    fetchMock.mockResolvedValueOnce(reply(400, 'Please pass a valid API key'));
    await expect(run()).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
