import { FindOptionsOrder } from 'typeorm';
import { DrinkSort } from '@/drinks/dto/find-drinks.dto';
import { Drink } from '@/drinks/entities/drink.entity';

/** By price when asked, otherwise by name; the id keeps the pages stable */
export const drinkOrder = (sort?: DrinkSort): FindOptionsOrder<Drink> => ({
  ...(sort ? { price: sort === DrinkSort.PRICE_DESC ? 'DESC' : 'ASC' } : {}),
  name: 'ASC',
  drinkId: 'ASC',
});

/** The dashboard: newest first, or by price when asked */
export const dashboardDrinkOrder = (
  sort?: DrinkSort,
): FindOptionsOrder<Drink> => ({
  ...(sort ? { price: sort === DrinkSort.PRICE_DESC ? 'DESC' : 'ASC' } : {}),
  createdAt: 'DESC',
  drinkId: 'DESC',
});
