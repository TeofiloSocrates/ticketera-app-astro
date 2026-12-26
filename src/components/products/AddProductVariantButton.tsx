//src/components/products/AddProductVariantButon.tsx
import { useOrderStore } from '@/stores/order'
import type { SelectedService } from '@/types'
import { toast} from 'react-toastify'
type Props = {
    service: SelectedService
}
//Botón simle "+" para agragar una variante de servicio ya resuelto al carrito
export default function AddProductVariantButton({service}: Props) {
    const { addItem } = useOrderStore()
    const handleClick = () => {
        addItem(service)
        toast.success('Agregado correctamente')
    }
    return (
        <button
            type="button"
            className="bg-black hover:bg-orange-400 text-lg text-white w-full p-3 uppercase font-bold cursor-pointer rounded-xl leading-2"
            onClick={handleClick}>
                +
        </button>
    )
}