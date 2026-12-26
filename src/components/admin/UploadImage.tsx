//src/components/admin/UploadImage.tsx
import { actions } from 'astro:actions'
import { useState, useCallback } from 'react'
import { useDropzone } from 'react-dropzone'
import { normalizeImage } from '@/actions/normalizeImage'
import type { UploadedImage } from '@/types'

type Props = {
  label: string
  currentImage?: string
  featuredMedia?: number
}

export default function UploadImage({label, currentImage, featuredMedia}: Props) {
  //Estado que alamcena la informacion de la imagen
  const [image, setImage] = useState<UploadedImage>()
  //Cantidad maxima de archivos
  const maxFiles = 1
  const onDrop = useCallback(async (files: File[]) => {
    const formData = new FormData()
    for (const file of files) {
      //Normalizamos la imagen
      const cleanFile = await normalizeImage(file);
      formData.append('file', cleanFile);
    }
    //Acción de astro para subir la imagen
    const {data, error} = await actions.upload.uploadImage(formData)
    setImage(data)

  }, [])
  //configuramos react-dropzone
  const { getRootProps, getInputProps, isDragActive, isDragReject, isDragAccept } = useDropzone({
      onDrop,
      //Tipos de imagen prmitidas
      accept: {
          "image/jpeg" : [".jpg", ".jpeg"],
          "image/png" : [".png"]
      },
      maxFiles
  })
  //Determinamos que imagen mostrar
  const displayImage = image?.source_url ?? currentImage
  
  return (
    <>
     <div className="col-span-full">
      {/*Etiqueta del campo*/}
        <label
          htmlFor="cover-photo"
          className="block text-sm/6 font-medium text-gray-900">{label}
        </label>
        {/*Contenedor principal*/}
        <div {...getRootProps({
          className: `
                  mt-2 py-20 outline-1 outline-dashed -outline-offset-1 outline-gray-300 text-center overflow-hidden
                  ${displayImage ? 'p-0' : 'py-20'}
                  ${isDragActive ? 'outline-gray-900 text-gray-900 bg-gray-200 ' : 'border-gray-400 text-gray-400 bg-white'} 
                  ${isDragReject ? 'border-none cursor-not-allowed' : ''}
            `})}>
          <input {...getInputProps({ id: 'cover-photo' })} />
          {/*Si existe una imagen, la mostramos*/}
          {displayImage ? (
            <div className="relative group">
              {/*Imagen actual*/}
              <img
                src={displayImage}
                alt="Imagen del Servicio"
                className="w-full max-h-80 object-contain bg-gray-50"
              />
              <div className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity">
                <p className="text-white text-sm font-medium px-3 text-center">
                  Arrastara otra imagen para reemplazar
                </p>
              </div>
            </div>
          ) : (
            <>
              {/*Si no existe imagen, mostramos area de carga*/}
              <svg
                className="mx-auto size-12 text-gray-600"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
                data-slot="icon"
              >
                <path
                  fillRule="evenodd"
                  d="M1.5 6a2.25 2.25 0 0 1 2.25-2.25h16.5A2.25 2.25 0 0 1 22.5 6v12a2.25 2.25 0 0 1-2.25 2.25H3.75A2.25 2.25 0 0 1 1.5 18V6ZM3 16.06V18c0 .414.336.75.75.75h16.5A.75.75 0 0 0 21 18v-1.94l-2.69-2.689a1.5 1.5 0 0 0-2.12 0l-.88.879.97.97a.75.75 0 1 1-1.06 1.06l-5.16-5.159a1.5 1.5 0 0 0-2.12 0L3 16.061Zm10.125-7.81a1.125 1.125 0 1 1 2.25 0 1.125 1.125 0 0 1-2.25 0Z"
                  clipRule="evenodd"
                ></path>
              </svg>
              {/*Si el archivo es valido, mostramos el primer mensaje, si no es valido el segundo y si no hay arrchivo el tercer mensaje*/}
              {isDragAccept && (<p>Suelta la Imagen</p>)}
              {isDragReject && (<p>Archivo no válido</p>)}
              {!isDragActive && (<p className='text-gray-600'> <span className=''>Arrastra </span> y suelta una imagen aquí</p>)}
            </>
          )}
        </div>
      </div>
      {/*Input que alamcena el ID de la imagen destacada*/}
      <input type='hidden' name='featured_media' defaultValue={image?.id ? image.id : featuredMedia} />
    </>
  )
}