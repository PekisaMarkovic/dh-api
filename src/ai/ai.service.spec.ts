import {
  BadGatewayException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { AiService } from '@/ai/ai.service';
import { AI_MAX_RETRIES, AI_MODEL } from '@/ai/ai.constants';
import { AiFile, PurchaseExtraction } from '@/ai/ai.types';
import { GroqProvider } from '@/ai/providers/groq.provider';
import { sleep } from '@/ai/helpers/limits.helpers';

jest.mock('@/ai/providers/groq.provider');
// the pauses between the retries would make the tests slow
jest.mock('@/ai/helpers/limits.helpers', () => ({
  ...jest.requireActual('@/ai/helpers/limits.helpers'),
  sleep: jest.fn().mockResolvedValue(undefined),
}));

describe('AiService', () => {
  let service: AiService;
  let configService: { get: jest.Mock };
  let extractPurchaseItems: jest.Mock;

  const file: AiFile = {
    mimetype: 'application/pdf',
    buffer: Buffer.from('pdf'),
    originalname: 'petar.pdf',
  };
  const products = { sizes: ['1.5L'], packages: ['PB'] };
  const extraction: PurchaseExtraction = {
    title: 'PRIVATNA ZURKA Predracun 40/26',
    items: [
      {
        name: 'FANTA 1.5L',
        baseName: 'Fanta',
        size: '1.5L',
        package: '',
        quantity: 2,
      },
    ],
    raw: { items: [{ name: 'FANTA 1.5L', quantity: 2 }] },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    extractPurchaseItems = jest.fn();
    (GroqProvider as jest.Mock).mockImplementation(() => ({
      extractPurchaseItems,
    }));
    configService = { get: jest.fn().mockReturnValue('secret-key') };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AiService,
        { provide: ConfigService, useValue: configService },
      ],
    }).compile();

    service = module.get(AiService);
  });

  describe('extractPurchaseItems', () => {
    it('should return what the provider read', async () => {
      extractPurchaseItems.mockResolvedValue(extraction);

      await expect(service.extractPurchaseItems(file, products)).resolves.toBe(
        extraction,
      );
      expect(extractPurchaseItems).toHaveBeenCalledWith(file, products);
    });

    it('should create the provider with the key and the model of the constants, once', async () => {
      extractPurchaseItems.mockResolvedValue(extraction);

      await service.extractPurchaseItems(file, products);
      await service.extractPurchaseItems(file, products);

      expect(configService.get).toHaveBeenCalledWith('GROQ_API_KEY');
      expect(GroqProvider).toHaveBeenCalledTimes(1);
      expect(GroqProvider).toHaveBeenCalledWith('secret-key', AI_MODEL);
    });

    it('should throw ServiceUnavailableException when the key is not set', async () => {
      configService.get.mockReturnValue(undefined);

      await expect(
        service.extractPurchaseItems(file, products),
      ).rejects.toThrow(
        new ServiceUnavailableException('GROQ_API_KEY is not set'),
      );
      expect(extractPurchaseItems).not.toHaveBeenCalled();
    });

    it('should try again when the AI is too busy and return the result when it works', async () => {
      extractPurchaseItems
        .mockRejectedValueOnce({ status: 503 })
        .mockRejectedValueOnce({ status: 429 })
        .mockResolvedValue(extraction);

      await expect(service.extractPurchaseItems(file, products)).resolves.toBe(
        extraction,
      );
      expect(extractPurchaseItems).toHaveBeenCalledTimes(3);
    });

    it('should wait longer before every retry', async () => {
      extractPurchaseItems
        .mockRejectedValueOnce({ status: 503 })
        .mockRejectedValueOnce({ status: 503 })
        .mockResolvedValue(extraction);

      await service.extractPurchaseItems(file, products);

      expect(sleep).toHaveBeenNthCalledWith(1, 1000);
      expect(sleep).toHaveBeenNthCalledWith(2, 2000);
    });

    it('should give up after the maximal number of retries', async () => {
      extractPurchaseItems.mockRejectedValue({ status: 503 });

      await expect(
        service.extractPurchaseItems(file, products),
      ).rejects.toThrow(BadGatewayException);
      // the first try and the retries
      expect(extractPurchaseItems).toHaveBeenCalledTimes(AI_MAX_RETRIES + 1);
    });

    it.each([401, 403])(
      'should throw ServiceUnavailableException without a retry for the status %i',
      async (status) => {
        extractPurchaseItems.mockRejectedValue({ status });

        await expect(
          service.extractPurchaseItems(file, products),
        ).rejects.toThrow(ServiceUnavailableException);
        expect(extractPurchaseItems).toHaveBeenCalledTimes(1);
      },
    );

    it('should throw ServiceUnavailableException when the quota is still over after the retries', async () => {
      extractPurchaseItems.mockRejectedValue({ status: 429 });

      await expect(
        service.extractPurchaseItems(file, products),
      ).rejects.toThrow(ServiceUnavailableException);
      expect(extractPurchaseItems).toHaveBeenCalledTimes(AI_MAX_RETRIES + 1);
    });

    it('should throw BadGatewayException without a retry for any other error', async () => {
      extractPurchaseItems.mockRejectedValue(new Error('not a json'));

      await expect(
        service.extractPurchaseItems(file, products),
      ).rejects.toMatchObject({
        constructor: BadGatewayException,
        message: 'The document could not be read',
      });
      expect(extractPurchaseItems).toHaveBeenCalledTimes(1);
    });

    it('should keep the real error as the cause, so it can be saved', async () => {
      const error = new Error('not a json');
      extractPurchaseItems.mockRejectedValue(error);

      await expect(
        service.extractPurchaseItems(file, products),
      ).rejects.toMatchObject({ cause: error });
    });
  });
});
