//src/pages/api/satff/search-order-items.ts
import type { APIRoute } from "astro"

export const GET: APIRoute = async ({url, cookies}) => {
    const id = url.searchParams.get("id")
    if (!id || !/^\d+$/.test(id)) {
        return new Response(
            JSON.stringify({
                error: "ID no válido"
            }),
            {
                status: 400,
                headers: {
                    "Content-Type": "application/json"
                }
            }
        )
    }
    const token = cookies.get("TICKET_TOKEN")?.value ?? ""
    if (!token) {
        return new Response(
            JSON.stringify({
                error: "No autenticado"
            }),
            {
                status: 401,
                headers: {
                    "Content-Type": "application/json"
                }
            }
        )
    }
    const apiUrl = new URL(`${import.meta.env.PUBLIC_API_URL_BASE}/ticketera/v1/api/search-order-items`)
    apiUrl.searchParams.set("id", id)
    try {
        const res = await fetch(apiUrl.toString(), {
            method: "GET",
            headers: {
                "Authorization": `Bearer ${token}`,
                "Content-Type": "application/json"
            }
        })
        const text = await res.text()
        let json: unknown
        try {
            json = JSON.parse(text)
        } catch {
            console.error("WordPress no devolvió JSON válido")
            console.error("Status:", res.status)
            console.error("Respuesta:", text)

            return new Response(
                JSON.stringify({
                    error: "WordPress no devolvió una respuesta JSON válida",
                    status: res.status,
                    details: text
                }),
                {
                    status: 502,
                    headers: {
                        "Content-Type": "application/json"
                    }
                }
            )
        }
        return new Response(
            JSON.stringify(json),
            {
                status: res.status,
                headers: {
                    "Content-Type": "application/json"
                }
            }
        )
    } catch (error) {
        console.error("Error al buscar item globalmente:", error)
        return new Response(
            JSON.stringify({
                error: "No se pudo conectar con WorPress"
            }),
            {
                status: 502,
                headers: {
                    "Content-Type": "application/json"
                }
            }
        )
    }
}