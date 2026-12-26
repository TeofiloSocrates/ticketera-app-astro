//src/pages/api/reports.ts
import type { APIRoute } from "astro";
export const GET: APIRoute = async ({request, cookies}) => {
    try {
        const token = cookies.get("TICKET_TOKEN")?.value;
        if (!token) {
            return new Response(
                JSON.stringify({
                    message: "No autenticado",
                }), 
                {
                    status: 401,
                    headers: {
                        "Content-Type": "application/json",
                    },
                }
            );
        }
        const url = new URL(request.url);
        const apiBase = import.meta.env.PUBLIC_API_URL_BASE;
        const params = new URLSearchParams();
        const allowedParams = [
            "from",
            "to",
            "category",
            "service",
            "priority",
            "type",
            "group_by"
        ];
        for (const param of allowedParams) {
            const value = url.searchParams.get(param);
            if (value !== null && value !== "") {
                params.set(param, value);
            }
        }
        const apiUrl = `${apiBase}/ticketera/v1/api/reports?${params.toString()}`;
        const response = await fetch(apiUrl , {
            method: "GET",
            headers: {
                Authorization: `Bearer ${token}`,
                Accept: "application/json",
            },
        });
        const text = await response.text();
        let data: unknown;
        try {
            data = JSON.parse(text);
        } catch {
            return new Response(
                JSON.stringify({
                    message: "La API de WordPresss devolvió una respueta no válida",
                    details: text.substring(0, 500),
                }),
                {
                    status: 502,
                    headers: {
                        "Content-Type": "application/json",
                    },
                }
            );
        }
        if (!response.ok) {
            return new Response(
                JSON.stringify(data),
                {
                    status: response.status,
                    headers: {
                        "Content-Type": "application/json",
                    },
                }
            );
        }
        return new Response(
            JSON.stringify(data),
            {
                status: 200,
                headers: {
                    "Content-Type": "application/json",
                },
            }
        );
    } catch (error) {
        console.error("Error en /api/reports:", error);
        return new Response(
            JSON.stringify({
                message: "Error interno al obtener el reporte.",
            }),
            {
                status: 500,
                headers: {
                    "Content-Type": "application/json",
                },
            }
        );
    }
};