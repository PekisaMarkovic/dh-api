import { BadRequestException } from '@nestjs/common';
import { Variant } from '@/products/entities/variant.entity';

/** A returnable package also puts the product under the returnable packaging */
export const isReturnable = (variants: Variant[]) =>
  variants.some((variant) => variant.isReturnable);

export const isPackage = (variant: Variant) =>
  variant.variantType?.code === 'package';

/** "COCA COLA" + 0.33L + PB -> "COCA COLA 0.33L PB": the variants (numbers first), then the package */
export const composeName = (baseName: string, variants: Variant[]) =>
  [
    baseName.trim(),
    ...[...variants]
      .sort(
        (a, b) =>
          a.variantType.position - b.variantType.position ||
          (parseFloat(a.value) || Infinity) -
            (parseFloat(b.value) || Infinity) ||
          a.value.localeCompare(b.value),
      )
      .map((variant) => variant.value),
  ].join(' ');

/** @throws BadRequestException if the name with the variants is too long to be kept */
export const fullName = (baseName: string, variants: Variant[]) => {
  const name = composeName(baseName, variants);

  if (name.length > 150) {
    throw new BadRequestException(
      'The name with the variants can be at most 150 characters long.',
    );
  }

  return name;
};
