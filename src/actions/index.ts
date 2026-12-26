//src/actions/index.ts
import { auth } from './auth';
import { orders } from './orders';
import { products } from './products';
import { upload } from './upload';
import { customer } from './customer';

// Punto de entrada de todos los server actions de Astro.
export const server = {
  auth,
  orders,
  upload,
  products,
  customer,
};