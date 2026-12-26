import { AddServiceActionSchema, EditProductActionSchema } from "@/types/product.action.schema";
import { ActionError, defineAction } from "astro:actions";
import { z } from "astro:schema";
import { verifySession } from "@/auth/dal";

async function requireAdministrator(token?: string) {
    if (!token) {
        throw new ActionError({
            message: "Debes iniciar sesión para realizar esta operación.",
            code: "UNAUTHORIZED",
        });
    }
    const {user} = await verifySession(token);
    if (!user) {
        throw new ActionError({
            message: "La sesión no es válida o ha caducado.",
            code: "UNAUTHORIZED",
        });
    }
    if (user.role !== "administrator") {
        throw new ActionError({
            message: "No tienes permiso pra realizar esta operación.",
            code: "FORBIDDEN",
        });
    }
}
export const products = {
    //Acción para crear un nuevo servicio
    addProduct: defineAction({
        //Recibe los datos en forma de formulario
        accept: 'form',
        //Esquema de validacion
        input: AddServiceActionSchema,
        handler: async (input, ctx) => {
            const token = ctx.cookies.get("TICKET_TOKEN")?.value;
            await requireAdministrator(token);
            //Construye el body de la petición
            const body = {
                title: input.title,
                ticket_categories: input.ticket_category,
                featured_media: input.featured_media,
                status: 'publish',
                //Si el servicio tiene prioridad variable, define un valor por cada nivel de prioridad
                ...(input.variable_priority === "true" ? {
                acf: {
                    variable_priority: input.variable_priority,
                    baja: {
                    priority: 'Baja',
                    priority_value: input.baja
                    },
                    mediana: {
                    priority: 'Mediana',
                    priority_value: input.mediana
                    },
                    alta: {
                    priority: 'Alta',
                    priority_value: input.alta
                    },
                    critica: {
                    priority: 'Critica',
                    priority_value: input.critica
                    },
                },
                //Si no tiene prioridad variable, usa un valor para prioridad
                } : {
                    acf: {
                        variable_priority: input.variable_priority, 
                        priority: input.priority
                    }
                })
            }
            //Obtiene el token de autenticación desde la cookie
            //const token = ctx.cookies.get('TICKET_TOKEN')?.value
            //Envia la petición para crear el nuevo servicio
            const url = `${import.meta.env.PUBLIC_API_URL}/ticket_services`
            const res = await fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(body)
            })
            //Se descarta la respuesta, no se valida el res.ok
            await res.json()
            //Mensaje de confirmación
            return {
                message: 'Creado Correctamente'
            }
        }
    }),
    //Acción para actualizar un servicio existente
    updateProduct: defineAction({
        //Recibe los datos en forma de formulario
        accept: 'form',
        //Esquema de validación
        input: EditProductActionSchema,
        handler: async (input, ctx) => {
            const token = ctx.cookies.get("TICKET_TOKEN")?.value;
            await requireAdministrator(token);
            //Construye el body de la petición
            const body = {
                title: input.title,
                ticket_categories: input.ticket_category,
                featured_media: input.featured_media,
                status: 'publish',
                //Si el servicio tiene prioridad variable, define un valor por cada nivel de prioridad
                ...(input.variable_priority === "true" ? {
                acf: {
                    variable_priority: input.variable_priority,
                    baja: {
                    priority: 'Baja',
                    priority_value: input.baja
                    },
                    mediana: {
                    priority: 'Mediana',
                    priority_value: input.mediana
                    },
                    alta: {
                    priority: 'Alta',
                    priority_value: input.alta
                    },
                    critica: {
                    priority: 'Critica',
                    priority_value: input.critica
                    },
                },
                //Si no tiene prioridad variable, usa un valor para prioridad
                } : {
                    acf: {
                        variable_priority: input.variable_priority, 
                        priority: input.priority
                    }
                })
            }
            //Obtiene el token de autentificación desde cookie
            //const token = ctx.cookies.get('TICKET_TOKEN')?.value
            //Envia una petición para actualizar un servicio usando el ID del servicio de la URL
            const url = `${import.meta.env.PUBLIC_API_URL}/ticket_services/${input.id}`
            const res = await fetch(url, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(body)
            })
            //Se descarta la respuesta, no se valida el res.ok
            await res.json()
            //Mensaje de confirmación
            return {
                message: 'Actualizado Correctamente'
            }
        }
    }),
    //Acción para eliminar un servicio por ID
    deleteProduct: defineAction({
        //Recibe los datos en forma de formulario
        accept: 'json',
        //Esquema de validación
        input: z.object({
            id: z.number().min(1, {message: 'ID no valido'})
        }),
        handler: async (input, ctx) => {
            const token = ctx.cookies.get("TICKET_TOKEN")?.value;
            await requireAdministrator(token);
            //Obtiene el token de autenticación desde cookie
            //const token = ctx.cookies.get('TICKET_TOKEN')?.value
            //Envia la peticion con el metodo DELETE para elimiar un servicio usando el ID del servicio de la url
            const url = `${import.meta.env.PUBLIC_API_URL}/ticket_services/${input.id}`
            const res = await fetch(url, {
                method: 'DELETE',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                }
            })
            //Se descarta la respuesta, no se valida el res.ok
            await res.json()
            //Mensaje de confirmación
            return {
                message: 'Eliminado Correctamente'
            }
        }
    })
}