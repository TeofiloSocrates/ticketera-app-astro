import {z} from  'astro:content'
import { string } from 'astro:schema';
import type {infer as ZodInfer } from 'zod'
//Esquema de una imagen individual
const ImageSchema = z.object({
  url: z.string().url(),
  width: z.number(),
  height: z.number(),
});
//Conjunto de tamaños que puede devolver la API
const FeaturedImageSchema = z.object({
  thumbnail: ImageSchema.optional(),
  medium: ImageSchema.optional(),
  medium_large: ImageSchema.optional(),
  large: ImageSchema.optional(),
  full: ImageSchema.optional()
});
//Estructura de un nivel de prioridad
const VariablePairSchema = z.object({
    priority: z.string()
})
//Esquema AFC cuando el servicio tiene prioridad variable
export const VariablePrioritySchema = z.object({
    variable_priority: z.literal(true),
    baja: VariablePairSchema,
    mediana: VariablePairSchema,
    alta: VariablePairSchema,
    critica: VariablePairSchema
})
//AFC cuando el servicio tiene prioridad fija
const FixedPrioritySchema = z.object({
    variable_priority: z.literal(false),
    priority: z.string()
})
//Union discriminada
export const ServicePrioritySchema = z.discriminatedUnion('variable_priority',
    [VariablePrioritySchema, FixedPrioritySchema]
)
//Imagen devuelta por ACF en formato Array
const CategoryImageSchema = z.object({
    url: string().url(),
    width: z.number(),
    height: z.number(),
    sizes: z.record(
        z.string(),
        z.union([z.string(), z.number()])
    ).optional()
}).passthrough()
//Esquema de una categoria del servicio
const CategorySchema = z.object({
    id: z.number(),
    name: z.string(),
    slug: z.string(),
    acf: z.object({
        icon: z.union([
            CategoryImageSchema,
            z.string(),
            z.literal(false)
        ])
    })
})
export const CategoriesSchema = z.array(CategorySchema)
export type Category = ZodInfer<typeof CategorySchema>
//Esquema completo de un servicio que se obtiene de la API
export const ServiceSchema = z.object({
    id: z.number(),
    slug: z.string(),
    title: z.object({
        rendered:z.string()
    }),
    featured_media: z.number(),
    featured_images: z.union([FeaturedImageSchema, z.literal(false)]),
    acf: ServicePrioritySchema,
    ticket_category: z.object({
        id: z.number(),
        name: z.string(),
        slug: z.string(),
    })
})
export const ServicesSchema = z.array(ServiceSchema)
export type Service = ZodInfer<typeof ServiceSchema >
//Variante de servicio donde se conoce que el AFC es de prioridad variable
const ServiceWithVariablePrioritySchema = ServiceSchema.extend({
    acf: VariablePrioritySchema
})
export type ServiceWithVariablePriority = ZodInfer<typeof ServiceWithVariablePrioritySchema>
//Esquema de la respuesta al subir una imagen
export const UploadedImageSchema = z.object({
    id: z.number(),
    source_url: z.string()
})
export type UploadedImage = ZodInfer<typeof UploadedImageSchema>
//Esquema del item de la imagen
export const ItemImageSchema = z.object({
    id: z.number(),
    source_url: z.string().url(),
})
export type ItemImage = ZodInfer<typeof ItemImageSchema>
//Esquema de un servicio ya resuelto y listo para agregar al ticket
const SelectedServiceSchema = z.object({
    id: z.number(),
    name: z.string().min(1, {message: 'El nombre es obligatorio'}),
    description: z.optional(z.string()),
    images: z.array(UploadedImageSchema).default([]),
})
export type SelectedService = ZodInfer<typeof SelectedServiceSchema>
// Cada elemento representa un ticket independiente.
export const OrderItemSchema = SelectedServiceSchema.extend({
    quantity: z.literal(1, {
        message: 'Cada ticket debe tener cantidad 1'
    }),
    key: z.string().min(1, {
        message: 'La identificación del ticket es obligatoria'
    })
})

export type OrderItem = ZodInfer<typeof OrderItemSchema>
// Esquema de una asignación individual de RCU Core
export const AssignmentSchema = z.object({
    id: z.number(),
    staff_user_id: z.number(),
    staff_name: z.string(),
    assignment_status: z.enum([
        'active',
        'accepted',
        'completed',
        'removed'
    ]),
    assigned_at: z.string().nullable(),
    accepted_at: z.string().nullable(),
    ended_at: z.string().nullable(),
    is_assigned_to_current_user: z.boolean(),
})

export type Assignment = ZodInfer<typeof AssignmentSchema>
//Esquema de un item de orden como se obtiene de la API para la vista de staff
export const OrderItemFromApiSchema = z.object({
    id:z.number(),
    name: z.string(),
    office: z.string(),
    quantity: z.number(),
    priority: z.string(),
    status: z.string(),
    description: z.string(),
    images: z.array(ItemImageSchema),
    //Fechas y horas del proceso
    assigned_at: z.string().nullable(),
    resolved_at: z.string().nullable(),
    cancelled_at: z.string().nullable(),
    //informacion de asignacion
    assigned_staff: z.number().nullable(),
    //nombre del staff asignado
    assigned_staff_name: z.string().nullable(),
    //true cuando el item este asignado
    is_assigned_to_current_user: z.boolean(),
    // Asignaciones de RCU Core (puede haber varios técnicos)
    assignments: z.array(AssignmentSchema).default([]),
    //Solución
    solution: z.string().nullable(),
    order: z.object({
        id: z.coerce.string(),
        client_name: z.string(),
        client_office: z.string().optional(),
        client_email: z.string().optional(),
        client_phone: z.string().optional(),
        description: z.string().optional(),
    })
})
export type OrderItemFromApi = ZodInfer<typeof OrderItemFromApiSchema>
export const OrderItemsFromApiSchema = z.array(OrderItemFromApiSchema)
//Esquema de un Item de orden dentro de una orden para Admin
export const AdminOrderItemSchema = z.object({
    id: z.number(),
    name: z.string(),
    office: z.string(),
    quantity: z.number(),
    priority: z.string(),
    status: z.string(),
    description: z.string(),
    images: z.array(ItemImageSchema),
    //Fechas y horas del proceso
    assigned_at: z.string().nullable(),
    resolved_at: z.string().nullable(),
    cancelled_at: z.string().nullable(),
    //Id y nombre del staff asignado
    assigned_staff: z.number().nullable(),
    assigned_staff_name: z.string().nullable(),
    //Asignaciones múltiples de RCU Core
    assignments: z.array(AssignmentSchema).default([]),
    solution: z.string().nullable(),
})
export type AdminOrderItem = ZodInfer<typeof AdminOrderItemSchema>
//Esquema de una orden completa
export const OrderContentSchema = z.object({
    id: z.number(),
    title: z.string(),
    contents: z.string(),
    status: z.string(),
    total: z.number(),
    name:z.string(),
    office: z.string(),
    //Datos de contacto: vacios en ordenes antiguas
    email: z.string().optional(),
    phone: z.string().optional(),
    items: z.array(AdminOrderItemSchema),
})
export type OrderContent = ZodInfer<typeof OrderContentSchema>
//Extrae solo los cuatro niveles de prioridad
const PrioritysSchema = VariablePrioritySchema.omit({variable_priority: true})
export type Prioritys = ZodInfer<typeof PrioritysSchema>