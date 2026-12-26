# Audio Companion TV

**Versión preliminar · Aún no hay una publicación oficial.** La primera versión se publicará tras comprobar la reproducción en un LG C9. Las capturas muestran datos simulados.

[English](README.md) · [Compilación y pruebas](BUILDING.md) · [Propuesta para el catálogo](https://github.com/rorygallagher2024/glasshouse-catalog/issues/59)

**¿Qué señal recibe el televisor cuando cambias de pista de audio?** Abre este panel de Glasshouse durante la reproducción, fija una lectura y compárala con la siguiente. Los datos proceden del televisor. Para confirmar qué señal llegó a la barra de sonido, consulta la entrada de audio en la aplicación del fabricante.

Esta versión está en preparación para el catálogo. Recomendamos una versión de [Glasshouse](https://github.com/rorygallagher2024/glasshouse) que incluya la [corrección de ARC](https://github.com/rorygallagher2024/glasshouse/pull/2699). El complemento requiere el nivel 2 de la API y el puerto predeterminado 8080. Algunos televisores y aplicaciones solo indican la salida.

![Comparación de dos señales simuladas](examples/compare.png)

## Cómo comparar dos pistas

Una vez instalado el complemento, abre **Audio Companion TV** desde la sección de complementos de Glasshouse o asígnale un botón libre del mando. Pulsa **OK** para ver los detalles. En la fila de pestañas, usa **Izquierda** y **Derecha** para cambiar de vista. Baja hasta la opción que quieras y pulsa **OK**. **Atrás** cierra el panel. También puedes usar el puntero o el teclado.

1. **Señal** muestra el formato, el número de canales y la frecuencia de muestreo cuando hay datos. La salida puede llamarse HDMI ARC aunque el TV indique que el enlace es eARC.
2. En **Comparar**, elige **Fijar lectura**. Cambia la pista en el reproductor y pulsa **Actualizar** o espera la siguiente lectura. Las flechas indican qué valores cambiaron. Un guion indica que falta un dato. La lectura se borra al cerrar, ocultar o volver a abrir el panel.
3. **Ver pista** compara la pista que elegiste con la señal que indica el TV. Un reproductor puede convertir DTS a PCM antes de enviar el audio. Una señal de ocho canales puede incluir canales en silencio o duplicados. Comprueba la distribución de los altavoces de oído. Algunos televisores omiten la indicación de Atmos.

La tarjeta se cierra a los 15 segundos de forma predeterminada. Puedes elegir 8, 15 o 30 segundos. La vista de detalles se cierra tras 60 segundos de inactividad. En Glasshouse también puedes elegir la esquina superior, activar o desactivar la actualización automática y seleccionar el idioma.

## Privacidad y conexión

El panel solo consulta Glasshouse en el propio televisor mediante `http://localhost:8080`. Lee las preferencias de visualización, la señal de audio y el nombre de la entrada. Glasshouse guarda las preferencias. El panel no conserva un historial, no captura audio ni vídeo, no busca receptores en la red y no envía datos a servicios externos. Tampoco cambia el volumen ni la salida de audio.

Las consultas automáticas se espacian al menos cinco segundos después de cada lectura, se reducen si hay fallos y se detienen al cerrar el panel. Si el panel indica que está sin conexión, comprueba que Glasshouse se esté ejecutando en el puerto 8080. Si faltan datos del formato, prueba otra pista y compara la salida del reproductor con la entrada del receptor.

## Licencia

El código, la documentación y los iconos originales se distribuyen bajo la [licencia MIT](LICENSE). Incluye el aviso de licencia al distribuir la aplicación.
