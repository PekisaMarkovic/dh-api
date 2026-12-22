import Groq from 'groq-sdk';
import pdfParse from 'pdf-parse';
import { GroqProvider } from '@/ai/providers/groq.provider';

jest.mock('groq-sdk');
jest.mock('pdf-parse', () => ({ __esModule: true, default: jest.fn() })); // the real index.js reads a test file when loaded by jest

describe('GroqProvider', () => {
  let provider: GroqProvider;
  let create: jest.Mock;

  const pdf = {
    mimetype: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4'),
    originalname: 'petar.pdf',
  };
  const image = { ...pdf, mimetype: 'image/png', originalname: 'petar.png' };

  const products = { sizes: ['1.5L', '0.33L'], packages: ['PB', 'LIM'] };

  const answer = (body: unknown, finish_reason = 'stop') => ({
    choices: [{ message: { content: JSON.stringify(body) }, finish_reason }],
  });

  beforeEach(() => {
    create = jest.fn();
    (Groq as unknown as jest.Mock).mockImplementation(() => ({
      chat: { completions: { create } },
    }));
    (pdfParse as unknown as jest.Mock).mockResolvedValue({ text: 'FANTA 2' });
    provider = new GroqProvider('secret-key', 'groq-test-model');
  });

  it('should create the client with the key', () => {
    expect(Groq).toHaveBeenCalledWith({ apiKey: 'secret-key' });
  });

  it('should send an image inline, with the sizes and packages, to the chosen model', async () => {
    create.mockResolvedValue(answer({ items: [] }));

    await provider.extractPurchaseItems(image, products);

    const request = create.mock.calls[0][0];
    expect(request.model).toBe('groq-test-model');
    expect(request.response_format).toEqual({ type: 'json_object' });
    const [instruction, picture] = request.messages[0].content;
    expect(instruction.text).toContain('Sizes: 1.5L, 0.33L');
    expect(picture.image_url.url).toBe(
      `data:image/png;base64,${image.buffer.toString('base64')}`,
    );
  });

  it('should send a PDF as its text', async () => {
    create.mockResolvedValue(answer({ items: [] }));

    await provider.extractPurchaseItems(pdf, products);

    const [instruction] = create.mock.calls[0][0].messages[0].content;
    expect(instruction.text).toContain('Document text:\nFANTA 2');
  });

  it('should throw when a PDF has no text, so a scan is not taken for an empty document', async () => {
    (pdfParse as unknown as jest.Mock).mockResolvedValue({ text: '  ' });

    await expect(provider.extractPurchaseItems(pdf, products)).rejects.toThrow(
      'no text',
    );
    expect(create).not.toHaveBeenCalled();
  });

  it('should return the lines, the name of the document and the answer as it came', async () => {
    const raw = {
      buyerName: 'PRIVATNA ZURKA',
      documentType: 'Predracun',
      documentNumber: '40/26',
      items: [
        {
          name: 'FANTA 1.5L',
          baseName: 'Fanta',
          size: '1.5L',
          package: '',
          quantity: 2,
        },
        {
          name: 'TUB 0,33 PB',
          baseName: 'Tuborg',
          size: '0.33L',
          package: 'PB',
          quantity: 48,
        },
      ],
    };
    create.mockResolvedValue(answer(raw));

    await expect(
      provider.extractPurchaseItems(image, products),
    ).resolves.toEqual({
      title: 'PRIVATNA ZURKA Predracun 40/26',
      items: raw.items,
      raw,
    });
  });

  it('should clean the lines that the model got wrong', async () => {
    create.mockResolvedValue(
      answer({
        items: [
          { name: ' FANTA ', quantity: 2.7 },
          { name: '', quantity: 1 },
          { name: 'PEPSI', quantity: 0 },
        ],
      }),
    );

    const { items } = await provider.extractPurchaseItems(image, products);

    expect(items).toEqual([
      { name: 'FANTA', baseName: 'FANTA', size: '', package: '', quantity: 2 },
    ]);
  });

  it('should return no lines when the model sends no text', async () => {
    create.mockResolvedValue({ choices: [{ message: { content: null } }] });

    await expect(
      provider.extractPurchaseItems(image, products),
    ).resolves.toEqual(expect.objectContaining({ items: [], title: null }));
  });

  it('should throw when the model does not send JSON, so it is not taken for an empty document', async () => {
    create.mockResolvedValue({
      choices: [{ message: { content: 'Sorry, I can not read this' } }],
    });

    await expect(
      provider.extractPurchaseItems(image, products),
    ).rejects.toMatchObject({ rawText: 'Sorry, I can not read this' });
  });

  it('should throw when the answer was cut, so no line is lost without a word', async () => {
    create.mockResolvedValue(answer({ items: [] }, 'length'));

    await expect(
      provider.extractPurchaseItems(image, products),
    ).rejects.toThrow('length');
  });

  it('should throw the error of the model as it is, so the status can be read', async () => {
    const error = Object.assign(new Error('overloaded'), { status: 503 });
    create.mockRejectedValue(error);

    await expect(provider.extractPurchaseItems(image, products)).rejects.toBe(
      error,
    );
  });
});
