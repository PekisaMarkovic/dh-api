import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { PageSeoDto } from '@/clients/dto/site-pages.dto';

describe('PageSeoDto', () => {
  it('should save a cleared shared title as null and leave a missing one out', () => {
    const dto = plainToInstance(PageSeoDto, { ogTitle: '  ' });

    expect(validateSync(dto)).toHaveLength(0);
    expect(dto.ogTitle).toBeNull();
    expect(dto.ogDescription).toBeUndefined();
  });

  it('should reject a shared title that is too long', () => {
    const dto = plainToInstance(PageSeoDto, { ogTitle: 'a'.repeat(71) });

    expect(validateSync(dto)).toHaveLength(1);
  });
});
