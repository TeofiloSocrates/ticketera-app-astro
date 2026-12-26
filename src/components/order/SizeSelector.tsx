import { Radio, RadioGroup } from '@headlessui/react'
import { useOrderStore } from '@/stores/order'
import type { OrderItem } from '@/types'
//Opciones fijas de prioridad disponibles para productos con prioridad variable
const priorities = [
  { name: 'Baja' },
  { name: 'Mediana' },
  { name: 'Alta' },
  { name: 'Critica' },
]
type Props = {
    item: OrderItem
}
//Selector de prioridad para un item del pedido
export default function PrioritySelector({item}: Props) {
    const { updateItemPriority } = useOrderStore()
    //Busca en la lista de prioridades la que coincide con la prioridad actual del item
    const seletedPriority = priorities.filter(s => s.name === item.priority)[0]
    //Al cambiar la selección, actualiza la prioridad del item en el store global
    const handleChange = (value: { name:string }) => {
        updateItemPriority(item, value.name)
    }
    return (
        <div>
        <RadioGroup
            value={seletedPriority}
            onChange={handleChange}
            className="grid gap-4 lg:grid-cols-4"
        >
            {priorities.map((priority) => (
            <Radio
                key={priority.name}
                value={priority}
                className={'cursor-pointer focus:outline-hidden flex items-center justify-center rounded-md border border-gray-600 bg-white px-3 py-3 text-sm font-medium text-gray-900 uppercase hover:bg-orange-500 hover:text-white hover:border-0 data-checked:border-transparent data-checked:bg-orange-500 data-checked:text-white data-checked:hover:bg-orange-600 data-focus:ring-2  data-focus:ring-orange-500 data-focus:ring-offset-2 sm:flex-1'}
            >
                {priority.name}
            </Radio>
            ))}
        </RadioGroup>
        </div>
    )
}