import { TicketIcon, ShoppingBagIcon } from '@heroicons/react/24/outline'
import { useOrderStore } from '@/stores/order'
//Boton que abre el panel del ticket
export default function ShowOrderButton() {
    const {toggleOrderDrawer, order} = useOrderStore()
    //Suma la cantidad total de todos los items del pedido
    const totalItems = order.reduce((total, item) => total + item.quantity ,0)
    return (
        <button
            type='button'
            className='cursor-pointer p-4 flex items-center'
            onClick={toggleOrderDrawer}
        >
            <TicketIcon className='size-8 text-gray-800'/>
            {totalItems}
        </button>
    )
}