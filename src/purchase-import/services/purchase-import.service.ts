import { createHash } from 'crypto';
import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, In, Repository } from 'typeorm';
import { paginate, Pagination } from 'nestjs-typeorm-paginate';
import { PaginationQueryDto } from '@/common/dto';
import { toLikePattern } from '@/common/helpers';
import { User } from '@/users/entities/user.entity';
import { Product } from '@/products/entities/product.entity';
import { Variant } from '@/products/entities/variant.entity';
import { isPackage } from '@/products/product.name';
import { WarehousesService } from '@/warehouses/services/warehouses.service';
import { CompaniesService } from '@/companies/services/companies.service';
import { AiService } from '@/ai/ai.service';
import { AiFile } from '@/ai/ai.types';
import { AI_IMAGE_MAX_SIDE, AI_MODEL } from '@/ai/ai.constants';
import { statusOf } from '@/ai/helpers/limits.helpers';
import { findProductForLine } from '@/purchase-import/helpers/match.helpers';
import { ApplyPurchaseDto } from '@/purchase-import/dto/purchase-import.dto';
import { PurchaseImport } from '@/purchase-import/entities/purchase-import.entity';
import { PurchaseImportItem } from '@/purchase-import/entities/purchase-import-item.entity';
import { PurchaseImportStatusEnums } from '@/purchase-import/enums/purchase-import-status.enum';
import { ImageOptimizerService } from '@/storage/services/image-optimizer.service';
import { StorageService } from '@/storage/services/storage.service';
import { NotificationType } from '@/notifications/entities/notification.entity';
import { NotificationsService } from '@/notifications/services/notifications.service';

/**
 * Why the AI failed, to be saved with the import: the message, the real reason
 * under it (with the HTTP status of the AI) and the answer of the AI when there was one
 */
export const describeAiFailure = (error: unknown) => {
  const cause = (error as { cause?: unknown } | null)?.cause;
  const text = (value: unknown) =>
    value instanceof Error ? value.message : String(value);
  const status = statusOf(cause);
  const reason = cause
    ? ` - ${status ? `[${status}] ` : ''}${text(cause)}`
    : '';
  const rawText = ((cause ?? error) as { rawText?: unknown })?.rawText;

  return {
    errorMessage: `${text(error)}${reason}`.slice(0, 2000),
    // the answer of the AI that could not be read, cut so a huge answer does not fill the table
    aiResponse:
      typeof rawText === 'string' ? { text: rawText.slice(0, 20000) } : null,
  };
};

const ALLOWED_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
];

