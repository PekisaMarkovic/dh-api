import Groq from 'groq-sdk';
import pdfParse from 'pdf-parse';
import {
  AiFile,
  AiProvider,
  cleanItems,
  composeTitle,
  KnownProduct,
  purchasePrompt,
  PurchaseExtraction,
  PurchaseItem,
} from '@/ai/ai.types';

/** The answer of the AI goes with the error, so a failed document can be checked later */
const withRawText = (error: Error, rawText: string | undefined) =>
  Object.assign(error, { rawText });

const JSON_SHAPE =
  '\n\nAnswer only with JSON: {"buyerName": string, "documentType": string, "documentNumber": string, ' +
  '"items": [{"name": string, "quantity": integer, "productId": integer}]}';

export class GroqProvider implements AiProvider {
  private readonly client: Groq;

  constructor(
    apiKey: string,
    private readonly model: string,
  ) {
    this.client = new Groq({ apiKey });
  }

  async extractPurchaseItems(
    file: AiFile,
    products: KnownProduct[],
  ): Promise<PurchaseExtraction> {
    const prompt = purchasePrompt(products) + JSON_SHAPE;
    const isPdf = file.mimetype === 'application/pdf';
    const pdfText = isPdf ? (await pdfParse(file.buffer)).text.trim() : '';

    if (isPdf && !pdfText) {
      throw new Error(
        'The PDF has no text (a scan), upload it as a photo instead',
      );
    }

    // Groq reads images, not PDFs: a PDF goes as its text (shortcut: a scanned PDF has no text, upload it as a photo)
    const content: Groq.Chat.ChatCompletionContentPart[] = isPdf
      ? [
          {
            type: 'text',
            text: `${prompt}\n\nDocument text:\n${pdfText}`,
          },
        ]
      : [
          { type: 'text', text: prompt },
          {
            type: 'image_url',
            image_url: {
              url: `data:${file.mimetype};base64,${file.buffer.toString('base64')}`,
            },
          },
        ];

    const response = await this.client.chat.completions.create({
      model: this.model,
      messages: [{ role: 'user', content }],
      response_format: { type: 'json_object' },
      temperature: 0,
    });

    const choice = response.choices[0];
    const text = choice?.message?.content ?? undefined;

    // anything but stop is a cut answer (too long): some lines would be missing without a word
    if (choice?.finish_reason && choice.finish_reason !== 'stop') {
      throw withRawText(
        new Error(`The AI did not finish the answer (${choice.finish_reason})`),
        text,
      );
    }

    let parsed: {
      buyerName?: string;
      documentType?: string;
      documentNumber?: string;
      items: PurchaseItem[];
    };
    try {
      parsed = JSON.parse(text ?? '{"items":[]}') as typeof parsed;
    } catch (error) {
      throw withRawText(
        new Error(
          `The AI did not answer with JSON (${error instanceof Error ? error.message : String(error)})`,
        ),
        text,
      );
    }

    return {
      title: composeTitle(parsed),
      items: cleanItems(
        parsed.items ?? [],
        new Set(products.map((product) => product.productId)),
      ),
      raw: parsed,
    };
  }
}
