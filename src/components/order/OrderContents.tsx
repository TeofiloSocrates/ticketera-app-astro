import { useOrderStore } from "@/stores/order"
import ProductDetails from "./ProductDetails"
import { calculateTotal } from "@/utils"
import SubmitOrderForm from "./SubmitOrderForm"

export default function OrderContents() {
    const { order } = useOrderStore()
    const total = calculateTotal(order)

    return (
        <>
            {order.length === 0 ? (
                <p className="my-10 text-center text-xl">La orden está vacía</p>
            ) : (
                <>
                    <h2 className="text-2xl font-bold text-gray-900">Tickets de la orden</h2>
                    {order.map(item => (
                        <ProductDetails key={item.key} item={item} />
                    ))}
                    <p className="mt-5 text-right text-xl font-bold">
                        Total de tickets: {total}
                    </p>
                    <SubmitOrderForm />
                </>
            )}
        </>
    )
}
