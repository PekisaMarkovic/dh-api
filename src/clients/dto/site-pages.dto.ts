import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDefined,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { text, trim } from '@/clients/dto/update-website.dto';
import { RICH_TEXT_MAX } from '@/clients/rich-text';
import { ClientStatus } from '@/clients/client-status.enum';
import {
  MAX_FAQ_ITEMS,
  MAX_FEATURED_PRODUCTS,
  MAX_MENU_PAGES,
  MAX_PICKED_CATEGORIES,
  SLUG_PATTERN,
} from '@/clients/website.constants';
import { SectionType } from '@/clients/website.types';

const slug = (target: object, key: string) => {
  ApiPropertyOptional({
    example: 'o-nama',
    description: 'lowercase letters, digits and dashes',
  })(target, key);
  IsOptional()(target, key);
  Matches(SLUG_PATTERN, {
    message: 'slug can have only lowercase letters, digits and dashes',
  })(target, key);
};

/** A text that can be cleared: empty is saved as null */
const optionalText = (max: number) => (target: object, key: string) => {
  ApiPropertyOptional({ maxLength: max, nullable: true })(target, key);
  Transform(
    ({ value }) => trim({ value }) || (value === undefined ? value : null),
  )(target, key);
  IsOptional()(target, key);
  IsString()(target, key);
  MaxLength(max)(target, key);
};

export class CreatePageDto {
  @text(100)
  @IsDefined()
  title: string;

  // made from the title when it is left out
  @slug slug?: string;
}

/** The texts Google shows: the title (about 60 characters) and the description (about 155) */
export class PageSeoDto {
  @text(70) title?: string;
  @text(160) description?: string;
  // empty: the shared page shows the title and the description above
  @optionalText(70) ogTitle?: string | null;
  @optionalText(160) ogDescription?: string | null;
}

export class UpdatePageDto {
  @text(100) title?: string;
  @slug slug?: string;

  @ApiPropertyOptional({ enum: [ClientStatus.DRAFT, ClientStatus.PUBLISHED] })
  @IsOptional()
  @IsIn([ClientStatus.DRAFT, ClientStatus.PUBLISHED])
  status?: ClientStatus;

  @ApiPropertyOptional({
    description: `In the main menu (at most ${MAX_MENU_PAGES}), else in the footer. Not for the home page`,
  })
  @IsOptional()
  @IsBoolean()
  isInMenu?: boolean;

  @ApiPropertyOptional({ type: () => PageSeoDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PageSeoDto)
  seo?: PageSeoDto;
}

export class PageSectionItemDto {
  @ApiProperty()
  @IsInt()
  sectionId: number;

  @ApiProperty()
  @IsBoolean()
  isVisible: boolean;
}

/** All the sections of a page in their order, they replace the old ones (a section left out is taken off the page) */
export class SetPageSectionsDto {
  @ApiProperty({ type: [PageSectionItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PageSectionItemDto)
  sections: PageSectionItemDto[];
}

export class FaqItemDto {
  @text(200)
  @IsDefined()
  question: string;

  @text(1000)
  @IsDefined()
  answer: string;
}

export class CreateSectionDto {
  @ApiProperty({ enum: SectionType })
  @IsEnum(SectionType)
  type: SectionType;

  // the name of the type when it is left out
  @text(100) name?: string;
}

/** The name and the texts of a section, a section takes only the texts of its type */
export class UpdateSectionDto {
  @text(100) name?: string;
  @text(150) title?: string;
  @text(150) subtitle?: string;
  @text(1000) text?: string;
  @text(1000) paragraph1?: string;
  @text(1000) paragraph2?: string;
  @text(60) buttonText?: string;

  // only a text section: HTML from the rich text editor, it is sanitized before it is saved
  @text(RICH_TEXT_MAX) html?: string;

  @ApiPropertyOptional({
    type: () => [FaqItemDto],
    description: `Only a FAQ: 1 to ${MAX_FAQ_ITEMS} questions in the order they are shown`,
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_FAQ_ITEMS)
  @ValidateNested({ each: true })
  @Type(() => FaqItemDto)
  faq?: FaqItemDto[];

  @ApiPropertyOptional({
    type: [Number],
    description: `Only the categories: 1 to ${MAX_PICKED_CATEGORIES}, in the order they are shown`,
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_PICKED_CATEGORIES)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  categoryIds?: number[];

  @ApiPropertyOptional({
    description: 'Only a hero: false hides its button (then it needs no text)',
  })
  @IsOptional()
  @IsBoolean()
  showButton?: boolean;

  @ApiPropertyOptional({
    type: [Number],
    description: `Only the recommended products: an even number (2, 4, ... at most ${MAX_FEATURED_PRODUCTS}), in the order they are shown`,
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_FEATURED_PRODUCTS)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  productIds?: number[];
}
