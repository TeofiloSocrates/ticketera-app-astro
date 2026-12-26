//src/components/products/AddProductButton.tsx
import { useOrderStore } from '@/stores/order'
import type { SelectedService, UploadedImage } from '@/types'
import { toast } from 'react-toastify'
import { useState } from 'react'
import ItemImageUpload from '@/components/order/ItemImageUpload'
import { ChevronDownIcon } from '@heroicons/react/24/outline'

type Props = {
    service: Omit<SelectedService, 'description' | 'images'>
}
//Boton para agragar al ticket un servicio de prioridad fija con la descripcion
export default function AddProductButton({service}: Props) {
    const {addItem } = useOrderStore()
    const [description, setDescription] = useState('')
    const [images, setImages] = useState<UploadedImage[]>([])
    const [showDetails, setShowDetails] = useState(false)
    const handleClick = () => {
        //Agregar el item combinando los datos del servicio con la descripcion ingresada
        addItem({ ...service, description, images })
        toast.success('Agregado Correctamente')
        //Limpiar el campo tras agregar
        setDescription('')
        setImages([])
        setShowDetails(false)
    }
    
    const hasExtras = description.trim().length > 0 || images.length > 0
    return (
        
        <div className='space-y-2'>
            {/*Boton para desplegar descripcion e images*/}
            <button
                type="button"
                onClick={() => setShowDetails(prev => !prev)}
                aria-expanded={showDetails}
                className="w-full flex items-center justify-between text-sm font-medium text-gray-600 hover:text-gray-900 py-1 cursor-pointer transition"
            >
                <span className="flex items-center gap-1.5">
                    Descripción e Imágenes
                    {hasExtras && (
                        <span className="inline-flex h-1.5 w-1.5 rounded-full bg-orange-400"/>
                    )}
                </span>
                <ChevronDownIcon
                    className={`h-4 w-4 transition-transform ${showDetails ? 'rotate-180' : ''}`}
                />
            </button>

            {showDetails && (
                <div className="space-y-3 pb-1">
                    {/*Descripcion*/}
                    <div>
                        <label className='block text-sm font-medium text-gray-700 mb-1'>
                            Descripción
                        </label>
                        <textarea
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder="Describe el problema o solicitud (opcional)"
                            rows={3}
                            className="w-full text-sm border border-gray-300 rounded-md p-2 focus:outline-none focus:ring-2 focus:ring-orange-400"
                        />
                    </div>
                    {/*Imagenes*/}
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

            {/*Agregar*/}
            <button
                type="button"
                className="bg-black hover:bg-orange-400 text-lg text-white w-full mt-3 p-3 uppercase font-bold cursor-pointer rounded-xl transition"
                onClick={handleClick}
            >
                Agregar
            </button>
        </div>
    )
}