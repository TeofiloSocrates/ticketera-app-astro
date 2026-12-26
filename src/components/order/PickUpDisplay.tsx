//src/components/order/PickUpDsiplay.tsx
import useSWR from "swr"
import type { OrderContent } from "@/types"
import { orderStatusOptions } from "@/utils/constants"
import { formatDateTime } from "@/utils/date"
import { useState } from "react"
//Estados Finales
type PickupFilter = "all" | "closed" | "cancelled"
//Muestra las ordenes ya resultas/listas para retirar, refrescando cada 5 segundos
export default function PickUpDisplay() {
    const [filter, setFilter] = useState<PickupFilter>("all")
    //Endpoint que devuelve las últimas 5 ordenes son estado resulto
    const url = `${import.meta.env.BASE_URL}api/orders/${filter}?per_page=6`
    const fetcher = () => fetch(url).then(res => {
        if (!res.ok) throw new Error("No se pudieron obtener las órdenes")
            return res.json()
    })
    //Refresca los datos automaticamente cada 5 segundos
    const config = {refreshInterval: 1000 * 5}
    const { data, isLoading, error } = useSWR<OrderContent[]>(url, fetcher, config)
    //Filtros del boton para las ultimas ordenes
    const filters: {value: PickupFilter; label: string}[] = [
        {value: "all", label: "Ver todos"},
        {value: "closed", label: "Cerrado"},
        {value: "cancelled", label: "Cancelado"},
    ]

    return (
        <div className="w-full space-y-6">
            <div className="flex flex-wrap justify-center gap-2">
                {filters.map(option => (
                    <button
                        key={option.value}
                        type="button"
                        onClick={() => setFilter(option.value)}
                        className={`rounded-md px-4 py-2 text-sm font-semibold transition ${filter === option.value ? "bg-orange-600 text-white" : "bg-orange-100 text-orange-800 hove:bg-orange-200"}`}
                    >
                        {option.label}
                    </button>
                ))}
            </div>
            {isLoading && <p className="text-center">Cargando...</p>}
            {error && <p className="text-center text-red-600">No se pudieron cargar las órdenes</p>}
            {!isLoading && !error && data && (
                data.length === 0 ? <p className="text-center">No hay órdenes para este filtro.</p>
                : (
                    <div className="grid grid-cols-1 gap-5 w-full">
                        {data.map(order => (
                            <div key={order.id} className="shadow p-5 border-gray-300 border">
                                <p className="text font-bold">ID: {order.id}</p>
                                <p className="text font-bold">Nombre - Oficina: {order.name} - {order.office}</p>
                                <p className="text font-bold">Estado: {orderStatusOptions.find(s => s.value === order.status)?.label ?? order.status}</p>
                                <p className="text font-bold">Items:</p>
                                <table className="w-full mt-2 border-black/10 rounded-md overflow-hidden text-sm">
                                    <colgroup>
                                        <col className="w-[20%]"/>
                                        <col className="w-[38%]"/>
                                        <col className="w-[20%]"/>
                                        <col className="w-[22%]"/>
                                    </colgroup>
                                    <thead className="bg-gray-100">
                                        <tr>
                                            <th className="text-left font-semibold text-gray-700 p-2 border-b border-black/10">Servicio</th>
                                            <th className="text-left font-semibold text-gray-700 p-2 border-b border-black/10">Descripción y Solución</th>
                                            <th className="text-left font-semibold text-gray-700 p-2 border-b border-black/10">Asignado</th>
                                            <th className="text-left font-semibold text-gray-700 p-2 border-b border-black/10">Fechas y Horas</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-black/5">
                                        {order.items.map(item => (
                                            <tr key={item.id}>
                                                <td className="p-2 align-top font-medium text-gray-700">{item.name}</td>
                                                <td className="p-2 align-top text-gray-600 whitespace-pre-line">
                                                    <div>
                                                        <span className="font-bold">Descripción: </span>
                                                        <span className="italic">{item.description || 'El ítem no tiene una descripción'}</span>
                                                    </div>
                                                    <div>
                                                        <span className="font-bold">Solución: </span>
                                                        <span className="italic">{item.solution || 'Al ítem no se le asigno una solución'}</span>
                                                    </div>
                                                </td>
                                                <td className="p-2 align-top justify-center text-gray-600 whitespace-pre-line">
                                                    {item.assigned_staff_name}
                                                </td>
                                                <td className="p-2 align-top justify-center text-gray-600 whitespace-pre-line">
                                                    <div>Aceptado: {formatDateTime(item.assigned_at)}</div>
                                                    <div>{item.status === "cancelled" ? "Cancelado" : "Resuelto"}: {formatDateTime(item.resolved_at)}</div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ))}
                    </div>
                )
            )}
        </div>
    )
}