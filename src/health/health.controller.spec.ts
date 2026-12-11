import { isPublic } from '@/common/testing/controller.helpers';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('answers without logging in', () => {
    expect(isPublic(HealthController.prototype.check)).toBe(true);
    expect(new HealthController().check().status).toBe('ok');
  });
});
