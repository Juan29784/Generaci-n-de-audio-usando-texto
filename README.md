# Estudio Vocal

Aplicación web para transformar texto, guiones de exposición en PDF o diálogos de dos voces en audio WAV natural (24 kHz, 16-bit) usando la API de Gemini del lado del servidor.

## Qué incluye

- **Narración (1 voz):** soporte de hasta 1.000.000 de caracteres con fragmentación automática y unión en un solo archivo WAV.
- **Diálogo (2 voces):** editor por turnos con voces independientes y estilos configurables.
- **Importación de PDF, TXT y MD:** extracción automática de texto (con respaldo visual para PDFs escaneados).
- **Catálogo de voces y modos:** 15 voces (incluyendo perfiles maduros/mayores, de exposición y narrativos) y 7 modos de tono.
- **Reproductor con forma de onda:** reproducción interactiva, velocidad ajustable, descarga WAV e historial temporal de la sesión.

## Instalación local segura

1. Descarga o clona **únicamente desde el repositorio oficial** (desconfía de copias reempaquetadas o ejecutables no verificados).
2. Asegúrate de tener instalado **Node.js 22 o superior**.
3. Instala las dependencias:
   ```bash
   npm install
   ```
4. Copia `.env.example` a `.env` y coloca tu propia clave `GEMINI_API_KEY`:
   ```bash
   HOST="127.0.0.1"
   PORT="3000"
   GEMINI_API_KEY="tu-clave-aqui"
   ```
   > Al usar `HOST="127.0.0.1"`, la aplicación solo será accesible desde tu propia computadora y no quedará expuesta en tu red local.
5. Inicia la aplicación:
   ```bash
   npm run dev
   ```
6. Abre `http://127.0.0.1:3000` en tu navegador.

Para compilar y ejecutar en producción:

```bash
npm run build
npm start
```

## Buenas prácticas de seguridad y antipishing

- **Nunca publiques tu clave `GEMINI_API_KEY`:** el archivo `.gitignore` ignora `.env*` automáticamente para evitar subirla a GitHub por error.
- **No ingreses tu clave en formularios web:** Estudio Vocal nunca pide la clave desde la interfaz del navegador; siempre se lee únicamente en el servidor desde variables de entorno.
- **Protecciones integradas en el servidor:**
  - Cabeceras de seguridad (`Content-Security-Policy`, `X-Content-Type-Options`, `Referrer-Policy` y `Permissions-Policy`).
  - Validación de origen (`Origin`) en las rutas `POST` de `/api/*` para bloquear solicitudes enviadas desde páginas externas no autorizadas.
  - Límite de solicitudes por IP en `/api/tts/*` y `/api/pdf/extract` para prevenir abuso automático.
  - Validación estricta del encabezado `%PDF-` y tamaño máximo de 25 MB en la carga de archivos PDF.
- **Recomendaciones si mantienes este repositorio en GitHub:** en *Settings → Code security*, activa **Dependabot alerts**, **Secret scanning** y **Push protection**.
- Si publicas la app en internet, hazlo siempre bajo **HTTPS** y revisa el archivo [`SECURITY.md`](./SECURITY.md).
