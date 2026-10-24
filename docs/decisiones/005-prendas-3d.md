# 005 — Prendas 3D: tela muestreada + detalles por tipo

- **Forma:** cada prenda es una malla por secciones del cuerpo, agrandada a las medidas reales de su talla (todas las de la tabla), con capas (lo de encima envuelve lo de abajo).
- **Textura:** no se proyecta la foto entera (se deformaba: modelo, pliegues). Se toma una muestra de tela del recorte rembg, se le quita la luz y se repite sin costuras a escala real (UV en metros). Estampadas (por nombre, regex `PATTERNED`) conservan el dibujo.
- **Diseño:** cuellos, botones, cierres, bolsillos, pretinas, pliegues… se dibujan en una capa aparte (`lib/avatar/details.ts`) según tipo y nombre de la prenda; no se leen de la foto.
- **Zapatillas:** horma paramétrica sobre el pie (puntera, suela, cordones) con el color de la variante.
- **Limitación conocida:** logos, estampados puntuales y colores secundarios no se reflejan. Mejora futura: campo "estampado" en el panel de la socia.
