//src/components/admin/orders/OrderList.tsx
import useSWR from "swr"
import type { OrderContent } from '@/types'
import OrderCard from "./OrderCard"
import { useEffect ,useState } from "react"
import IdSearch from "@/components/ui/IdSearch"

type Props = {
    //Estado por el cual filtrar las ordenes
    status: string
}
//Lista de órdenes filtradas por estado, con auto-refresco periódico via SWR
export default function OrderList({status}: Props) {
    //Endpoint interno que devuelve las órdenes según el estado recibido
    //Ordenes de estado actual
    const url = `${import.meta.env.BASE_URL}api/orders/${status}`
    //Función fetcher: pide el endpoint y parsea la respuesta como JSON
    const fetcher = async (url: string): Promise<OrderContent[]> => {
        const response = await fetch(url)

        if (!response.ok) {
            throw new Error(
                `Error al cargar órdenes: HTTP ${response.status}`
            )
        }

        const result: unknown = await response.json()

        if (!Array.isArray(result)) {
            throw new Error("La API no devolvió una lista de órdenes")
        }

        return result as OrderContent[]
    }
    //Configuración de SWR: revalida los datos automaticamente cada 60 segundos
    const config = { refreshInterval: 60 * 1000 }
    //Hook de SWR: obtiene los datos, estado de carga, error y funcion para revalidar manualmente
    const { data, error, isLoading, mutate } = useSWR<OrderContent[]>(url, fetcher, config)
    //ID introducido en el buscador
    const [searchId, setSearchId] = useState("")
    //Resultado de búsqueda global
    const [globalData, setGlobalData] = useState<OrderContent[]>([])
    //Estado de búsqueda global
    const [isSearchingGlobal, setIsSearchingGlobal] = useState(false)
    //Error de búsqueda global
    const [globalSearchError, setGlobalSearchError] = useState(false)
    //Búsqueda global
    useEffect(() => {
        //Si se limpia el buscador
        if (!searchId) {
            setGlobalData([])
            setIsSearchingGlobal(false)
            setGlobalSearchError(false)
            return
        }
        //primero buscar localmente
        const localMatch = data?.some(order => {
            //Buscar por ID de orden
            if (String(order.id) === searchId) {
                return true
            }
            //Buscar por ID de item
            return order.items?.some(item => String(item.id) ===searchId)
        })
        //Si encontramos localmente, no hacemos busqueda global
        if (localMatch) {
            setGlobalData([])
            setIsSearchingGlobal(false)
            setGlobalSearchError(false)
            return
        }
        //busqueda global con debounce
        setIsSearchingGlobal(true)
        setGlobalSearchError(false)
        const timer = setTimeout(async () => {
            try {
                const response = await fetch(`${import.meta.env.BASE_URL}api/orders/search?id=${searchId}`)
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
        //Cancelar debonce si cambia el ID
        return () => clearTimeout(timer)
    }, [searchId, data])

    //Mientras carga por primera vez muetra el mensaje
    if (isLoading && !data) {
        return <p className="text-center">Cargando órdenes...</p>
    }
    //Error de carga
    if (error) {
        return (<p className="text-center text-gray-500">No hay ordenes en este estado</p>)
    }
    if (!data) {
        return null
    }
    //Filtrado local
    const localFilteredData = searchId ? data.filter(order => {
        //Buscar id de orden
        if (String(order.id) === searchId) {
            return true
        }
        //Buscar id de item
        return order.items?.some(
            item => String(item.id) === searchId
        )
    })
    : data
    //Resultado final
    //Si existe coincidencia local uasmos localFilteredData
    //Si no existe usamos globalData
    const filteredData = searchId && localFilteredData.length === 0 ? globalData : localFilteredData
    //Render
    return (
        <div className="row-span-2">
            {/*Buscador*/}
            <IdSearch
                value={searchId}
                onChange={setSearchId}
                placeholder="Buscar orden o item por ID..."
            />
            {/*Buscando globalmente*/}
            {searchId && localFilteredData.length === 0 && isSearchingGlobal && (
                <div className="mb-5 rounded-lg border border-gray-200 bg-white px-6 py-5 text-center shadow-sm">
                    <p className="text-gray-600">
                        Buscando orden o item #{searchId}...
                    </p>
                </div>
            )}
            {/*Error de búsqueda global*/}
            {searchId && localFilteredData.length === 0 && !isSearchingGlobal && globalSearchError && (
                <div className="mb-5 rounded-lg border border-red-200 bg-red-50 px-6 py-5 text-center">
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
                            <p className=" font-semibold text-gray-700">
                                No se encontró ningún resultado
                            </p>
                            <p className="mt-1 text-sm text-gray-500">
                                No existe una orden o item con el ID #{searchId} en el sistema
                            </p>
                        </>
                    ) : (
                        <p className="text-gray-500">
                            No hay ordenes
                        </p>
                    )}
                </div>
            )}
            {/*Resultados*/}
            {filteredData.length > 0 && (
                <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-5">
                    {filteredData.map(order => (
                        <OrderCard
                            key={order.id}
                            order={order}
                            mutate={mutate}
                        />
                    ))}
                </div>
            )}
        </div>
    )
}