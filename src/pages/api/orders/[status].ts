//src/pages/api/orders/[status].ts
import type { APIRoute } from "astro";
import { verifySession } from "@/auth/dal";

const ALLOWED_STATUSES = [
    "pending",
    "assigned",
    "in_progress",
    "resolved",
    "closed",
    "cancelled",
    "all",
    "finished",
] as const;
const MAX_PER_PAGE = 100;
const jsonResponse = (data: unknown, status = 200,) => new Response(JSON.stringify(data), {
    status,
    headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
    },
});
//Define el metodo GETde la API
export const GET: APIRoute = async({ params, request, cookies }) => {
    //Comprobar que existe una sesión
    const token = cookies.get("TICKET_TOKEN")?.value;
    if (!token) {
        return jsonResponse({ message: "Debes iniciar sesión."}, 401);
    }
    //Validar la sesión con WordPress.
    const { user } = await verifySession(token);
    if (!user) {
        return jsonResponse({ message: "La sesión no es válida o no pudo verificarse."}, 401);
    }
    //Autorizar exclusivamente los roles permitidos
    if (!["administrator", "freshcoffee_staff"].includes(user.role)) {
        return jsonResponse({ message: "No tienes permiso para consultar las órdenes."}, 403);
    }
    //Validar el estado solicitado
    const status = params.status;
    if (!status || !(ALLOWED_STATUSES as readonly string[]).includes(status)) {
        return jsonResponse({ message: "Estado no válido." }, 400);
    }
    //Validar la paginación
    const query = new URL(request.url).searchParams;
    const rawPerPage = query.get("per_page");
    let perPage = 100;
    if (rawPerPage !== null) {
        if (!/^\d+$/.test(rawPerPage)) {
            return jsonResponse({ message: "El parámetor per_page debe ser un número entero."}, 400);
        }
        perPage = Number(rawPerPage);
        if (!Number.isSafeInteger(perPage) || perPage < 1 || perPage > MAX_PER_PAGE) {
            return jsonResponse({ message: `per_page debe estar entre 1 y ${MAX_PER_PAGE}.`}, 400);
        }
    }
    //Consultar WordPress reenviando el JWT
    try {
        const baseUrl = import.meta.env.SITE_URL;
        if (!baseUrl) {
            console.error("Falta configurar SITE_URL.");
            return jsonResponse({ message: "El servicio de órdenes no está configurado."}, 500);
        }
        const url = new URL("wp-json/ticketera/v1/api/filter-orders", baseUrl);
        url.searchParams.set("status", status);
        url.searchParams.set("per_page", String(perPage));
        const res = await fetch(url, {
            method: "GET",
            headers: {
                Authorization: `Bearer ${token}`,
                Accept: "application/json",
            },
            signal: AbortSignal.timeout(10000),
            cache: "no-store",
        });
        if (!res.ok) {
            console.error("WordPress rechazó la consulta de órdenes. HTTP:", res.status);
            if (res.status === 401 || res.status === 403) {
                return jsonResponse({ message: "WordPress no autorizó la consulta."}, res.status);
            }
            return jsonResponse({ message: "No se pudieron consultar las órdenes."}, 502);
        }
        const contentType = res.headers.get("content-type") ?? "";
        if (!contentType.includes("application/json")) {
            console.error("WordPress devolvió una respuesta no JSON.");
            return jsonResponse({ message: "Respuesta inválida del servicio de órdenes."}, 502);
        }
        const data: unknown = await res.json();
        if (!Array.isArray(data)) {
            return jsonResponse({ message: "Formato de respuesta de órdenes no válido."}, 502);
        }
        return jsonResponse(data);
    } catch (error) {
        console.error("Error al consultar las órdenes:", error instanceof Error ? error.message : "Error desconocido");
        return jsonResponse({ message: "El servicio de órdenes no está disponible."}, 502);
    }
};