@Injectable()
export class PurchaseImportService {
  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    @InjectRepository(PurchaseImport)
    private readonly importRepository: Repository<PurchaseImport>,
    @InjectRepository(PurchaseImportItem)
    private readonly itemRepository: Repository<PurchaseImportItem>,
    private readonly warehousesService: WarehousesService,
    private readonly companiesService: CompaniesService,
    private readonly aiService: AiService,
    private readonly notificationsService: NotificationsService,
    private readonly storageService: StorageService,
    private readonly imageOptimizer: ImageOptimizerService,
  ) {}

  /**
   * Reads the document and matches every line to a product of the warehouse.
   * The stock is not changed, the user checks the result first (see apply).
   * The document itself is kept only when the AI fails (in ai-parsing/, to check why). Every upload is remembered, also the ones that
   * failed: who sent it, the answer of the AI (JSON) and what was added to the stock.
   */
  async parse(warehouseId: number, file: Express.Multer.File, user: User) {
    if (!file) {
      throw new BadRequestException('A file is required');
    }

    if (!ALLOWED_TYPES.includes(file.mimetype)) {
      throw new BadRequestException('Only an image (jpg, png, webp) or a PDF');
    }

    const aiFile = await this.toAiFile(file);

    // checks the warehouse belongs to the user's company
    const warehouse = await this.warehousesService.findOne(warehouseId, user);

    const record = await this.importRepository.save(
      this.importRepository.create({
        companyId: warehouse.companyId,
        warehouseId,
        userId: user.userId,
        fileName: file.originalname.slice(0, 255),
        mimeType: file.mimetype,
        fileSize: file.size,
        fileHash: createHash('sha256').update(file.buffer).digest('hex'),
        status: PurchaseImportStatusEnums.PARSING,
        model: AI_MODEL,
      }),
    );

    return this.read(record, file, aiFile, user);
  }

  /**
   * Runs the AI over a document of a saved import and fills in its lines, or marks it as failed.
   * Used by parse and by retry.
   */
  private async read(
    record: PurchaseImport,
    file: Express.Multer.File,
    aiFile: AiFile,
    user: User,
  ) {
    const { companyId, warehouseId } = record;
    const startedAt = Date.now();

    try {
      const products = await this.productRepository.find({
        where: { warehouseId },
        relations: { variants: true },
        order: { createdAt: 'DESC', productId: 'DESC' },
      });
      // the AI only reads the lines, in the words of the variants of the company; the match is ours
      const variants = await this.productRepository.manager.find(Variant, {
        where: { companyId },
      });
      const extraction = await this.aiService.extractPurchaseItems(aiFile, {
        sizes: variants.filter((v) => !isPackage(v)).map((v) => v.value),
        packages: variants.filter(isPackage).map((v) => v.value),
      });

      const items = await this.itemRepository.save(
        extraction.items.map((line) =>
          this.itemRepository.create({
            purchaseImportId: record.purchaseImportId,
            nameOnDocument: line.name.slice(0, 255),
            baseName: line.baseName.slice(0, 255),
            size: line.size,
            package: line.package,
            quantity: line.quantity,
            suggestedProductId:
              findProductForLine(line, products)?.productId ?? null,
          }),
        ),
      );

      await this.importRepository.update(record.purchaseImportId, {
        status: PurchaseImportStatusEnums.PARSED,
        durationMs: Date.now() - startedAt,
        title: extraction.title?.slice(0, 255) ?? null,
        aiResponse: extraction.raw as object,
      });

      // reading takes a while, the user may have left the page
      await this.notificationsService.notifyCompany({
        companyId,
        type: NotificationType.PURCHASE_PARSED,
        entityId: record.purchaseImportId,
        data: {
          title: extraction.title || file.originalname,
          lines: items.length,
        },
        onlyUserId: user.userId,
      });

      return {
        purchaseImportId: record.purchaseImportId,
        items: items.map((item) => ({
          purchaseImportItemId: item.purchaseImportItemId,
          name: item.nameOnDocument,
          baseName: item.baseName,
          size: item.size,
          package: item.package,
          quantity: item.quantity,
          productId: item.suggestedProductId,
        })),
        products: products.map(({ productId, name }) => ({ productId, name })),
      };
    } catch (error) {
      await this.importRepository.update(record.purchaseImportId, {
        status: PurchaseImportStatusEnums.FAILED,
        durationMs: Date.now() - startedAt,
        ...describeAiFailure(error),
        ...(record.fileKey
          ? {}
          : await this.keepFailedFile(record, companyId, file)),
      });
      await this.notificationsService.notifyCompany({
        companyId,
        type: NotificationType.PURCHASE_FAILED,
        entityId: record.purchaseImportId,
        data: { title: file.originalname },
        onlyUserId: user.userId,
      });

      throw error;
    }
  }

  /**
   * Reads a failed document again, from the copy kept in ai-parsing/ (the user does not upload it again).
   * @throws BadRequestException if the import did not fail or its document was not kept
   */
  async retry(purchaseImportId: number, user: User) {
    const record = await this.findImport(purchaseImportId, user);

    if (record.status !== PurchaseImportStatusEnums.FAILED || !record.fileUrl) {
      throw new BadRequestException(
        'Only a failed document that was kept can be read again',
      );
    }

    const response = await fetch(record.fileUrl);

    if (!response.ok) {
      throw new BadGatewayException('The saved document could not be loaded');
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    const file = {
      originalname: record.fileName,
      mimetype: record.mimeType,
      size: buffer.length,
      buffer,
    } as Express.Multer.File;
    const aiFile = await this.toAiFile(file);

    await this.importRepository.update(purchaseImportId, {
      status: PurchaseImportStatusEnums.PARSING,
      errorMessage: null,
      aiResponse: null,
      durationMs: null,
      model: AI_MODEL,
    });

    return this.read({ ...record, model: AI_MODEL }, file, aiFile, user);
  }

  /**
   * Adds the checked quantities to the stock of the products, all or nothing,
   * and remembers what was added for every line of the document.
   * A document can be added in parts: the lines that were left out can be added later.
   * @throws ConflictException if a line was already added to the stock
   * @throws NotFoundException if a product or a line is not of this import
   */
  async apply(dto: ApplyPurchaseDto, user: User) {
    const record = await this.findImport(dto.purchaseImportId, user);

    if (
      record.status !== PurchaseImportStatusEnums.PARSED &&
      record.status !== PurchaseImportStatusEnums.APPLIED
    ) {
      throw new BadRequestException('The document was not read');
    }

    // the same product on two lines is added once
    const quantities = new Map<number, number>();
    for (const { productId, quantity } of dto.items) {
      quantities.set(productId, (quantities.get(productId) ?? 0) + quantity);
    }

    const added = await this.importRepository.manager.transaction(
      async (manager) => {
        const products = await manager.find(Product, {
          where: {
            productId: In([...quantities.keys()]),
            warehouseId: record.warehouseId,
          },
        });

        if (products.length !== quantities.size) {
          throw new NotFoundException('A product is not in this warehouse');
        }

        const lines = await manager.find(PurchaseImportItem, {
          where: {
            purchaseImportId: record.purchaseImportId,
            purchaseImportItemId: In(
              dto.items.map((item) => item.purchaseImportItemId),
            ),
          },
        });

        if (
          lines.length !==
          new Set(dto.items.map((i) => i.purchaseImportItemId)).size
        ) {
          throw new NotFoundException('A line is not of this document');
        }

        // a line is added only once, otherwise the stock would be counted twice
        if (lines.some((line) => line.appliedProductId !== null)) {
          throw new ConflictException('A line was already added to the stock');
        }

        for (const product of products) {
          await manager.increment(
            Product,
            { productId: product.productId },
            'quantity',
            quantities.get(product.productId)!,
          );
        }

        for (const item of dto.items) {
          await manager.update(
            PurchaseImportItem,
            { purchaseImportItemId: item.purchaseImportItemId },
            {
              appliedProductId: item.productId,
              appliedQuantity: item.quantity,
            },
          );
        }

        await manager.update(PurchaseImport, record.purchaseImportId, {
          status: PurchaseImportStatusEnums.APPLIED,
          appliedAt: new Date(),
        });

        return products.map((product) => ({
          name: product.name,
          quantity: quantities.get(product.productId)!,
        }));
      },
    );

    // after the commit: what was added, the biggest quantities first
    added.sort((a, b) => b.quantity - a.quantity);
    await this.notificationsService.notifyCompany({
      companyId: record.companyId,
      type: NotificationType.PURCHASE_APPLIED,
      entityId: record.purchaseImportId,
      data: {
        title: record.title || record.fileName,
        products: added.length,
        units: added.reduce((sum, item) => sum + item.quantity, 0),
        items: added
          .slice(0, 5)
          .map((item) => `${item.name} +${item.quantity}`),
      },
    });

    return { updated: added.length };
  }

  /** A page of the uploads of the company, newest first, searched by the title or the file name */
  async findAll(user: User, query: PaginationQueryDto) {
    if (user.companyId) {
      this.companiesService.assertCanAccess(user, user.companyId);
    }

    const pattern = toLikePattern(query.search);
    const base = user.companyId ? { companyId: user.companyId } : {};

    const page = await paginate(this.importRepository, query, {
      where: pattern
        ? [
            { ...base, title: ILike(pattern) },
            { ...base, fileName: ILike(pattern) },
          ]
        : base,
      relations: ['user', 'warehouse'],
      order: { createdAt: 'DESC', purchaseImportId: 'DESC' },
    });

    const counts = page.items.length
      ? await this.itemRepository
          .createQueryBuilder('item')
          .select('item.purchaseImportId', 'purchaseImportId')
          .addSelect('COUNT(*)', 'lines')
          .addSelect('COUNT(item.appliedProductId)', 'applied')
          .where('item.purchaseImportId IN (:...ids)', {
            ids: page.items.map((r) => r.purchaseImportId),
          })
          .groupBy('item.purchaseImportId')
          .getRawMany<{
            purchaseImportId: number;
            lines: string;
            applied: string;
          }>()
      : [];
    const byId = new Map(counts.map((c) => [Number(c.purchaseImportId), c]));

    return new Pagination(
      page.items.map((record) => ({
        purchaseImportId: record.purchaseImportId,
        createdAt: record.createdAt,
        appliedAt: record.appliedAt,
        title: record.title,
        fileName: record.fileName,
        fileSize: record.fileSize,
        status: record.status,
        model: record.model,
        durationMs: record.durationMs,
        errorMessage: record.errorMessage,
        warehouseName: record.warehouse?.name ?? '',
        userName: record.user
          ? `${record.user.firstName} ${record.user.lastName}`.trim()
          : '',
        linesCount: Number(byId.get(record.purchaseImportId)?.lines ?? 0),
        appliedCount: Number(byId.get(record.purchaseImportId)?.applied ?? 0),
      })),
      page.meta,
    );
  }

  /**
   * One upload with all its lines and the products of its warehouse,
   * so the lines that were left out can be checked and added later
   */
  async findOne(purchaseImportId: number, user: User) {
    const record = await this.findImport(purchaseImportId, user, [
      'items',
      'user',
      'warehouse',
    ]);

    const products = await this.productRepository.find({
      where: { warehouseId: record.warehouseId },
      order: { createdAt: 'DESC', productId: 'DESC' },
    });

    return {
      purchaseImportId: record.purchaseImportId,
      createdAt: record.createdAt,
      appliedAt: record.appliedAt,
      title: record.title,
      fileName: record.fileName,
      mimeType: record.mimeType,
      status: record.status,
      errorMessage: record.errorMessage,
      fileUrl: record.fileUrl,
      warehouseId: record.warehouseId,
      warehouseName: record.warehouse?.name ?? '',
      userName: record.user
        ? `${record.user.firstName} ${record.user.lastName}`.trim()
        : '',
      items: [...record.items]
        .sort((a, b) => a.purchaseImportItemId - b.purchaseImportItemId)
        .map((item) => ({
          purchaseImportItemId: item.purchaseImportItemId,
          name: item.nameOnDocument,
          baseName: item.baseName,
          size: item.size,
          package: item.package,
          quantity: item.quantity,
          suggestedProductId: item.suggestedProductId,
          appliedProductId: item.appliedProductId,
          appliedQuantity: item.appliedQuantity,
        })),
      products: products.map(({ productId, name }) => ({ productId, name })),
    };
  }

  /**
   * Removes the document from the history (soft delete).
   * The stock that was already added stays as it is, it is not taken back.
   */
  async remove(purchaseImportId: number, user: User) {
    await this.findImport(purchaseImportId, user);
    await this.importRepository.softDelete({ purchaseImportId });

    return true;
  }

  /**
   * A photo goes to the AI as a WebP: small enough for the limit of the AI (4 MB), and checked
   * to be a real image (BadRequestException). A PDF goes as it is.
   */
  private async toAiFile(file: Express.Multer.File): Promise<AiFile> {
    if (file.mimetype === 'application/pdf') {
      return file;
    }

    const { buffer } = await this.imageOptimizer.toWebp(
      file.buffer,
      AI_IMAGE_MAX_SIDE,
    );

    return { mimetype: 'image/webp', buffer };
  }

  /** Saves the document of a failed import in the bucket; never throws, the real error must reach the user */
  private async keepFailedFile(
    record: PurchaseImport,
    companyId: number,
    file: Express.Multer.File,
  ) {
    try {
      const company = await this.companiesService.findOne(companyId);
      const extension =
        file.mimetype === 'application/pdf'
          ? 'pdf'
          : file.mimetype.split('/')[1];
      const fileKey = `${this.storageService.aiParsingFolder(company, record.purchaseImportId)}/${Date.now()}.${extension}`;

      await this.storageService.upload(fileKey, file.buffer, file.mimetype);

      return { fileKey, fileUrl: this.storageService.publicUrl(fileKey) };
    } catch {
      return {};
    }
  }

  private async findImport(
    purchaseImportId: number,
    user: User,
    relations: string[] = [],
  ) {
    const record = await this.importRepository.findOne({
      where: { purchaseImportId },
      relations,
    });

    if (!record) {
      throw new NotFoundException('Import not found');
    }

    this.companiesService.assertCanAccess(user, record.companyId);

    return record;
  }
}
