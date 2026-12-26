RCU Core
========

Contributors: RCU
Tags: tickets, soporte tecnico, ordenes
Requires at least: 6.0
Requires PHP: 7.4
Stable tag: 1.0.0
License: GPLv2 or later

DESCRIPCIÓN
-----------

RCU Core es el núcleo de infraestructura del sistema de gestión de órdenes
y tickets del área de RCU.

Esta versión inicial instala las tablas necesarias para administrar:

- Asignaciones múltiples de técnicos.
- Observaciones y actualizaciones de tickets.
- Archivos adjuntos.
- Historial de eventos.
- Solicitudes de cancelación.
- Registro de notificaciones.
- Datos ficticios de DNI para pruebas.
- Categorías de técnicos.

INSTALACIÓN
-----------

1. Copiar la carpeta rcu-core dentro de:

   wp-content/plugins/

2. Verificar que la estructura de archivos sea correcta.

3. Acceder al panel de administración de WordPress.

4. Ir a Plugins.

5. Activar RCU Core.

6. Ir a Herramientas > RCU Core.

7. Comprobar que las ocho tablas aparezcan como disponibles.

SEGURIDAD Y CONSERVACIÓN DE DATOS
---------------------------------

- Utiliza el prefijo configurado en WordPress.
- No elimina tablas durante la desinstalación.
- No elimina órdenes ni tickets existentes.
- No modifica los campos ACF existentes.
- No reemplaza la lógica del tema actual.
- No ejecuta automáticamente solicitudes de cancelación.

ALCANCE DE LA VERSIÓN 1.0.0
---------------------------

Esta versión implementa la infraestructura inicial y su diagnóstico.

Todavía no implementa:

- API REST del sistema.
- Gestión de órdenes y tickets.
- Asignación y aceptación de técnicos.
- Cambios de estados.
- Procesamiento automático de cancelaciones.
- Notificaciones.
- Integración con el frontend Astro.
- Migración de los datos existentes.

La implementación de estas funciones se realizará en módulos posteriores.

IMPORTANTE
----------

Antes de instalar en producción, realizar una copia de seguridad de la base
de datos y probar el plugin en un entorno de pruebas.