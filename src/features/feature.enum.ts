/** What a company can pay for, the same codes as in the table `features` */
export enum FeatureEnum {
  WAREHOUSES = 'warehouses',
  CATEGORIES = 'categories',
  PRODUCTS = 'products',
  // the types of products, each with its own tab (product_types.code)
  DRINKS = 'drinks',
  PROFORMAS = 'proformas',
  PACKAGING = 'packaging',
  PURCHASE_IMPORT = 'purchaseImport',
  WEBSITE = 'website',
  ORDERS = 'orders',
  // without it a proforma can not be printed or downloaded
  PROFORMA_PDF = 'proformaPdf',
}
