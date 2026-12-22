import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { APP_GUARD } from '@nestjs/core';
import { JwtAuthGuard, PermissionsGuard, RolesGuard } from '@/auth/guards';
import { MailerModule } from '@/mailer/mailer.module';
import { AuthModule } from '@/auth/auth.module';
import { UsersModule } from '@/users/users.module';
import { ValidationTokenModule } from '@/validation-token/validation-token.module';
import { InvitationsModule } from '@/invitations/invitations.module';
import { Invitation } from '@/invitations/entities/invitation.entity';
import { CompaniesModule } from '@/companies/companies.module';
import { WarehousesModule } from '@/warehouses/warehouses.module';
import { ProductsModule } from '@/products/products.module';
import { CategoriesModule } from '@/categories/categories.module';
import { CustomersModule } from '@/customers/customers.module';
import { StockAlertsModule } from '@/stock-alerts/stock-alerts.module';
import { ScheduleModule } from '@nestjs/schedule';
import { Customer } from '@/customers/entities/customer.entity';
import { useDatabaseSsl } from '@/db/ssl';
import { Company } from '@/companies/entities/company.entity';
import { Warehouse } from '@/warehouses/entities/warehouse.entity';
import { Product } from '@/products/entities/product.entity';
import { ProductType } from '@/products/entities/product-type.entity';
import { Variant } from '@/products/entities/variant.entity';
import { VariantType } from '@/products/entities/variant-type.entity';
import { Category } from '@/categories/entities/category.entity';
import { Order } from '@/orders/entities/order.entity';
import { OrderItem } from '@/orders/entities/order-item.entity';
import { OrdersModule } from '@/orders/orders.module';
import { NotificationsModule } from '@/notifications/notifications.module';
import { Client } from '@/clients/entities/client.entity';
import { Page } from '@/clients/entities/page.entity';
import { PageSection } from '@/clients/entities/page-section.entity';
import { Section } from '@/clients/entities/section.entity';
import { Seo } from '@/clients/entities/seo.entity';
import { ClientContactedBy } from '@/clients/entities/client-contacted-by.entity';
import { ClientsModule } from '@/clients/clients.module';
import { Image } from '@/storage/entities/image.entity';
import { ProformasModule } from '@/proformas/proformas.module';
import { StatisticsModule } from '@/statistics/statistics.module';
import { Proforma } from '@/proformas/entities/proforma.entity';
import { ProformaItem } from '@/proformas/entities/proforma-item.entity';
import { ProformaPayment } from '@/proformas/entities/proforma-payment.entity';
import { SeederModule } from '@/seeder/seeder.module';
import { User } from '@/users/entities/user.entity';
import { Role } from '@/auth/entities/role.entity';
import { Permission } from '@/auth/entities/permission.entity';
import { ValidationToken } from '@/validation-token/entities/validation-token.entity';

import { PurchaseImport } from '@/purchase-import/entities/purchase-import.entity';
import { PurchaseImportItem } from '@/purchase-import/entities/purchase-import-item.entity';
import { PackagingReturn } from '@/packaging/entities/packaging-return.entity';
import { PackagingModule } from '@/packaging/packaging.module';
import { Notification } from '@/notifications/entities/notification.entity';
import { PurchaseImportModule } from '@/purchase-import/purchase-import.module';
import { HealthModule } from '@/health/health.module';
import { FeaturesModule } from '@/features/features.module';
import { FeaturesGuard } from '@/features/guards/features.guard';
import { Feature } from '@/features/entities/feature.entity';
import { CompanyFeature } from '@/features/entities/company-feature.entity';
import { FeatureRequest } from '@/features/entities/feature-request.entity';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get('DB_HOST'),
        port: Number(configService.get('DB_PORT')),
        username: configService.get('DB_USERNAME'),
        password: configService.get('DB_PASSWORD'),
        database: configService.get('DB_NAME'),
        // encrypted (sslmode=require) everywhere except locally, see useDatabaseSsl
        ssl: useDatabaseSsl((key) => configService.get<string>(key)),
        entities: [
          User,
          Role,
          Permission,
          ValidationToken,
          Invitation,
          Company,
          Warehouse,
          Product,
          ProductType,
          Variant,
          VariantType,
          Category,
          Order,
          OrderItem,
          Image,
          Client,
          ClientContactedBy,
          Page,
          Section,
          PageSection,
          Seo,
          Customer,
          Proforma,
          ProformaItem,
          ProformaPayment,
          PurchaseImport,
          PurchaseImportItem,
          Notification,
          PackagingReturn,
          Feature,
          CompanyFeature,
          FeatureRequest,
        ],
        // the schema changes only through migrations (locally `pnpm migration:run`, in production the Northflank migration job), an entity change never touches the database
        synchronize: false,
      }),
    }),
    ScheduleModule.forRoot(),
    FeaturesModule,
    PackagingModule,
    MailerModule,
    AuthModule,
    UsersModule,
    ValidationTokenModule,
    InvitationsModule,
    CompaniesModule,
    WarehousesModule,
    ProductsModule,
    CategoriesModule,
    OrdersModule,
    NotificationsModule,
    ClientsModule,
    CustomersModule,
    ProformasModule,
    StatisticsModule,
    StockAlertsModule,
    PurchaseImportModule,
    SeederModule,
    HealthModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_GUARD, useClass: FeaturesGuard },
  ],
})
export class AppModule {}
