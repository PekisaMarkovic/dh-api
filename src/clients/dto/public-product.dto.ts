import { ApiProperty } from '@nestjs/swagger';
import { Product } from '@/products/entities/product.entity';

export class PublicProductImageDto {
  @ApiProperty({ description: 'Public address of the image (WebP)' })
  url: string;

  @ApiProperty({ nullable: true, type: String })
  altText: string | null;

  @ApiProperty()
  width: number;

  @ApiProperty()
  height: number;
}

/** What a white label site is allowed to know about a product, nothing about the warehouse or the stock levels */
export class PublicProductDto {
  @ApiProperty()
  productId: number;

  @ApiProperty()
  name: string;

  @ApiProperty({
    nullable: true,
    type: String,
    description: 'A short description (at most 150 characters)',
  })
  description: string | null;

  @ApiProperty({ description: 'Price per unit' })
  price: number;

  @ApiProperty({ description: 'False when the product is out of stock' })
  inStock: boolean;

  @ApiProperty({ type: () => PublicProductImageDto, nullable: true })
  image: PublicProductImageDto | null;

  static from(product: Product): PublicProductDto {
    return {
      productId: product.productId,
      name: product.name,
      description: product.description ?? null,
      price: product.price,
      inStock: product.quantity > 0,
      image: product.image
        ? {
            url: product.image.url,
            altText: product.image.altText,
            width: product.image.width,
            height: product.image.height,
          }
        : null,
    };
  }
}
