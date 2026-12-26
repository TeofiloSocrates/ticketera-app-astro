import { nullToEmptyString } from '@/utils'
import { z } from 'astro:schema'
//Campos comunes para los dos tipos de prioridad
//de los servicios(variable y fija)
const CommonFields = {
  //Convierte null a string vacio antes de validar
  title: z.preprocess(
    nullToEmptyString,
    z.string().trim().min(1, { message: 'El Título no puede ir vacío' }),
  ),
  //Id de la imagen destacada 
  featured_media: z.preprocess(
    nullToEmptyString,
    z.coerce.number().min(1, { message: 'La Imagen no puede ir vacia' }),
  ),
  //Id de lacategoria
  ticket_category: z.coerce.number({ message: 'Categoría no válida' }).min(1, { message: 'Categoría no válida' }),
};
//Esquema para un servicio de prioridad fija
const FixedPrioritySchema = z.object({
  variable_priority: z.literal('false'),
  priority: z.string({ message: 'La prioridad no es válida' }).min(1, { message: 'Prioridad no válida' }),
  ...CommonFields,
});
//Esquema para un servicio de prioridad variable
const VariablePrioritySchema = z.object({
  variable_priority: z.literal('true'),
  baja: z.string({ message: 'Prioridad baja requerida' }),
  mediana: z.string({ message: 'Prioridad mediana requerida' }),
  alta: z.string({ message: 'Prioridad alta requerida' }),
  critica: z.string({ message: 'Prioridad critica requerida' }),
  ...CommonFields,
});
//Esquema de validacion para crear un nuevo servicio
export const AddServiceActionSchema = z.discriminatedUnion('variable_priority', [
  FixedPrioritySchema,
  VariablePrioritySchema,
]);
//Extiende ambos esquemas con el ID del servicio, necesario para editar
const EditFixedPrioritySchema = FixedPrioritySchema.extend({
  id: z.number().min(1, {message: 'ID no válido'})
})
const EditVariablePrioritySchema = VariablePrioritySchema.extend({
  id: z.number().min(1, {message: 'ID no válido'})
})
//Esquema de validacion para editar un servicio existente
export const EditProductActionSchema = z.discriminatedUnion('variable_priority', [
  EditFixedPrioritySchema,
  EditVariablePrioritySchema,
]);