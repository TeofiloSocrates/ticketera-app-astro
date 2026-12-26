//src/middleware.ts
import { defineMiddleware } from "astro:middleware";
import { verifySession } from "./auth/dal";

//Middleware global de autentificación/autorizacion: protege las rutas segun el rol de usuario
export const onRequest = defineMiddleware( async (ctx, next) => {
    const base = import.meta.env.BASE_URL; // ej: "/app/"
    const { pathname } = ctx.url

    //Quita el prefijo base antes de evaluar el tipo de ruta
    const path = pathname.startsWith(base)
        ? '/' + pathname.slice(base.length)
        : pathname

    //Determina si la ruta acual requiere estar autenticado
    const isAdminRoute = path.startsWith('/admin')
    const isOrderRoute = path.startsWith('/order')
    const isStaffRoute = path.startsWith('/staff')
    const isOrderActionRoute = path.startsWith('/_actions/orders')
    const isProtected = isAdminRoute || isOrderRoute || isStaffRoute || isOrderActionRoute

    //Si la ruta no esta protegida, continua sin verificar sesíon
    if(!isProtected) return next();

    //Verifica el token de la cookie contra la API
    const token = ctx.cookies.get('TICKET_TOKEN')?.value ?? ''
    const { user } = await verifySession(token)

    //Sin sesion valida, redirige al inicio
    if(!user) {
        return Response.redirect(new URL(base, ctx.url), 302)
    }

    //Guarda el usuario en ctx.loclas para que este disponible en paginas o acciones posteriores
    ctx.locals.user = user
    const { role } = user

    //Administrador
    if(role === 'administrator') {
        return next()
    }
    //Cliente
    if(role === 'freshcoffee_customer') {
        if(isAdminRoute) {
            ctx.cookies.delete('TICKET_TOKEN', {
                path: '/'
            })
            return Response.redirect(new URL(base, ctx.url), 302)
        }
        return next()
    }
    //Staff
    if(role === 'freshcoffee_staff') {
        if(isAdminRoute) {
            return new Response('No tienes permiso para acceder al panel de administracion', {status: 403})
        }
        if(isOrderRoute) {
            return new Response('No tiene permiso para realizar pedidos', {status: 403})
        }
        return next()
    }
    //Cualquier otro rol no contemplado, acceso denegado por defecto
    return new Response('Rol no permitido', {status: 403})
})