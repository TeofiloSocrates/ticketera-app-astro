//src/pages/api/services/[id].ts
import type { APIRoute } from "astro"
//Define el metodo GET de la ruta
export const GET : APIRoute = async ({params}) => {
    //Endpoint perzonalisado del ID para consulta de servicios especificos
    const url = `${import.meta.env.PUBLIC_API_URL}/ticket_services/${params.id}`
    const res = await fetch(url)
    const json = await res.json()
    //Devuelve una respuesta de los servicios de la API
    return new Response(JSON.stringify(json))
}