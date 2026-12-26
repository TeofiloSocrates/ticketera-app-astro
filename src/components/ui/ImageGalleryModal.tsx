//src/components/ui/ImageGalleryModal.tsx
import type { OrderContent } from "@/types"
type Props = {
    item: OrderContent["items"][number]
    currentImageIndex: number
    setCurrentImageIndex: React.Dispatch<React.SetStateAction<number>>
    onClose: () => void
}

export default function ImageGalleryModal({item, currentImageIndex, setCurrentImageIndex, onClose}: Props) {
    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
            onClick={onClose}
        >
            <div
                className="relative w-full max-w-4xl max-h-[90vh] flax flex-col overflow-y-auto rounded-xl shadow-2xl p-6"
                onClick={(e) => e.stopPropagation()}
            >
                {/*Encabezado*/}
                <div className="flex items-start justify-between mb-4">
                    <div>
                        <h2 className="text-xl font-bold text-white">Imágenes del Item: {item.name}</h2>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="shrink-0 w-9 h-9 flex items-center justify-center rounded-full bg-gray-100 text-gray-600 hover:bg-gray-900 transition cursor-pointer"
                        aria-label="Cerrar"
                    >
                        X
                    </button>
                </div>
                {/*Imagen principal con flechas de navegación*/}
                <div className="relative flex-1 flex items-center justify-center overflow-hidden min-h-0">
                    <img
                        src={item.images[currentImageIndex].source_url}
                        alt={item.name}
                        className="max-w-full max-h-[60vh] object-contain"
                    />
                    {item.images.length > 1 && (
                        <>
                            {/*Flecha Izquierda*/}
                            <button
                                type="button"
                                onClick={() => setCurrentImageIndex(i => ( i === 0 ? item.images.length -1 : i - 1))}
                                className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-full bg-white/90 text-gray-700 shadow hover:bg-white transition cursor-pointer"
                                aria-label="Imagen anterior"
                            >
                                ←
                            </button>
                            {/*Flecha derecha*/}
                            <button
                                type="button"
                                onClick={() => setCurrentImageIndex(i => (i === item.images.length - 1 ? 0 : i + 1))}
                                className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-full bg-white/90 text-gray-700 shadow hover:bg-white transition cursor-pointer"
                                aria-label="Imagen siguiente"
                            >
                                →
                            </button>
                        </>
                    )}
                </div>
                {/*Miniaturas*/}
                {item.images.length > 1 && (
                    <div className="flex gap-2 mt-4 overflow-x-auto pb-1">
                        {item.images.map((image, index) => (
                            <button
                                key={image.id}
                                type="button"
                                onClick={() => setCurrentImageIndex(index)}
                                className={`shrink-0 w-16 h-16 roundeed-md overflow-hidden border-2 transition cursor-pointer
                                    ${index === currentImageIndex ? 'border-gray-800': 'border-transparent opacity-60 hover:opacity-100'}`}
                            >
                                <img
                                    src={image.source_url}
                                    alt=""
                                    className="w-full object-cover"
                                />
                            </button>
                        ))}
                    </div>
                )}
                {/*Pie del modal*/}
                <div className="flex justify-between items-center mt-4 pt-4 border-t border-gray-200">
                    <span className="text-sm text-gray-500">
                        {currentImageIndex + 1} de {item.images.length}
                    </span>
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 roundede-md bg-gray-800 text-white text-sm font-semibold hover:bg-gray-700 transition cursor-pointer"
                    >
                        Cerrar
                    </button>
                </div>
            </div>
        </div>
    )
}