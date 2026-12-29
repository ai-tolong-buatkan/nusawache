import type { BlogContent } from '../blogContent';

export const BLOG_CONTENT_ES: BlogContent = {
    closeArticleAria: 'Cerrar artículo',
    relatedModuleLink: 'Ver el módulo relacionado en la página de Funciones',
    trySandboxCta: 'Probar en vivo en el Sandbox',
    featuredArticle: {
        slug: 'panduan-pmk-37-2025-umkm-multi-toko',
        date: '18 de diciembre de 2026',
        category: 'Normativa Fiscal',
        readTime: '6 min de lectura',
        title: 'Cómo las pymes multitienda controlan el límite de Rp 500 millones según PMK 37/2025',
        excerpt:
            'La retención del 0,5% del impuesto PPh 22 por parte de los marketplaces exige sumar ingresos entre tiendas, separar cupones del vendedor de subsidios de la plataforma y conciliar comprobantes en Coretax DJP.',
        image: '/images/credix/team-reconcile.jpg',
        imageAlt: 'Dos comerciantes conciliando informes de liquidación y registros fiscales en un escritorio',
        paragraphs: [
            'Muchos pequeños vendedores creen que el límite anual exento de PPh 22 de Rp 500 millones se calcula por separado para cada cuenta en Shopee, TikTok Shop y Tokopedia. En realidad, el umbral se aplica de forma acumulada a un único NIK o NPWP de 16 dígitos por año fiscal.',
            'Otro error habitual es restar los cupones subsidiados por la plataforma de la base imponible (DPP). Según la norma, solo los descuentos financiados por el vendedor reducen la DPP, mientras que los subsidios promocionales del marketplace siguen formando parte de los ingresos brutos.',
            'En Nusawache, el módulo fiscal suma los ingresos de todas las tiendas en el servidor Rust, separa los cupones propios de los subsidios de plataforma, alerta cuando la cuota supera el 85% y prepara el CSV de Coretax para que el propietario lo bloquee en la Puerta C.',
        ],
        takeaways: [
            'El límite anual de Rp 500 millones se acumula entre todas las tiendas bajo un mismo NIK o NPWP de 16 dígitos.',
            'Los cupones del vendedor reducen la base imponible; los subsidios del marketplace no reducen la DPP.',
            'Concilia los resúmenes mensuales e-Bupot con las liquidaciones antes de declarar en Coretax DJP.',
        ],
    },
    articles: [
        {
            slug: 'anatomi-selisih-pencairan-shopee-tiktok',
            date: '14 de diciembre de 2026',
            category: 'Auditoría de Pagos',
            readTime: '5 min de lectura',
            title: 'Cinco descuentos de marketplace que suelen pasar desapercibidos',
            excerpt:
                'Desde cargos de programas promocionales superpuestos hasta envíos de devolución COD cobrados dos veces: conoce los patrones que drenan la caja.',
            image: '/images/credix/umkm-packing.jpg',
            imageAlt: 'Personal de tienda en línea revisando listas de envío y etiquetas en cajas',
            paragraphs: [
                'Cuando decenas o cientos de pedidos se liquidan a la vez, el resumen de saldo del panel del vendedor rara vez muestra por qué el ingreso neto recibido es menor al esperado.',
                'La verificación por número de pedido suele revelar cinco patrones: alzas en comisiones por categoría, doble cobro en programas de envío gratis, diferencias de peso volumétrico, devoluciones COD cobradas dos veces y paquetes extraviados cuyo plazo de reclamo expiró.',
                'Nusawache ordena los pedidos con incidencias según las horas restantes para reclamar y el monto de la diferencia para priorizar los casos más urgentes.',
            ],
            takeaways: [
                'Audita la liquidación por número de pedido y no solo el saldo semanal total.',
                'Prioriza los reclamos con menos de 48 horas restantes para no perder la compensación.',
                'Agrupa fotos de báscula y guías de envío en un solo PDF antes de enviar la disputa.',
            ],
        },
        {
            slug: 'membongkar-bleeding-sku-perang-voucher',
            date: '10 de diciembre de 2026',
            category: 'Margen de Producto',
            readTime: '5 min de lectura',
            title: 'Por qué los productos más vendidos pueden dar pérdidas al sumar promos y afiliados',
            excerpt:
                'Un alto volumen de pedidos no garantiza flujo de caja sano. Calcula el margen neto real tras el costo, comisiones de afiliados, anuncios y devoluciones COD.',
            image: '/images/credix/calc-desk.jpg',
            imageAlt: 'Manos usando una calculadora en el escritorio para calcular el margen neto por producto',
            paragraphs: [
                'Vender en marketplaces hoy suma varias capas sobre la tarifa administrativa básica: programas de envío gratis, cupones de campaña, comisiones de creadores afiliados, pauta publicitaria y pérdidas de empaque cuando un pedido COD es rechazado.',
                'Si un producto ya tiene un margen estrecho y además se aplica descuento de tienda más 10% de comisión de afiliado, cada venta adicional reduce en realidad el saldo de caja.',
                'El módulo de economía unitaria y el simulador de precios de Nusawache calculan la utilidad neta real por SKU con datos reales de pago, permitiéndote probar nuevos precios o límites COD antes de aprobarlos en la Puerta B.',
            ],
            takeaways: [
                'Incluye publicidad, afiliados y reserva por devoluciones COD en el margen neto por SKU.',
                'Simula los cambios de precio y promoción antes de actualizar el precio de venta.',
                'Usa el límite de la Puerta B para que las alzas superiores al 10% siempre pasen por el propietario.',
            ],
        },
        {
            slug: 'strategi-zona-merah-cod',
            date: '6 de diciembre de 2026',
            category: 'Operación COD',
            readTime: '4 min de lectura',
            title: 'Cómo reducir pérdidas por devoluciones COD sin frenar ventas en zonas seguras',
            excerpt:
                'La tasa de rechazo COD varía mucho según la región. Mapear las devoluciones por provincia permite restringir áreas de alto riesgo sin apagar COD por completo.',
            image: '/images/credix/courier-van-cod.jpg',
            imageAlt: 'Repartidor cargando paquetes en una furgoneta mientras revisa la lista en una tableta',
            paragraphs: [
                'Desactivar el pago contra entrega (COD) en todo el país suele recortar pedidos en moda y productos básicos. En cambio, dejarlo abierto sin límites en zonas de alto rechazo dispara los costos de flete de retorno y empaques dañados.',
                'Un enfoque equilibrado consiste en agrupar la tasa de devolución por provincia según tu historial y restringir COD o exigir confirmación por mensaje solo en zonas críticas.',
                'El mapa COD de Nusawache resume paquetes devueltos y costo total de retorno más empaque por provincia como base para la decisión en la Puerta B.',
            ],
            takeaways: [
                'Distingue regiones saludables de zonas de alto retorno usando tu propio historial.',
                'Aplica confirmación de pedido o tope de monto COD en provincias de mayor riesgo.',
                'Guarda fotos del paquete antes de entregarlo al transportista como respaldo ante daños.',
            ],
        },
        {
            slug: 'arsitektur-tiga-gerbang-hitl',
            date: '2 de diciembre de 2026',
            category: 'Gobernanza de IA',
            readTime: '6 min de lectura',
            title: 'Por qué un agente de IA nunca debe cambiar precios ni documentos fiscales sin permiso',
            excerpt:
                'El rol del agente de IA es acelerar la revisión de datos y ordenar evidencias; las decisiones financieras y fiscales siempre quedan en manos del dueño.',
            image: '/images/credix/umkm-ledger.jpg',
            imageAlt: 'Manos firmando y revisando un documento oficial de aprobación con bolígrafo',
            paragraphs: [
                'En la operación de una pyme, subir un precio por error o cerrar mal una conciliación fiscal afecta de inmediato las ventas y la declaración anual. Por eso las acciones con impacto permanente exigen revisión humana.',
                'En Nusawache, el agente lee y calcula de forma autónoma para resumir diferencias, borradores de disputa y simulaciones de margen, y luego se detiene obligatoriamente en las Puertas A, B y C.',
                'Cada puerta se exige en el servidor con control de roles (HTTP 403 si no tiene permiso), tokens firmados y bloqueo ante ejecución duplicada (HTTP 409).',
            ],
            takeaways: [
                'Separa el cálculo automático de la ejecución de documentos mediante puertas de aprobación.',
                'Asegura que los permisos de equipo se apliquen directamente en el servidor backend.',
                'Incluye un campo de notas al rechazar para que el sistema recalcule un plan alternativo.',
            ],
        },
        {
            slug: 'mode-ganda-gemini-dan-fallback-deterministik',
            date: '28 de noviembre de 2026',
            category: 'Ingeniería de Sistemas',
            readTime: '5 min de lectura',
            title: 'Combinar Google Gemini y un motor en Rust para funcionar incluso sin API Key',
            excerpt:
                'Cómo Nusawache une la planificación en lenguaje natural de Google Gemini con un respaldo determinístico en el backend Laravel Rust.',
            image: '/images/credix/warehouse-aisle.jpg',
            imageAlt: 'Pasillo de almacén de comercio electrónico con estanterías de paquetes',
            paragraphs: [
                'Depender de un modelo externo para todo implica dos riesgos: caídas de red o agotamiento de cuota API, y errores aritméticos si las sumas monetarias se dejan a predicción de texto.',
                'En Nusawache, Google Gemini descompone las instrucciones del usuario y redacta el resumen de hallazgos, mientras todas las sumas monetarias y tasas fiscales se ejecutan con funciones Rust sobre MySQL.',
                'Cuando GEMINI_API_KEY no está configurada o alcanza su límite, el sistema cambia automáticamente al modo de simulación determinística ejecutando las mismas funciones Rust y las tres puertas intactas.',
            ],
            takeaways: [
                'Ejecuta cálculos monetarios y fiscales en código determinístico, nunca en texto libre.',
                'Mantén un flujo de respaldo que respete el mismo contrato de funciones ante fallos externos.',
                'Muestra con claridad el modo activo del motor en la interfaz del espacio de trabajo.',
            ],
        },
        {
            slug: 'evidence-vault-sha256-banding-marketplace',
            date: '24 de noviembre de 2026',
            category: 'Evidencia de Almacén',
            readTime: '4 min de lectura',
            title: 'Cómo armar expedientes PDF de disputa con fotos de báscula y hash SHA-256',
            excerpt:
                'Los reclamos por diferencia de peso o pérdida se verifican mucho más rápido cuando fotos de guía, hora de carga y tabla de diferencias están ordenadas.',
            image: '/images/credix/seller-tablet-shelf.jpg',
            imageAlt: 'Personal de almacén registrando y verificando paquetes con una tableta en estanterías',
            paragraphs: [
                'Muchos reclamos fracasan porque las fotos de báscula, números de guía y cálculos quedan dispersos en los teléfonos del equipo de almacén hasta vencer el plazo.',
                'La Bóveda de Evidencias de Nusawache ofrece al Administrador de Almacén un espacio dedicado para guardar fotos por ID de pedido sin ver datos de ingresos, con hash de integridad SHA-256 automático.',
                'En cuanto el propietario aprueba la Puerta A, el servidor Rust genera el PDF de disputa con la tabla de diferencias y la lista de hashes SHA-256 vinculados.',
            ],
            takeaways: [
                'Guarda las fotos de báscula asociadas al ID de pedido antes de entregar al transportista.',
                'Usa el hash SHA-256 para demostrar que la evidencia no fue alterada desde su carga.',
                'Reúne la cronología de diferencias y referencias de prueba en un solo PDF fácil de revisar.',
            ],
        },
    ],
};
