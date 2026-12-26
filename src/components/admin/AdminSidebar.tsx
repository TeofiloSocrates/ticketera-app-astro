//src/components/admin/AdminSidebar.tsx
import {DocumentDuplicateIcon, NewspaperIcon, ChartBarIcon} from "@heroicons/react/24/outline";
//Opciones de navegacion del panel de administracion
const navigation = [
  { name: "Ordenes", href: `${import.meta.env.BASE_URL}admin/orders`, icon: NewspaperIcon, bgColor: "bg-emerald-400" },
  { name: "Servicios", href: `${import.meta.env.BASE_URL}admin/products`, icon: DocumentDuplicateIcon, bgColor: "bg-blue-400" },
  { name: "Reportes", href: `${import.meta.env.BASE_URL}admin/reports`, icon: ChartBarIcon, bgColor: "bg-orange-400"}
];

export default function AdminSidebar() {
  //Obtenemos la ruta actual del navegador
  const currentPath = location.pathname
  //Verificamos que la ruta actual sea tambien '/admin'
  const isActive = (href: string) => {
    if(href === '/admin') {
      return currentPath === '/admin';
    }
    return currentPath.startsWith(href);
  };

  return (
    <nav className="flex flex-1 flex-col mt-10">
      {/*Lista de opciones de navegacion*/}
      <ul role="list" className="space-y-2 ">
        {/*Recorremos cada elemento del array navigation*/}
          {
            navigation.map((item) => (
              <li key={item.name}>
                <a
                  href={item.href}
                  className={`${isActive(item.href) ? 'bg-gray-200' : '' } hover:bg-gray-200 group flex items-center gap-x-3 rounded-md p-2 text-sm`}
                >
                  {/*Mostramos el icono correspondiente*/}
                  <item.icon className={`${item.bgColor} w-8 h-8 p-2 text-white rounded-lg `} />
                  {item.name}
                </a>
              </li>
            ))
          }
      </ul>
    </nav>
  );
}