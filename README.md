# CV Tailoring API

API en **NestJS 11** que adapta un CV a una oferta laboral. No usa base de datos: cada petición
lleva todo lo que necesita y nada se guarda.

## Arranque

```bash
npm install
cp .env.example .env   # opcional: solo para poner AI_API_KEY
npm run start:dev      # http://localhost:3000/api/docs
```

Consigue una key gratuita en [Google AI Studio](https://aistudio.google.com/api-keys) y ponla en
`AI_API_KEY`, o envíala por petición en la cabecera `x-ai-key`. Sin key la API funciona en modo
reglas: analiza, puntúa y reordena, pero no reescribe ni traduce.

> En el plan gratuito, Google puede usar el contenido enviado para mejorar sus productos.
> Si vas a procesar CV de otras personas, avísales o usa un plan de pago.

## Endpoints

| Método | Ruta | Qué hace |
|--------|------|----------|
| POST | `/api/documents/extract` | Texto de un PDF, DOCX, TEX, TXT o JSON (máx. 5 MB) |
| POST | `/api/tailoring` | Analiza la oferta y devuelve CV adaptado, puntaje, plantilla y cambios |
| POST | `/api/tailoring/score` | Recalcula el puntaje de un CV editado, sin IA |
| POST | `/api/photos/style` | Cambia ropa y fondo de un retrato: `formal`, `semiformal` o `custom` |
| GET | `/api/health` | Estado del servicio |

Errores: `400` datos inválidos, `401` key rechazada, `413` archivo o texto muy grande, `415`
formato no soportado, `422` archivo sin texto legible, `429` demasiadas peticiones. Si la IA falla
o agota su cuota, la respuesta es `200` con `engine.mode: "rules"` y el motivo en `engine.notice`.

## Estructura

```
src/modules/
├── documents/            Extracción de texto; PDF y DOCX se leen en un worker aislado
├── ai/                   Contrato AiProvider y cliente compatible con /chat/completions
├── photos/               Prompts por estilo y edición con los modelos de imagen de Gemini
└── tailoring/
    ├── dto/              Contratos de entrada, salida y respuesta de la IA
    └── engine/
        ├── prompts.ts          Instrucciones y JSON Schema
        ├── integrity-guard.ts  Descarta lo que el CV no respalda
        ├── ats-scorer.ts       Puntaje determinista
        ├── text-match.ts       Sinónimos, acentos, idioma
        ├── template-advisor.ts Plantilla y foto recomendadas
        └── *-rules.ts          Modo sin IA
```

## Decisiones

- **Dos llamadas a la IA.** La primera transcribe el CV y analiza la oferta; la segunda solo
  propone redacción con referencias al original. Empresas, cargos, fechas y títulos nunca pasan por
  la segunda: el servidor los copia del CV.
- **Control de integridad.** Si una frase añade una cifra o una tecnología que no está en el CV,
  vuelve a su versión original y se informa en `discarded`. Cubre cifras, keywords de la oferta y un
  vocabulario de tecnologías conocido; no detecta exageraciones de matiz, así que hay que releer el
  resultado.
- **Puntaje sin IA.** Keywords 45, secciones 20, impacto 20, claridad 15. El mismo CV da siempre el
  mismo número. Es una estimación: ningún ATS comercial publica su fórmula.
- **Cuota gratuita.** Ante un fallo pasa al siguiente modelo de `AI_MODELS`, da una segunda vuelta y, si
  todos fallan, usa el modo reglas. Cada intento dura como máximo 25 s y cada llamada 90 s.

- **Fotos.** Necesita una key de Gemini con facturación (unos $0.034 por foto); con la gratuita responde
  `503`. En `custom`, la IA de texto convierte el pedido en ropa y fondo y rechaza lo que no sea ropa de
  trabajo. Las fotos no se guardan.

## Pruebas

```bash
npm test           # motor y proveedor de IA
npm run test:e2e   # flujo HTTP completo, sin base de datos ni IA
```

## Autenticación (desactivada)

Los módulos `auth`, `users` y `database` de la plantilla base siguen en el repositorio, pero
`AppModule` no los importa porque necesitan PostgreSQL. Su guía está en [SETUP.md](./SETUP.md), y su
test se ejecuta con `AUTH_E2E=true npm run test:e2e`.
