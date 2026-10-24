# 004 — Rostro procesado en el navegador

- **Decisión:** MediaPipe Face Mesh corre en el navegador; la foto no sale del dispositivo salvo que el cliente acepte guardarla. Se guarda en `apps/api/private/` (no pública) y se borra con el perfil.
- **Por qué:** la foto del rostro es dato biométrico (Ley 29733): consentimiento explícito, derecho a borrarla, no compartirla.
