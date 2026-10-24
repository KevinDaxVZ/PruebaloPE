# 003 — Avatar híbrido 3D + IA

- **Decisión:** avatar 3D en el navegador (fase A) y, después del lanzamiento, vista realista con IA (fase B, try-on tipo CatVTON).
- **Cuerpo:** malla MakeHuman hm08 (CC0) con targets de medida; se ajusta a pecho, cintura, abdomen, cadera, hombros y entrepierna. Por defecto descalzo y en ropa interior; altura base 165 (mujer) / 180 (hombre).
- **Por qué:** el 3D corre gratis en el cliente y gira (frente/perfil/espalda); la IA necesita GPU y se paga por uso.
- **Descartado:** maniquí procedural (parecía muñeco).
- **Prueba de CatVTON (2026-10-24, RTX 4060, `~/ia/catvton/probar_vestidor.py`):** ~33 s por imagen (30 pasos,
  768×1024) y 4,3 GB de VRAM. Con máscara automática copia bien tela, cuadros, cuello y lavado del jean; cambia algo el
  color de prendas negras y no respeta la talla (la deja "bonita"). La variante híbrida (máscara = nuestra prenda 3D)
  respeta largo/holgura pero a veces falla el color. Necesita fotos de frente de la prenda (con la foto de espalda puso
  el estampado adelante). Conclusión: sirve como "vista realista" opcional; el 3D sigue mandando en la talla.
