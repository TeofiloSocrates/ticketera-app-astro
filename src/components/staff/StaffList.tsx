//src/components/staff/StaffList.tsx
import useSWR from "swr"
import { useEffect, useState } from "react"
import type { OrderItemFromApi } from '@/types'
import OrderItemCard from "./OrderItemCard"
import IdSearch from "../ui/IdSearch"

type Props = {
    //Estado por el cual filtrar los items
    status: string
}
//Lista de items filtraddos por estado
export default function StaffList({status}: Props) {
    //Endpoint interno que devuelve los items según el estado recibido
    //Items del estado actual
    const url = `${import.meta.env.BASE_URL}api/staff/order-items?status=${status}`
    const fetcher = (url: string) => fetch(url).then(res => res.json())
    const config = { refreshInterval: 60 * 1000 }
    const { data, error, isLoading, mutate } = useSWR<OrderItemFromApi[]>(url, fetcher, config)
    //Texto introducido en el buscador
    const [searchId, setSearchId] = useState("")
    //Resultado obtenido mediante búsqueda global
    const [globalData, setGlobalData] = useState<OrderItemFromApi[]>([])
    //Estado de búsqueda global
    const [isSearchingGlobal, setIsSearchingGlobal] = useState(false)
    //Error de búsqueda global
    const [globalSearchError, setGlobalSearchError] = useState(false)
    //Busqueda global
    useEffect(() => {
        //Si no hay ID escrito, limpiar búsqueda global
        if (!searchId) {
            setGlobalData([])
            setIsSearchingGlobal(false)
            setGlobalSearchError(false)
            return
        }
        //Primero buscamos en los datos locales
        const localMatch = data?.some(item => String(item.id) === searchId || String(item.order.id) === searchId)
        //Si existe localmente, no necesitamos consultar WordPress
        if (localMatch) {
            setGlobalData([])
            setIsSearchingGlobal(false)
            setGlobalSearchError(false)
            return
        }
        //DEBOUNCE
        setIsSearchingGlobal(true)
        setGlobalSearchError(false)
        const timer = setTimeout(async () => {
            try {
                const response = await fetch(`${import.meta.env.BASE_URL}api/staff/search-order-items?id=${searchId}`)
                if (!response.ok) {
                    throw new Error("No se pudo realizar la búsqueda global")
                }
                const result = await response.json()
                if (Array.isArray(result)) {
                    setGlobalData(result)
                } else {
                    setGlobalData([])
                }
            } catch (error) {
                console.error("Error en búsqueda global:", error)
                setGlobalData([])
                setGlobalSearchError(true)
            } finally {
                setIsSearchingGlobal(false)
            } 
        }, 400)
        //Cancelar petición pendiente si cambia el ID
        return () => clearTimeout(timer)
    }, [searchId, data])
    //Primera carga de la pagina
    if(isLoading) {
        return 'Cargando Items...'
    }
    if (error) {
        return (<p className="text-center text-red-500">No se pudieron cargar los items</p>)
    }
    if (!data) {
        return null
    }
    //Filtrado local
    const localFilteredData = searchId ? data.filter(item => String(item.id) === searchId || String(item.order.id) === searchId) : data
    //Resultado final
    //Si encontramos resultados locales, usar esos datos
    //Si no encontramos resultados locales usar datos de búsqueda global
    const filteredData = searchId && localFilteredData.length === 0 ? globalData : localFilteredData
    //Render
    return (
        <div className="row-span-2">
            {/*buscador*/}
            <IdSearch
                value={searchId}
                onChange={setSearchId}
                placeholder="Buscar item u orden por ID..."
            />
            {/*Buscando Globalmente*/}
            {searchId && localFilteredData.length === 0 && isSearchingGlobal && (
                <div className="mb-5 rounded-lg border border-gray-200 bg-white px-6 py-5 text-center shadow-sm">
                    <p className="text-gray-600">
                        Buscando item u orden #{searchId}...
                    </p>
                </div>
            )}
            {/*Error de búsqueda global*/}
            {searchId && localFilteredData.length === 0 && !isSearchingGlobal && globalSearchError && (
                <div className="mb-5 rounded-lg border border-red-200 bg-red-50 px-6 py.5 text-center">
                    <p className="font-semibold text-red-700">
                        No se pudo realizar la búsqueda
                    </p>
                    <p className="mt-1 text-sm text-red-600">
                        Intenta nuevamente.
                    </p>
                </div>
            )}
            {/*Sin resultados*/}
            {!isSearchingGlobal && !globalSearchError && filteredData.length === 0 && (
                <div className="rounded-lg border border-gray-200 bg-white px-6 py-8 text-center shadow-sm">
                    {searchId ? (
                        <>
                            <p className="font-semibold text-gray-700">
                                No se encontró ningún resultado
                            </p>
                            <p className="mt-1 text-sm text-gray-500">
                                No existe un item u orden con el ID #{searchId} en las áreas disponibles
                            </p>
                        </>
                    ) : (
                        <p className="text-gray-500">
                            No hay items
                        </p>
                    )}
                </div>
            )}
            {/*Resultados*/}
            {filteredData.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                    {filteredData.map(item => (
                        <OrderItemCard
                            key={item.id}
                            item={item}
                            mutate={mutate}
                        />
                    ))}
                </div>
            )}
        </div>
    )
}