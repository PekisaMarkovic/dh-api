import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Roles } from '@/auth/decorators';
import { ClientRoleEnums } from '@/auth/enums';
import { RequireFeature } from '@/features/decorators/require-feature.decorator';
import { FeatureEnum } from '@/features/feature.enum';
import { CreateProformaPaymentDto } from '@/proformas/dto/proforma.dto';
import { ProformaPaymentsService } from '@/proformas/services/proforma-payments.service';
import { User } from '@/users/entities/user.entity';

@Controller('proformas/:proformaId/payments')
@RequireFeature(FeatureEnum.PROFORMAS)
@ApiTags('Proforma payments')
@ApiBearerAuth('access-token')
export class ProformaPaymentsController {
  constructor(private readonly paymentsService: ProformaPaymentsService) {}

  @Get()
  @ApiOperation({ summary: 'The partial payments of a proforma' })
  findAll(
    @Param('proformaId', ParseIntPipe) proformaId: number,
    @CurrentUser() user: User,
  ) {
    return this.paymentsService.findAll(proformaId, user);
  }

  @Post()
  @Roles(ClientRoleEnums.SUPER_ADMIN, ClientRoleEnums.ADMIN)
  @ApiOperation({
    summary:
      'Note a part of the payment of an active proforma, the last part marks it as paid',
  })
  create(
    @Param('proformaId', ParseIntPipe) proformaId: number,
    @Body() dto: CreateProformaPaymentDto,
    @CurrentUser() user: User,
  ) {
    return this.paymentsService.create(proformaId, dto, user);
  }

  @Delete(':proformaPaymentId')
  @Roles(ClientRoleEnums.SUPER_ADMIN, ClientRoleEnums.ADMIN)
  @ApiOperation({
    summary:
      'Delete a payment, a paid proforma that is no longer paid in full is active again',
  })
  remove(
    @Param('proformaId', ParseIntPipe) proformaId: number,
    @Param('proformaPaymentId', ParseIntPipe) proformaPaymentId: number,
    @CurrentUser() user: User,
  ) {
    return this.paymentsService.remove(proformaId, proformaPaymentId, user);
  }
}
