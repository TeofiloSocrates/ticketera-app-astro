//src/actions/auth.ts
import { guestCredentials, verifySession } from "@/auth/dal";
import { nullToEmptyString } from "@/utils";
import { ActionError, defineAction } from "astro:actions";
import { z } from "astro:schema";

const requestToken = async (credentials: { username: string; password: string }) => {
    let res: Response;

    try {
        const authUrl = import.meta.env.AUTH_URL;

        if (!authUrl) {
            throw new Error("La variable AUTH_URL no está configurada.");
        }

        res = await fetch(authUrl, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Accept": "application/json",
            },
            body: JSON.stringify(credentials),
            signal: AbortSignal.timeout(8000),
        });
    } catch (error) {
        console.error("[AUTH] Error de conexión con WordPress:", error);

        throw new ActionError({
            code: "INTERNAL_SERVER_ERROR",
            message: "No se puede conectar con el servicio de autenticación.",
        });
    }

    const contentType = res.headers.get("content-type") || "";
    const responseText = await res.text();

    let data: any = null;

    try {
        data = JSON.parse(responseText);
    } catch {
        console.error("[AUTH] WordPress no devolvió JSON:", {
            status: res.status,
            contentType,
            responsePreview: responseText.slice(0, 300),
        });

        throw new ActionError({
            code: "INTERNAL_SERVER_ERROR",
            message: "WordPress devolvió una respuesta inválida. Revisa el servicio de autenticación.",
        });
    }

    if (!res.ok || typeof data?.token !== "string" || !data.token) {
        console.error("[AUTH] WordPress rechazó la autenticación:", {
            status: res.status,
            code: data?.code,
            message: data?.message,
        });

        if (data?.code === "[jwt_auth] invalid_username") {
            throw new ActionError({
                code: "UNAUTHORIZED",
                message: "El usuario no existe.",
            });
        }

        if (data?.code === "[jwt_auth] incorrect_password") {
            throw new ActionError({
                code: "UNAUTHORIZED",
                message: "La contraseña es incorrecta.",
            });
        }

        throw new ActionError({
            code: res.status === 401 || res.status === 403
                ? "UNAUTHORIZED"
                : "INTERNAL_SERVER_ERROR",
            message: res.status === 401 || res.status === 403
                ? "No se pudo autenticar al usuario."
                : "No se pudo completar el inicio de sesión.",
        });
    }

    return data.token as string;
};
const setTicketCookie = (ctx: Parameters<Parameters<typeof defineAction>[0]["handler"]>[1], token: string,) => {
    ctx.cookies.set("TICKET_TOKEN", token, {
        httpOnly: true,
        secure: import.meta.env.PROD,
        sameSite: "strict",
        path: "/",
        maxAge: 60 *60 *24 * 7,
    });
};
const validateToken = async (token: string) => {
    const { user } = await verifySession(token);
    if (!user) {
        throw new ActionError({
            code: "UNAUTHORIZED",
            message: "No se pudo validar la sesión con WordPress.",
        });
    }
    return user;
};
export const auth = {
    //Acción para iniciar sesión como invitado
    signInAsGuest: defineAction({
        //Llamar al endponit de autentificación usando las credenciales predifinidas de invitado
        handler: async (_, ctx) => {
            const token = await requestToken(guestCredentials);
            await validateToken(token);
            setTicketCookie(ctx, token);
            return true;
        },
    }),
    //Acción para iniciar sesíon con un usuario y contraseña
    signIn: defineAction({
        //Acción que espera los datos enviados como formulario
        accept: 'form',
        //Esquema de validación del input con Zod
        input: z.object({
            //Preprocesa los datos ingresados antes de validar
            username: z.preprocess(
                nullToEmptyString,
                z.string().min(1, {message: 'El usuario no puede estar vacío.'}),
            ),
            password: z.preprocess(
                nullToEmptyString,
                z.string().min(1, {message: 'El contraseña no puede estar vacía.'}),
            ),
        }),
        handler: async (input, ctx) => {
            const token = await requestToken(input);
            const user = await validateToken(token);
            setTicketCookie(ctx, token);
            return {
                role: user.role,
            };
        },
    }),
    //Accion para cerrar sesión, elimina el cookie del token
    signOut: defineAction({
        handler: ( _, ctx) => {
            ctx.cookies.delete('TICKET_TOKEN', {
                path: '/',
                secure: import.meta.env.PROD,
                sameSite: "strict",
            });
            return true;
        },
    }),
};