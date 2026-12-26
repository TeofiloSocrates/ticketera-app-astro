import type { OrderItem } from '@/types'
import { XCircleIcon } from '@heroicons/react/24/outline'
import { useOrderStore } from '@/stores/order'

type Props = { item: OrderItem }

export default function ProductDetails({ item }: Props) {
    const { deleteItem } = useOrderStore()

    return (
        <article className="mt-5 space-y-3 border-t border-gray-200 bg-white p-4 shadow">
            <div className="flex items-start justify-between gap-3">
                <div>
                    <p className="text-xl font-bold">{item.name}</p>
                    <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
                        Ticket independiente · Cantidad: 1
                    </p>
                </div>
                <button
                    className="shrink-0 cursor-pointer"
                    type="button"
                    onClick={() => deleteItem(item)}
                    aria-label={`Quitar ${item.name} de la orden`}
                >
                    <XCircleIcon className="h-8 w-8 text-red-600" />
                </button>
            </div>
            {item.description && (
                <p className="whitespace-pre-line text-sm italic text-gray-700">
                    {item.description.replace(/<br\s*\/?>/gi, '\n')}
                </p>
            )}
            {item.images.length > 0 && (
                <p className="text-xs text-gray-500">{item.images.length} imagen(es) adjunta(s)</p>
            )}
        </article>
    )
}
