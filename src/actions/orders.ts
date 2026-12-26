import { OrderItemSchema } from "@/types";
import { calculateTotal, formatOrder } from "@/utils";
import { ActionError, defineAction } from "astro:actions";
import { z } from "astro:schema";

export const orders = {
    //Acción para crear una nueva orden unto a sus items
    createOrder: defineAction({
        accept: "json",
        input: z.object({
            description: z.string().trim().max(2000, {
                message: "La descripción no puede superar los 2000 caracteres."
            }).optional(),
            order: z.array(OrderItemSchema).min(1, {
                message: "Debes agregar al menos un ticket."
            }).max(30, {
                message: "Una orden no puede superar los 30 tickets."
            }),
        }),
        handler: async (input, ctx) => {
            // La creación requiere una sesión OTP de cliente.
            const customerSession = ctx.cookies.get(
                "RCU_CUSTOMER_CREATE_SESSION"
            )?.value;
            if (!customerSession) {
                throw new ActionError({
                    message: "Debes verificar tu identidad antes de crear una orden.",
                    code: "UNAUTHORIZED",
                });
            }
            const internalSecret = import.meta.env.RCU_INTERNAL_API_SECRET;
            const apiBase = import.meta.env.PUBLIC_API_URL_BASE;
            if (!internalSecret || !apiBase) {
                throw new ActionError({
                    message: "La conexión con el servidor no está configurada.",
                    code: "INTERNAL_SERVER_ERROR",
                });
            }
            // Se conserva el cálculo y formato actuales.
            const content = formatOrder(input.order);
            const total = calculateTotal(input.order);
            // Solo se envían los tickets y sus datos.
            // La identidad del cliente se recupera en WordPress
            // mediante la sesión OTP.
            const items = input.order.map(item => ({
                id: item.id,
                name: item.name,
                quantity: item.quantity,
                description: item.description ?? "",
                images: item.images?.map(img => img.id) ?? [],
            }));
            let res: Response;
            try {
                res = await fetch(
                    `${apiBase}/ticketera/v1/api/create-order-with-items`,
                    {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "X-RCU-Internal-Key": internalSecret,
                            "X-RCU-Customer-Session": customerSession,
                        },
                        body: JSON.stringify({
                            content,
                            total,
                            description: input.description ?? "",
                            items,
                        }),
                        cache: "no-store",
                        signal: AbortSignal.timeout(20000),
                    }
                );
            } catch (error) {
                console.error(
                    "[ORDER] Error de conexión con WordPress:",
                    error
                );

                throw new ActionError({
                    message: "No se pudo conectar con el servidor para crear la orden.",
                    code: "INTERNAL_SERVER_ERROR",
                });
            }

            const data = await res.json().catch(() => ({}));

            if (!res.ok) {
                throw new ActionError({
                    message:
                        data?.message ??
                        "No se pudo crear la orden y sus tickets.",
                    code:
                        res.status === 401
                            ? "UNAUTHORIZED"
                            : res.status === 403
                                ? "FORBIDDEN"
                                : "BAD_REQUEST",
                });
            }

            const id = Number(data.id);

            if (!Number.isInteger(id) || id <= 0) {
                throw new ActionError({
                    message: "El servidor no devolvió un identificador válido.",
                    code: "INTERNAL_SERVER_ERROR",
                });
            }

            return {
                message: `Orden creada correctamente. ID: ${id}`,
                orderId: id,
            };
        }
    }),
    //Acción para actualizar el estado general de una orden 
    updateStatus: defineAction({
        //Espera un body json
        accept: 'json',
        //Esquema de validacion del input
        input: z.object({
            status: z.string(),
            id: z.number()
        }),
        handler: async (input, ctx) => {
            //Restringe la accion solo a usuarios con rol 'administrador'
            if(ctx.locals.user.role !== 'administrator' ) {
                throw new ActionError({
                    message: 'Hubo un error al actualizar el item',
                    code: 'BAD_REQUEST'
                })
            }
            //Obtiene el token
            const token = ctx.cookies.get('TICKET_TOKEN')?.value!;
            //Actualiza el estado de la orden via el campo ACF
            const url = `${import.meta.env.PUBLIC_API_URL}/ticket_order/${input.id}`;
            const res = await fetch(url, {
                method: 'PUT',
                headers: {
                    'Content-Type':'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    acf: {
                        status: input.status
                    }
                })
            });
            //Mensaje de error si falla la petición
            if(!res.ok) {
                throw new ActionError({
                    message: 'No tienes permiso sobre este item, o hubo un error al actualizar',
                    code: 'FORBIDDEN'
                })
            }
            //Se descarta el resultado, confirmando una respuesta correcta
            await res.json()
            return {
                message: 'Actualizado Correctamente'
            }
        }
    }),
    //Asignar al item un staff
    assignItem: defineAction({
        //Espera un body JSON
        accept: "json",
        //Solo necesitamos el ID del item
        input: z.object({
            id: z.number()
        }),

        handler: async (input, ctx) => {
            //verifivar rol
            if (ctx.locals.user.role !== "administrator" && ctx.locals.user.role !== "freshcoffee_staff") {
                throw new ActionError({message: "No tienes permisos para asignar este item", code: "FORBIDDEN"});
            }
            //Obtener token
            const token = ctx.cookies.get("TICKET_TOKEN")?.value;
            //Validar token
            if (!token) {
                throw new ActionError({message: "No existe un token de autenticación", code: "UNAUTHORIZED"});
            }
            //Endpoint de asignación
            const url = `${import.meta.env.PUBLIC_API_URL_BASE}/ticketera/v1/api/order-items/${input.id}/assign`;
            //Realizar petición
            const res = await fetch(url, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                }
            });
            //Leer respuesta
            const data = await res.json();
            //Manejar errores del backend
            if (!res.ok) {
                throw new ActionError({message: data?.message ?? "No se puede asigmar el item", code: "BAD_REQUEST"});
            }
            //Respuesta exitosa
            return {
                message: data?.message ?? "Item asignado correctamente",
                itemId: data?.item_id ?? input.id,
                status: data?.status ?? "assigned",
                assignedStaff: data?.assigned_staff ?? null,
                assignedStaffName: data?.assigned_staff_name ?? null
            };
        }
    }),
    // Obtener técnicos disponibles para la administración
    getStaffUsers: defineAction({
        accept: "json",
        input: z.object({}),
        handler: async (_input, ctx) => {
            if (ctx.locals.user.role !== "administrator") {
                throw new ActionError({
                    message: "Solo un administrador puede consultar los técnicos",
                    code: "FORBIDDEN"
                });
            }
            const token = ctx.cookies.get("TICKET_TOKEN")?.value;
            if (!token) {
                throw new ActionError({
                    message: "No existe un token de autenticación",
                    code: "UNAUTHORIZED"
                });
            }
            const url = `${import.meta.env.PUBLIC_API_URL_BASE}/ticketera/v1/api/staff-users`;
            const res = await fetch(url, {
                method: "GET",
                headers: {
                    "Authorization": `Bearer ${token}`
                }
            });
            const data = await res.json();
            if (!res.ok) {
                throw new ActionError({
                    message: data?.message ?? "No se pudo obtener la lista de técnicos",
                    code: res.status === 403 ? "FORBIDDEN" :
                          res.status === 401 ? "UNAUTHORIZED" : "BAD_REQUEST"
                });
            }
            return data;
        }
    }),
    // Asignar un técnico específico a un Item desde administración
    assignStaff: defineAction({
        accept: "json",
        input: z.object({
            id: z.number().int().positive(),
            staff_user_id: z.number().int().positive(),
            notes: z.string().optional()
        }),
        handler: async (input, ctx) => {
            if (ctx.locals.user.role !== "administrator") {
                throw new ActionError({
                    message: "Solo un administrador puede asignar técnicos",
                    code: "FORBIDDEN"
                });
            }
            const token = ctx.cookies.get("TICKET_TOKEN")?.value;
            if (!token) {
                throw new ActionError({
                    message: "No existe un token de autenticación",
                    code: "UNAUTHORIZED"
                });
            }
            const url = `${import.meta.env.PUBLIC_API_URL_BASE}/ticketera/v1/api/order-items/${input.id}/assignments`;
            const res = await fetch(url, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify({
                    staff_user_id: input.staff_user_id,
                    notes: input.notes ?? ""
                })
            });
            const data = await res.json();
            if (!res.ok) {
                throw new ActionError({
                    message: data?.message ?? "No se pudo asignar el técnico",
                    code: res.status === 403 ? "FORBIDDEN" :
                          res.status === 401 ? "UNAUTHORIZED" : "BAD_REQUEST"
                });
            }
            return {
                message: data?.message ?? "Técnico asignado correctamente",
                assignmentId: data?.assignment_id ?? null,
                itemId: data?.item_id ?? input.id,
                staffUserId: input.staff_user_id
            };
        }
    }),
    // Cambiar la prioridad de un ticket. Solo administración.
    updateItemPriority: defineAction({
        accept: "json",
        input: z.object({
            id: z.number().int().positive(),
            priority: z.enum(["Baja", "Normal", "Alta", "Crítica"]),
        }),
        handler: async (input, ctx) => {
            if (ctx.locals.user.role !== "administrator") {
                throw new ActionError({
                    message: "Solo un administrador puede modificar la prioridad.",
                    code: "FORBIDDEN",
                });
            }

            const token = ctx.cookies.get("TICKET_TOKEN")?.value;
            if (!token) {
                throw new ActionError({
                    message: "No existe un token de autenticación.",
                    code: "UNAUTHORIZED",
                });
            }

            const url = `${import.meta.env.PUBLIC_API_URL_BASE}/ticketera/v1/api/order-items/${input.id}/priority`;
            const res = await fetch(url, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`,
                },
                body: JSON.stringify({ priority: input.priority }),
            });

            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                throw new ActionError({
                    message: data?.message ?? "No se pudo actualizar la prioridad.",
                    code: res.status === 401 ? "UNAUTHORIZED" :
                          res.status === 403 ? "FORBIDDEN" : "BAD_REQUEST",
                });
            }

            return {
                message: data?.message ?? "Prioridad actualizada correctamente.",
                itemId: data?.item_id ?? input.id,
                priority: data?.priority ?? input.priority,
            };
        },
    }),
    //Acción para actualizar el estado de un item especifico dentro de la orden 
    updateItemStatus: defineAction({
        //Espera un body json
        accept: 'json',
        //Esquema de validacion del input
        input: z.object({
            status: z.string(),
            id: z.number(),
            solution: z.string().optional()
        }),
        handler: async (input, ctx) => {
            //Permite el acceso a los reles de Adminitrador y a staff
            if(ctx.locals.user.role !== "administrator" && ctx.locals.user.role !== "freshcoffee_staff") {
                throw new ActionError({message: "Hubo un error al actualizar el item", code: "BAD_REQUEST"});
            }
            //Obtiene el token
            const token = ctx.cookies.get('TICKET_TOKEN')?.value!;
            //Validación explicita de que el token exista 
            if (!token) {
                throw new ActionError({message: 'No existe token de autenticacion', code: 'UNAUTHORIZED'});
            }
            //Endpoint especifico para actualizar el estado de un item individual
            const url = `${import.meta.env.PUBLIC_API_URL_BASE}/ticketera/v1/api/order-items/${input.id}/status`;
            //Realizar petición
            const res = await fetch(url, {
                method: 'PUT',
                headers: {
                    'Content-Type':'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    status: input.status,
                    solution: input.solution ?? ''
                })
            });
            //Leer respuesta
            const data = await res.json()
            //Usa el mensaje de error devuelto por API si existe
            if(!res.ok) {
                throw new ActionError({message: data?.message ?? 'No se pudo actualizar el estado', code: 'BAD_REQUEST'});
            }
            //Respuesta
            return {
                message: data?.message ?? "Actualizado Correctamente",
                itemId: data?.item_id ?? input.id,
                itemStatus: data?.item_status ?? input.status,
                orderID: data?.order_id ?? null,
                newOrderStatus: data?.new_order_status ?? null,
                solution: data?.solution ?? null
            };
        }
    }),
    // Aceptar una asignación propia
    acceptAssignment: defineAction({
        accept: "json",
        input: z.object({
            assignmentId: z.number().int().positive()
        }),
        handler: async (input, ctx) => {
            if (
                ctx.locals.user.role !== "administrator" &&
                ctx.locals.user.role !== "freshcoffee_staff"
            ) {
                throw new ActionError({
                    message: "No tienes permisos para aceptar asignaciones",
                    code: "FORBIDDEN"
                });
            }

            const token = ctx.cookies.get("TICKET_TOKEN")?.value;

            if (!token) {
                throw new ActionError({
                    message: "No existe un token de autenticación",
                    code: "UNAUTHORIZED"
                });
            }

            const url = `${import.meta.env.PUBLIC_API_URL_BASE}/ticketera/v1/api/assignments/${input.assignmentId}/accept`;

            const res = await fetch(url, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                }
            });

            const data = await res.json();

            if (!res.ok) {
                throw new ActionError({
                    message: data?.message ?? "No se pudo aceptar la asignación",
                    code: res.status === 403 ? "FORBIDDEN" :
                          res.status === 401 ? "UNAUTHORIZED" : "BAD_REQUEST"
                });
            }

            return {
                message: data?.message ?? "Asignación aceptada correctamente",
                assignmentId: data?.assignment_id ?? input.assignmentId,
                assignmentStatus: "accepted"
            };
        }
    }),
    // Completar la participación de un técnico
    completeAssignment: defineAction({
        accept: "json",
        input: z.object({
            assignmentId: z.number().int().positive()
        }),
        handler: async (input, ctx) => {
            if (
                ctx.locals.user.role !== "administrator" &&
                ctx.locals.user.role !== "freshcoffee_staff"
            ) {
                throw new ActionError({
                    message: "No tienes permisos para completar asignaciones",
                    code: "FORBIDDEN"
                });
            }

            const token = ctx.cookies.get("TICKET_TOKEN")?.value;

            if (!token) {
                throw new ActionError({
                    message: "No existe un token de autenticación",
                    code: "UNAUTHORIZED"
                });
            }

            const url = `${import.meta.env.PUBLIC_API_URL_BASE}/ticketera/v1/api/assignments/${input.assignmentId}/complete`;

            const res = await fetch(url, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                }
            });

            const data = await res.json();

            if (!res.ok) {
                throw new ActionError({
                    message: data?.message ?? "No se pudo completar la participación",
                    code: res.status === 403 ? "FORBIDDEN" :
                          res.status === 401 ? "UNAUTHORIZED" : "BAD_REQUEST"
                });
            }

            return {
                message: data?.message ?? "Participación completada correctamente",
                assignmentId: data?.assignment_id ?? input.assignmentId,
                assignmentStatus: "completed"
            };
        }
    }),
    // Retirar una asignación propia todavía no aceptada
    withdrawAssignment: defineAction({
        accept: "json",
        input: z.object({
            assignmentId: z.number().int().positive()
        }),
        handler: async (input, ctx) => {
            if (
                ctx.locals.user.role !== "administrator" &&
                ctx.locals.user.role !== "freshcoffee_staff"
            ) {
                throw new ActionError({
                    message: "No tienes permisos para retirar asignaciones",
                    code: "FORBIDDEN"
                });
            }

            const token = ctx.cookies.get("TICKET_TOKEN")?.value;

            if (!token) {
                throw new ActionError({
                    message: "No existe un token de autenticación",
                    code: "UNAUTHORIZED"
                });
            }

            const url = `${import.meta.env.PUBLIC_API_URL_BASE}/ticketera/v1/api/assignments/${input.assignmentId}/withdraw`;

            const res = await fetch(url, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                }
            });

            const data = await res.json();

            if (!res.ok) {
                throw new ActionError({
                    message: data?.message ?? "No se pudo retirar la asignación",
                    code: res.status === 403 ? "FORBIDDEN" :
                          res.status === 401 ? "UNAUTHORIZED" : "BAD_REQUEST"
                });
            }

            return {
                message: data?.message ?? "Asignación retirada correctamente",
                assignmentId: data?.assignment_id ?? input.assignmentId,
                assignmentStatus: "removed"
            };
        }
    }),
    // Retirar una asignación mediante administración
    removeAssignment: defineAction({
        accept: "json",
        input: z.object({
            assignmentId: z.number().int().positive(),
            reason: z.string().optional()
        }),
        handler: async (input, ctx) => {
            if (ctx.locals.user.role !== "administrator") {
                throw new ActionError({
                    message: "Solo un administrador puede retirar esta asignación",
                    code: "FORBIDDEN"
                });
            }

            const token = ctx.cookies.get("TICKET_TOKEN")?.value;

            if (!token) {
                throw new ActionError({
                    message: "No existe un token de autenticación",
                    code: "UNAUTHORIZED"
                });
            }

            const url = `${import.meta.env.PUBLIC_API_URL_BASE}/ticketera/v1/api/assignments/${input.assignmentId}/remove`;

            const res = await fetch(url, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify({
                    reason: input.reason ?? ""
                })
            });

            const data = await res.json();

            if (!res.ok) {
                throw new ActionError({
                    message: data?.message ?? "No se pudo retirar la asignación",
                    code: res.status === 403 ? "FORBIDDEN" :
                          res.status === 401 ? "UNAUTHORIZED" : "BAD_REQUEST"
                });
            }

            return {
                message: data?.message ?? "Asignación retirada por administración",
                assignmentId: data?.assignment_id ?? input.assignmentId,
                assignmentStatus: "removed"
            };
        }
    })
};