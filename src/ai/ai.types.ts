export interface PurchaseItem {
  /** as written on the document */
  name: string;
  quantity: number;
  /** the product without the size and the package ("Coca-Cola"), the name when the AI gave none */
  baseName: string;
  /** one of the sizes of the company ("0.33L"), empty when the line has none */
  size: string;
  /** one of the packages of the company ("PB", "PET"), empty when the line has none */
  package: string;
}

/** The variants of the company, sent to the AI so a line is read in the same words as the products */
export interface VariantOptions {
  sizes: string[];
  packages: string[];
}

export interface AiFile {
  mimetype: string;
  buffer: Buffer;
  originalname?: string;
}

/** What the AI gave back: the cleaned lines and the answer as the AI returned it (JSON) */
export interface PurchaseExtraction {
  /** The name of the document: the buyer, the kind and the number, e.g. "PRIVATNA ZURKA Predracun 40/26"; null when there is none */
  title: string | null;
  items: PurchaseItem[];
  raw: unknown;
}

/** One AI vendor, it only knows how to talk to it; limits and retries are in AiService */
export interface AiProvider {
  extractPurchaseItems(
    file: AiFile,
    options: VariantOptions,
  ): Promise<PurchaseExtraction>;
}

export const PURCHASE_PROMPT =
  'This is a purchase document (invoice, proforma or delivery note) with the products that were bought. ' +
  'List every line item as its name and the quantity bought. Ignore everything else: prices, codes, VAT, totals, ' +
  'company data. Keep the name exactly as written on the document. ' +
  'The quantity is a whole number of units. If there are no items, return an empty list. ' +
  'Also read the head of the document, every field is an empty string when it is not on the document: ' +
  'buyerName is the name of the buyer (Kupac) as written, without the customer code or number ' +
  '(for "Kupac: - 28 PRIVATNA ZURKA" it is "PRIVATNA ZURKA"); ' +
  'documentType is the kind of the document as written in its title, without the number ' +
  '(for example "Predracun", "Faktura", "Otpremnica"); ' +
  'documentNumber is the number of the document (for example "40/26").';

/** The prompt with the sizes and the packages of the company (they change when the company adds a variant) */
export const purchasePrompt = (options: VariantOptions): string =>
  PURCHASE_PROMPT +
  '\n\nFor every line item also set: baseName, the product only, without the size and the package, normalized ' +
  '("CC 0.5 PET" is "Coca-Cola"); size, exactly one of the sizes below or an empty string; package, exactly one of ' +
  'the packages below or an empty string. A size or a package that is not in the list is an empty string, never invent one. ' +
  'PB is the returnable glass bottle.\n' +
  `Sizes: ${options.sizes.join(', ') || '(none)'}\n` +
  `Packages: ${options.packages.join(', ') || '(none)'}`;

/** The name of the document, e.g. "PRIVATNA ZURKA Predracun 40/26"; null when the AI found none of it */
export const composeTitle = (head: {
  buyerName?: string;
  documentType?: string;
  documentNumber?: string;
}): string | null =>
  [head.buyerName, head.documentType, head.documentNumber]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(' ') || null;

/** Keeps only valid lines and only sizes and packages of the company, so a provider can not return rubbish */
export const cleanItems = (
  items: Partial<PurchaseItem>[],
  options: VariantOptions,
): PurchaseItem[] => {
  const pick = (value: unknown, allowed: string[]) =>
    allowed.find(
      (option) =>
        option.toLowerCase() ===
        String(value ?? '')
          .trim()
          .toLowerCase(),
    ) ?? '';

  return items
    .map((item) => {
      const name = String(item.name ?? '').trim();

      return {
        name,
        quantity: Math.trunc(Number(item.quantity)),
        baseName: String(item.baseName ?? '').trim() || name,
        size: pick(item.size, options.sizes),
        package: pick(item.package, options.packages),
      };
    })
    .filter((item) => item.name && item.quantity > 0);
};
