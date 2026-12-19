# Política de seguridad

## Protección de claves y datos

- **La clave `GEMINI_API_KEY` es exclusivamente del servidor.** Nunca debe colocarse en código del cliente (`src/`), capturas de pantalla, issues públicos ni commits de Git.
- Si sospechas que una clave se filtró o se subió por error a un repositorio público, **revócala inmediatamente** desde Google AI Studio / Google Cloud y genera una nueva.
- **Estudio Vocal no almacena audios ni documentos en una base de datos:** el historial de la sesión vive únicamente en la memoria temporal del navegador y se descarta al recargar o cerrar la pestaña.

## Protecciones incluidas

- Cabeceras HTTP de seguridad en todas las respuestas del servidor (`Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`).
- Comprobación de origen en las solicitudes `POST` hacia `/api/*` para impedir que sitios de phishing externos utilicen una instancia en ejecución.
- Límites de velocidad por IP en `/api/tts/*` (30 solicitudes/minuto) y `/api/pdf/extract` (15 solicitudes/minuto).
- Validación del formato real `%PDF-` y límite de 25 MB al importar archivos PDF.
- Configuración opcional `HOST=127.0.0.1` en `.env` para uso estrictamente local.

## Cómo reportar un problema de seguridad

Si encuentras un posible fallo de seguridad o una copia fraudulenta de este proyecto:

1. **No publiques los detalles en un issue abierto** si pueden usarse para afectar a otros usuarios.
2. Usa la opción **Security → Report a vulnerability** (GitHub Private Vulnerability Reporting) del repositorio o contacta directamente al mantenedor.
3. Incluye una descripción breve del problema y los pasos mínimos para reproducirlo, sin adjuntar claves privadas ni datos personales.
