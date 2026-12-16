import { parentPort, workerData } from 'worker_threads';
import mammoth from 'mammoth';

const { format, bytes } = workerData as {
  format: 'pdf' | 'docx';
  bytes: Uint8Array;
};

async function readPdf(): Promise<string> {
  const { extractText } = await import('unpdf');
  return (await extractText(bytes, { mergePages: true })).text;
}

// HTML en vez de texto plano: conserva qué párrafos son viñetas.
async function readDocx(): Promise<string> {
  const { value } = await mammoth.convertToHtml(
    { buffer: Buffer.from(bytes) },
    {
      convertImage: mammoth.images.imgElement(() =>
        Promise.resolve({ src: '' }),
      ),
    },
  );
  return value
    .replace(/<li>/g, '\n• ')
    .replace(/<br\s*\/?>|<\/(?:p|h\d|tr|li|ul|ol)>/g, '\n')
    .replace(/<\/t[dh]>/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');
}

void (format === 'pdf' ? readPdf() : readDocx()).then((text) =>
  parentPort?.postMessage(text),
);
