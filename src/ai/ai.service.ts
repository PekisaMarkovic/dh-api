import {
  BadGatewayException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AI_MAX_CONCURRENT_REQUESTS,
  AI_MAX_RETRIES,
  AI_MODEL,
  AI_RETRY_BASE_DELAY_MS,
} from '@/ai/ai.constants';
import {
  AiFile,
  AiProvider,
  VariantOptions,
  PurchaseExtraction,
} from '@/ai/ai.types';
import { GroqProvider } from '@/ai/providers/groq.provider';
import {
  isRetryable,
  Semaphore,
  sleep,
  statusOf,
} from '@/ai/helpers/limits.helpers';

/**
 * The one place the app talks to an AI (Groq). The model and the limits are in
 * ai.constants.ts, the key is GROQ_API_KEY.
 */
@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly limit = new Semaphore(AI_MAX_CONCURRENT_REQUESTS);
  private provider?: AiProvider;

  constructor(private readonly configService: ConfigService) {}

  /**
   * Reads the products and their quantities from an image or a PDF and reads their size and package in the words of the given options
   * @throws ServiceUnavailableException if the AI is not set up, has no quota or the key is wrong
   * @throws BadGatewayException if the AI fails or returns rubbish
   */
  async extractPurchaseItems(
    file: AiFile,
    options: VariantOptions,
  ): Promise<PurchaseExtraction> {
    const provider = this.getProvider();

    return this.limit.run(async () => {
      for (let attempt = 0; ; attempt++) {
        try {
          return await provider.extractPurchaseItems(file, options);
        } catch (error) {
          if (isRetryable(error) && attempt < AI_MAX_RETRIES) {
            const delay = AI_RETRY_BASE_DELAY_MS * 2 ** attempt;
            this.logger.warn(
              `AI request failed (${statusOf(error)}), retry ${attempt + 1}/${AI_MAX_RETRIES} in ${delay}ms`,
            );
            await sleep(delay);
            continue;
          }

          this.logger.error('AI request failed', error);

          const status = statusOf(error);
          if (status === 401 || status === 403 || status === 429) {
            // no quota or a wrong key, nothing the user can fix
            throw new ServiceUnavailableException(
              'The document reader is not available, contact the administrator',
              { cause: error },
            );
          }

          // the cause keeps the real reason, it is saved with the failed import
          throw new BadGatewayException('The document could not be read', {
            cause: error,
          });
        }
      }
    });
  }

  private getProvider(): AiProvider {
    if (!this.provider) {
      const apiKey = this.configService.get<string>('GROQ_API_KEY');

      if (!apiKey) {
        throw new ServiceUnavailableException('GROQ_API_KEY is not set');
      }

      this.provider = new GroqProvider(apiKey, AI_MODEL);
    }

    return this.provider;
  }
}
