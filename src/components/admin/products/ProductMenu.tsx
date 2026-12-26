import { useModalStore } from '@/stores/modal'
import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react'
import { EllipsisVerticalIcon } from '@heroicons/react/20/solid'

type Props = {
  //Nombre del servico
  name: string
  //ID del servicio necesario para editar o eliminar
  id: number
}
//Menu de acciones (⁝) para cada servicio en la lista: Editar / eliminar
export default function ProductMenu({name, id}: Props) {
  //Extrae del store globaal las funciones para abrir el modal de aliminacion y setear que producto se va a eliminar
  const { setOpen, setServiceId} = useModalStore()
  //Al hacer click en eliminar: guarda el ID del servicio en el store y abre el modal de confirmacion
  const handleClick = () => {
    setOpen(true)
    setServiceId(id)

  }
  
  return (
    //Menu desplegable del Headless UI, posicionado de forma relativa
    <Menu as="div" className="relative flex-none">
      {/*Boton que abre el menu*/}
      <MenuButton className="-m-2.5 block p-2.5 text-gray-500 hover:text-gray-900">
        <span className="sr-only">Open options</span>
        <EllipsisVerticalIcon aria-hidden="true" className="size-5" />
      </MenuButton>
      {/*Contenido del menú, con animacion de entrada/salida*/}
      <MenuItems
        transition
        className="absolute right-0 z-10 mt-2 w-32 origin-top-right rounded-md bg-white py-2 shadow-lg ring-1 ring-gray-900/5 transition focus:outline-hidden data-closed:scale-95 data-closed:transform data-closed:opacity-0 data-enter:duration-100 data-enter:ease-out data-leave:duration-75 data-leave:ease-in"
      >
        {/*Opcion Editar: naveha a la pagina de edicion del servicio*/}
        <MenuItem>
          <a
            href={`${import.meta.env.BASE_URL}admin/products/${id}/edit`}
            className="block px-3 py-1 text-sm text-left text-blue-500 data-focus:bg-gray-50 data-focus:outline-hidden"
          >
            Editar <span className="sr-only">, {name}</span>
          </a>
        </MenuItem>
        {/*Opcion Eliminar: abre el modal de confirmacion en lugar de eliminar directamente*/}
        <MenuItem>
            <button 
              onClick={handleClick}
              type="button" 
              className="block px-3 py-1 text-sm text-left text-red-500 data-focus:bg-gray-50 data-focus:outline-hidden cursor-pointer"
            >Eliminar</button>
        </MenuItem>
      </MenuItems>
    </Menu>
  )
}