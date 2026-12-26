//src/pages/api/staff/order-items.ts
import type { APIRoute } from "astro"
//Define el emtodo GET
export const GET: APIRoute = async({url, cookies, request}) => {
    //Obtiene el estado para filtrar los items de las ordenes
    const status = url.searchParams.get('status')
    //Obtiene el token
    const token = cookies.get('TICKET_TOKEN')?.value ?? ''
    //Contruye la URl del endpoint protegido
    const apiUrl = new URL(`${import.meta.env.PUBLIC_API_URL_BASE}/ticketera/v1/api/my-order-items`)
    if(status) apiUrl.searchParams.set('status', status)
    //Se realiza una solicitud de verificacion
    const res = await fetch(apiUrl.toString(), {
        headers: {
            'Authorization': `Bearer ${token}`,
            'Cookie': request.headers.get('cookie') ?? ''
        }
    })
    const text = await res.text()
    let json: unknown
    try {
        json = JSON.parse(text)
    } catch {
        console.error("wordpress no devovlvió JSON")
        console.error("status:", res.status)
        console.error("Respuesta de wordpress:", text)
        return new Response(
            JSON.stringify({
                error: "Wordpress no devolvió una respuesta JSON válida",
                status: res.status,
                details: text,
            }),
            {
                status: 502,
                headers: {
                    'Content-Type': 'application/json'
                }
            }
        )
    }
    //Devuelve la respuesta del cliente
    return new Response(JSON.stringify(json), {
        status: res.status,
        headers: { 'Content-Type': 'application/json'}
    })
}