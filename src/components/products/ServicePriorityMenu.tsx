//src/components/products/ServicePriorityMenu.tsx
import { Menu, MenuButton, MenuItem, MenuItems} from '@headlessui/react'
import { useOrderStore } from '@/stores/order'
import { toast } from 'react-toastify'
import { useState } from 'react'
import ItemImageUpload from '@/components/order/ItemImageUpload'
import type { UploadedImage } from '@/types'
import { ChevronDownIcon } from '@heroicons/react/24/outline'
type Variant = {
    priority: string
}
type Props = {
    id: number
    name: string
    variants: Variant[]
}
//Menu desplegable para elegir la prioridad de un servicio antes de agregarlo
export default function ServicePriorityMenu({id, name, variants}: Props) {
    const { addItem } = useOrderStore()
    const [description, setDescription] = useState('')
    const [images, setImages] = useState<UploadedImage[]>([])
    const [showDetails, setShowDetails] = useState(false)
    //Al elegir una variante del menu, agrega el item ak ticket con esa prioridad
    const handleSelect = (variant: Variant) => {
        addItem({
            id,
            name,
            priority: variant.priority,
            variable_priority: true,
            description,
            images,
        })
        toast.success(`Agregado Correctamente`)
        setDescription('')
        setImages([])
        setShowDetails(false)
    }
    
    const hasExtras = description.trim().length > 0 || images.length > 0
    return (
        <div className='space-y-2'>
            {/*Boton para desplegar descripcion e imagenes*/}
            <button
                type="button"
                onClick={() => setShowDetails(prev => !prev)}
                aria-expanded={showDetails}
                className="w-full flex items-center justify-between text-sm font-medium text-gray-600 hover:text-gray-900 py-1 cursor-pointer transition"
            >
                <span className="flex items-center gap-1.5">
                    Descripción e Imágenes
                    {hasExtras && (
                        <span className="inline-flex h-1.5 rounded-full bg-orange-400"/>
                    )}
                </span>
                <ChevronDownIcon
                    className={`h-4 w-4 transition-transform ${showDetails ? 'rotate-180' : ''}`}
                />
            </button>

            {showDetails && (
                <div className="space-y-3 pb-1">
                    {/*Descripción*/}
                    <textarea
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Descripción del pedido (opcional)"
                        rows={2}
                        className="w-full text-sm border border-gray-300 rounded-md p-2"
                    />
                    {/*Subir imagenes*/}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                            Imágenes
                        </label>
                        <ItemImageUpload 
                            images={images}
                            onChange={setImages}
                        />
                    </div>
                </div>
            )}
            {/*Menu desplegable de Headless UI con las opciones de prioridad*/}
            <Menu as="div" className="relative w-full">
                <MenuButton
                    className="bg-black hover:bg-orange-400 text-lg text-white w-full mt-5 p-3 uppercase font-bold cursor-pointer rounded-xl flex items-center justify-center gap-2"
                >
                    Agregar
                    <ChevronDownIcon aria-hidden="true" className="size-5" />
                </MenuButton>
                
                <MenuItems
                    transition
                    anchor="bottom start"
                    className="w-(var(--button-width)) z-20 mt-2 rounded-xl bg-white shadow-lg ring-1 ring-gray-900/5 transition focus:outline-hidden data-closed:scale-95 data-closed:opacity-0 data-enter:duration-100 data-enter:ease-out data-leave:ease-in overflow-hidden divide-y divide-gray-100"
                >
                    {/*Una opcion por cada variante de prioridad*/}
                    {variants.map(variant => (
                        <MenuItem key={variant.priority}>
                            <button
                                type="button"
                                onClick={() => handleSelect(variant)}
                                className="w-full flex justify-between items-center gap-2 p-3 text-lg font-bold text-right text-gray-900 uppercase data-focus:bg-orange-300 cursor-pointer"
                            >
                                <span className="text-black font-black">{variant.priority}</span>
                            </button>
                        </MenuItem>
                    ))}
                </MenuItems>
            </Menu>
        </div>
    )
}