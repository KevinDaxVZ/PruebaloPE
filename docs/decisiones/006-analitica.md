# 006 — Analítica

- **Decisión:** eventos propios (`POST /api/events`) + GA4/Clarity solo con consentimiento (banner de cookies). Panel en `/admin/analitica`; retención 13 meses.
- **Por qué:** GA4 es gratis pero exige consentimiento (Ley 29733); los eventos propios dan métricas del probador que GA no ve.
- **Pendiente:** poner `NEXT_PUBLIC_GA_ID` real.
