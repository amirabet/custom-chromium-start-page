# Custom Chromium Start Page

![Project preview](images/screenshot.png)

**Idiomas:** [English](README.md) | Español

**Instala** desde [Complementos de Edge](https://microsoftedge.microsoft.com/addons/detail/custom-chromium-start-pag/apacncjlankbnemfkfflnoeibgkpcihk)

Nueva pestaña personalizable para navegadores basados en Chromium: fondo (color o imagen con capa de color),
buscador, accesos directos en una cuadrícula con huecos, modos de acceso y edición, tema claro/oscuro y
copia de seguridad en JSON.

## Contenido del paquete

```
manifest.json     Manifest V3: sustituye la pestaña nueva y declara los permisos
_locales/         Índice de idiomas y traducciones de la interfaz y el manifiesto (inglés, español y catalán)
background.js     Service worker: el icono de la extensión abre la página
newtab.html       Página de inicio
newtab.css        Estilos y temas
newtab.js         Lógica (cuadrícula, modos, ajustes, importar/exportar)
icon16/48/128.png Iconos de la extensión (también el de la pestaña)
README.md         Este archivo
CHANGELOG.md      Histórico de cambios por versión
LICENSE           Licencia MIT del proyecto
```

Permisos: `storage` para ajustes y metadatos de accesos, `search` (motor de búsqueda predeterminado) y
`favicon` (iconos de los sitios). Las imágenes de fondo y los iconos personalizados subidos se guardan
localmente en IndexedDB. No hay permisos de acceso a sitios web ni código remoto.
Los archivos `_locales/<idioma>/messages.json` contienen todas las traducciones y localizan los metadatos
del manifiesto para que las tiendas detecten los idiomas incluidos. `_locales/index.json` enumera los idiomas
disponibles en el selector de idioma de la aplicación.

## Probar la extensión de forma independiente

1. Descomprime el zip en una carpeta propia (los archivos están en la raíz del zip).
2. Abre la página de extensiones: `chrome://extensions`, `edge://extensions` o `brave://extensions`.
3. Activa **Modo de desarrollador**.
4. Pulsa **Cargar descomprimida** y elige la carpeta que contiene `manifest.json`.
5. Abre una pestaña nueva.

Notas para probar sin mezclar versiones:

- Cada carpeta cargada es una extensión distinta, con su propio ID y sus propios datos: empieza vacía.
- Si ya tienes otra copia cargada, desactívala o quítala para que no compitan por la pestaña nueva.
- Para llevarte tu configuración de una copia a otra: **Ajustes → Copia de seguridad → Exportar JSON** en la
  copia antigua e **Importar JSON** en la nueva.
- Si cambias archivos de la carpeta, pulsa ↻ en la tarjeta de la extensión para recargarla.

El mismo zip sirve para subirlo a una tienda de extensiones: `manifest.json` está en la raíz del paquete.

## Uso

- **Buscar:** escribe en la barra y pulsa Enter (o la lupa); se usa el motor de búsqueda predeterminado.
  Al abrir una pestaña nueva el cursor queda en el buscador.
- **Modo acceso (por defecto):** los iconos abren su enlace según el ajuste elegido: pestaña nueva o pestaña actual; se pueden reordenar arrastrando.
- **Modo edición** (botón del lápiz, junto al de ajustes): se ve toda la cuadrícula. Pulsa «+» en una casilla vacía
  para añadir un acceso; pasa el ratón por un icono para editarlo (✎) o eliminarlo (✕); el clic sobre un icono abre
  su diálogo de edición.
- **Ordenar:** arrastra un icono a otra casilla (vacía = mover, ocupada = intercambiar). Deja huecos para separar grupos.
- **Ajustes** (botón junto al lápiz):
  - usar como página de nueva pestaña y enfocar el buscador al abrirla;
  - tema claro u oscuro (buscador, cajas de iconos, botones y ventana de ajustes);
  - fondo: color, o imagen (archivo local o URL) con una capa de color (negro por defecto) e intensidad;
  - columnas y filas mínimas de la cuadrícula;
  - texto de los iconos: mostrar u ocultar el nombre y elegir su color (blanco por defecto; sin nombres la
    cuadrícula se compacta);
  - abrir las webapps instaladas en su ventana de app, o siempre en pestaña nueva;
  - exportar e importar la configuración, los accesos y su posición en JSON (la imagen local va en base64).
- **Abrir la página con «nueva pestaña» desactivada:** pulsa el icono de la extensión en la barra del navegador.
- **Activar el bloqueo** desde el botón del candado para ocultar edición y ajustes e impedir mover los iconos;

- Las imágenes de fondo y los iconos personalizados subidos se guardan en IndexedDB y se incluyen en las copias
  JSON compatibles. Las imágenes de fondo tienen un límite de 20 MB antes de redimensionarse y los iconos de 2 MB.
  Las URLs remotas de imágenes e iconos siguen siendo referencias a recursos externos.

## Apoya el proyecto

Si esta extensión te resulta útil, puedes [invitarme a un café](https://ko-fi.com/amirabet_dev).

## Limitaciones

- Para llevar el cursor al buscador, la página se recarga una vez al abrirse y la barra de direcciones muestra la
  dirección de la extensión. Se puede desactivar en Ajustes.
- Las PWA instaladas no se pueden listar desde una extensión: añádelas como accesos directos.
- Desactivar «Usar como página de nueva pestaña» redirige a `edge://newtab/` en Edge y
  a `chrome://new-tab-page/` en Chrome. Otros navegadores basados en Chromium pueden requerir pruebas adicionales.
