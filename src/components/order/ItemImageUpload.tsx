//src/components/order/ItemImageUpload.tsx
import { useCallback, useState } from "react";
import { useDropzone } from "react-dropzone";
import { actions } from "astro:actions";
import { normalizeImage } from "@/actions/normalizeImage";
import type { UploadedImage } from "@/types";
import {
    XMarkIcon,
    PhotoIcon,
    PlusIcon
} from "@heroicons/react/24/outline";
import { toast } from "react-toastify";

type Props = {
    images: UploadedImage[];
    onChange: (images: UploadedImage[]) => void;
};

const MAX_FILES = 6;
const MAX_FILE_SIZE = 5 * 1024 * 1024;

const ALLOWED_TYPES = [
    "image/jpeg",
    "image/png"
];

function validateImage(file: File): string | null {
    if (!ALLOWED_TYPES.includes(file.type)) {
        return "Solo se permiten imágenes JPG, JPEG y PNG.";
    }

    if (file.size > MAX_FILE_SIZE) {
        return `La imagen "${file.name}" supera el límite de 5 MB.`;
    }

    if (file.size === 0) {
        return `El archivo "${file.name}" está vacío.`;
    }

    return null;
}

export default function ItemImageUpload({
    images,
    onChange
}: Props) {
    const [uploading, setUploading] = useState(false);

    const remainingFiles = Math.max(
        0,
        MAX_FILES - images.length
    );

    const canAddMore = remainingFiles > 0;
    const hasImages = images.length > 0;

    const onDrop = useCallback(async (files: File[]) => {
        if (!files.length || uploading) return;

        const available = MAX_FILES - images.length;

        if (available <= 0) {
            toast.warning("Ya alcanzaste el máximo de 6 imágenes.");
            return;
        }

        if (files.length > available) {
            toast.warning(
                `Solo puedes agregar ${available} imagen(es) más.`
            );
            return;
        }

        setUploading(true);

        const uploaded: UploadedImage[] = [];

        try {
            // Primero validamos y normalizamos todos los archivos.
            // Así evitamos comenzar una subida con archivos inválidos.
            const normalizedFiles: File[] = [];

            for (const file of files) {
                const originalError = validateImage(file);

                if (originalError) {
                    throw new Error(originalError);
                }

                const cleanFile = await normalizeImage(file);

                const normalizedError = validateImage(cleanFile);

                if (normalizedError) {
                    throw new Error(
                        `Después de procesar la imagen: ${normalizedError}`
                    );
                }

                normalizedFiles.push(cleanFile);
            }

            // Subimos las imágenes una por una.
            for (const file of normalizedFiles) {
                const formData = new FormData();
                formData.append("file", file);

                const { data, error } =
                    await actions.upload.uploadImage(formData);

                if (error || !data) {
                    throw new Error(
                        "No se pudo subir una de las imágenes."
                    );
                }

                uploaded.push(data);
            }

            onChange([...images, ...uploaded]);

            toast.success(
                uploaded.length === 1
                    ? "Imagen subida correctamente."
                    : `${uploaded.length} imágenes subidas correctamente.`
            );

        } catch (error) {
            console.error("Error al subir imágenes:", error);

            // Conservamos las imágenes que sí llegaron a subirse
            // si una subida posterior falla.
            if (uploaded.length > 0) {
                onChange([...images, ...uploaded]);

                toast.warning(
                    `${uploaded.length} imagen(es) se subieron correctamente. No se pudieron subir las restantes.`
                );
            } else {
                toast.error(
                    error instanceof Error
                        ? error.message
                        : "No se pudieron subir las imágenes."
                );
            }
        } finally {
            setUploading(false);
        }
    }, [images, onChange, uploading]);

    const removeImage = (id: number) => {
        if (uploading) return;

        onChange(
            images.filter(image => image.id !== id)
        );
    };

    const {
        getRootProps,
        getInputProps,
        isDragActive,
        isDragReject,
        open
    } = useDropzone({
        onDrop,

        onDropRejected: (fileRejections) => {
            for (const rejection of fileRejections) {
                const error = rejection.errors[0];

                if (error?.code === "file-too-large") {
                    toast.error(
                        `"${rejection.file.name}" supera el límite de 5 MB.`
                    );
                } else if (error?.code === "too-many-files") {
                    toast.warning(
                        `Solo puedes agregar ${remainingFiles} imagen(es) más.`
                    );
                } else {
                    toast.error(
                        `"${rejection.file.name}" no es un archivo JPG o PNG válido.`
                    );
                }
            }
        },

        accept: {
            "image/jpeg": [".jpg", ".jpeg"],
            "image/png": [".png"]
        },

        multiple: true,
        maxFiles: Math.max(1, remainingFiles),
        maxSize: MAX_FILE_SIZE,

        disabled: uploading || !canAddMore,

        noClick: true,
        noKeyboard: true
    });

    return (
        <div
            className="space-y-4"
            {...getRootProps()}
        >
            <input {...getInputProps()} />

            {/* Zona para seleccionar imágenes */}
            {!hasImages && (
                <div
                    onClick={open}
                    className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition
                        ${
                            isDragActive
                                ? "border-orange-400 bg-orange-50"
                                : "border-gray-300 bg-gray-50"
                        }
                        ${
                            isDragReject
                                ? "border-red-400 bg-red-50"
                                : ""
                        }
                        ${
                            uploading
                                ? "opacity-50 cursor-wait"
                                : ""
                        }
                    `}
                >
                    <PhotoIcon className="mx-auto h-10 w-10 text-gray-400" />

                    {uploading ? (
                        <p className="mt-2 text-sm text-gray-500">
                            Subiendo imágenes...
                        </p>
                    ) : isDragReject ? (
                        <p className="mt-2 text-sm text-red-500">
                            Archivo no válido
                        </p>
                    ) : isDragActive ? (
                        <p className="mt-2 text-sm text-gray-700">
                            Suelta las imágenes aquí
                        </p>
                    ) : (
                        <>
                            <p className="mt-2 text-sm font-medium text-gray-700">
                                Agregar imágenes
                            </p>

                            <p className="text-xs text-gray-500">
                                Puedes seleccionar varias imágenes.
                            </p>

                            <p className="text-xs text-gray-400 mt-1">
                                JPG o PNG. Máximo 6 imágenes de 5 MB cada una.
                            </p>
                        </>
                    )}
                </div>
            )}

            {/* Vista previa de imágenes */}
            {hasImages && (
                <div
                    className={`grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-xl transition
                        ${
                            isDragActive
                                ? "ring-2 ring-orange-400 bg-orange-50"
                                : ""
                        }
                        ${uploading ? "opacity-50" : ""}
                    `}
                >
                    {images.map(image => (
                        <div
                            key={image.id}
                            className="relative group"
                        >
                            <img
                                src={image.source_url}
                                alt="Imagen adjunta"
                                className="w-full h-32 object-cover rounded-lg border border-gray-200"
                            />

                            <button
                                type="button"
                                onClick={() => removeImage(image.id)}
                                disabled={uploading}
                                className="absolute top-1 right-1 bg-red-600 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition disabled:cursor-not-allowed"
                                aria-label="Eliminar imagen"
                            >
                                <XMarkIcon className="h-4 w-4" />
                            </button>
                        </div>
                    ))}

                    {/* Botón para agregar más imágenes */}
                    {canAddMore && (
                        <button
                            type="button"
                            onClick={open}
                            disabled={uploading}
                            className="h-32 w-full rounded-lg border-2 border-dashed border-gray-300 bg-gray-50 flex flex-col items-center justify-center text-gray-400 hover:border-orange-400 hover:text-orange-500 transition disabled:opacity-50 disabled:cursor-wait"
                        >
                            {uploading ? (
                                <span className="text-xs">
                                    Subiendo...
                                </span>
                            ) : (
                                <>
                                    <PlusIcon className="h-6 w-6" />

                                    <span className="text-xs mt-1">
                                        Agregar ({remainingFiles})
                                    </span>
                                </>
                            )}
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}