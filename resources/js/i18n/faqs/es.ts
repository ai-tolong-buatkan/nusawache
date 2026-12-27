import type { FaqStackItem } from '../../components/FaqStackingCards';

export const CONTACT_FAQS_ES: readonly FaqStackItem[] = [
    {
        q: '¿Puedo probar Nusawache sin subir los datos de mi tienda?',
        a: 'Sí. Pulsa Abrir Sandbox para explorar 450 pedidos de ejemplo de Shopee, TikTok Shop y Tokopedia junto con el flujo de 3 puertas de aprobación sin registrarte ni preparar archivos.',
    },
    {
        q: '¿Qué diferencia hay entre una cuenta personal y el modo Sandbox?',
        a: 'Una cuenta personal (por correo o Google) empieza vacía para mostrar únicamente los datos de tu tienda. El modo Sandbox está siempre separado y utiliza 450 pedidos de práctica.',
    },
    {
        q: '¿Puedo iniciar sesión con mi cuenta de Google?',
        a: 'Sí. Tanto en la página de inicio de sesión como en la de registro puedes usar Google o el correo con contraseña.',
    },
    {
        q: '¿Qué formatos de datos de marketplace admite Nusawache?',
        a: 'Actualmente admite informes de liquidación CSV de Shopee, TikTok Shop y Tokopedia, además de resúmenes mensuales e-Bupot PPh 22 y listas de costo por producto (HPP).',
    },
    {
        q: '¿Qué ocurre si el orden o los nombres de columna de mi CSV son distintos?',
        a: 'No hace falta editar el archivo en Excel celda por celda. La página de Importación incluye mapeo manual para elegir las columnas de pedido, precio, descuento y fecha.',
    },
    {
        q: '¿Hay archivos CSV de ejemplo como guía antes de subir?',
        a: 'Sí. En la página de Importación puedes descargar plantillas CSV recomendadas antes de subir los informes reales de tu tienda.',
    },
    {
        q: '¿Qué pasa si subo por error el mismo informe dos veces?',
        a: 'El sistema reconoce los códigos de pedido ya guardados y omite los duplicados para no contar dos veces ni ventas ni diferencias.',
    },
    {
        q: '¿Qué se muestra en el panel antes de subir datos en una cuenta nueva?',
        a: 'Muestra un estado vacío claro con el enlace al primer paso en Importación de Datos, sin cifras inventadas ni tiendas ficticias.',
    },
    {
        q: '¿Es necesario ingresar el costo (HPP) de cada producto?',
        a: 'Es muy recomendable para calcular el margen neto exacto por SKU. Puedes añadir o actualizar los costos en cualquier momento desde la pestaña de productos en Importación.',
    },
    {
        q: '¿Cómo funciona la Bóveda de Evidencias para el equipo de almacén?',
        a: 'El personal elige el número de pedido y sube la foto de la báscula o etiqueta de envío. La imagen queda guardada con huella de integridad automática para adjuntarla en reclamos.',
    },
    {
        q: '¿Qué tipos de comisiones o diferencias de pago se revisan?',
        a: 'Nusawache revisa cargos administrativos por encima de la tarifa, promociones cobradas dos veces, diferencias de peso volumétrico, envíos de devolución COD duplicados y paquetes perdidos sin compensación.',
    },
    {
        q: '¿Cuál es el monto mínimo para marcar un pedido como reclamable?',
        a: 'Los pedidos con una diferencia superior a IDR 500 se marcan automáticamente para que priorices los descuentos que afectan tu flujo de caja.',
    },
    {
        q: '¿Cómo ayuda el sistema a priorizar qué reclamos enviar primero?',
        a: 'La lista se ordena por el tiempo restante de la fecha límite y el importe del reclamo, colocando los casos más urgentes arriba.',
    },
    {
        q: '¿Cómo se detecta el envío de devolución COD cobrado dos veces?',
        a: 'El sistema cruza el historial de paquetes devueltos con los descuentos de liquidación. Cuando detecta doble cobro de devolución, lo marca para la Puerta A.',
    },
    {
        q: '¿Para qué sirve el mapa de devoluciones COD por provincia?',
        a: 'Resume las entregas fallidas y el costo estimado de empaque perdido por provincia según tus pedidos, permitiendo limitar COD solo en zonas de riesgo.',
    },
    {
        q: '¿Qué significan Pérdida, Ajustado y Saludable en los reportes de productos?',
        a: 'Pérdida indica margen neto bajo 0% tras descontar cargos y reservas de devolución. Ajustado está entre 0% y 8% y conviene vigilarlo en promociones. Saludable supera el 8%.',
    },
    {
        q: '¿Cómo uso el simulador de precios antes de cambiar precios en la plataforma?',
        a: 'El laboratorio de Margen y COD incluye 5 controles deslizantes: cupón del vendedor, comisión administrativa, afiliados, tasa de devolución COD y subsidio de envío. El punto de equilibrio se actualiza al instante.',
    },
    {
        q: '¿El simulador avisa si un descuento es demasiado alto?',
        a: 'Sí. Cuando la suma de descuentos y comisiones baja el margen neto de 5%, aparece una advertencia para ajustar el precio antes de lanzar la campaña.',
    },
    {
        q: '¿Puede detectar subidas mensuales de comisiones del marketplace?',
        a: 'Sí. Al subir informes mensuales de forma regular, el monitor compara el promedio de comisiones del mes anterior y el actual para detectar cambios de tarifa.',
    },
    {
        q: '¿Qué incluye el PDF de reclamo generado tras aprobar la Puerta A?',
        a: 'Incluye los códigos de pedido en disputa, el cálculo esperado, el monto total reclamado y las referencias a las fotos de báscula y etiquetas del almacén.',
    },
    {
        q: 'Si tengo varias tiendas con nombres distintos, ¿cómo se calcula el tope de IDR 500 millones?',
        a: 'Nusawache suma la facturación de todas las tiendas bajo el mismo titular (mismo NIK o NPWP de 16 dígitos) durante el año fiscal, en lugar de separarlo por tienda.',
    },
    {
        q: '¿Qué diferencia hay entre cupones de la tienda y subsidios de plataforma en impuestos?',
        a: 'Los cupones financiados por el vendedor reducen la base imponible (DPP), mientras que los subsidiados por el marketplace no. El sistema los separa automáticamente.',
    },
    {
        q: '¿Cuándo se activan las alertas del límite PMK 37/2025?',
        a: 'El aviso temprano se activa al llegar al 85% del tope de IDR 500 millones y pasa a urgente al superar el 95%, dando tiempo para preparar documentos.',
    },
    {
        q: '¿Cómo revisa el sistema el PPh 22 de los pedidos devueltos?',
        a: 'Cruza los pedidos devueltos con el resumen mensual e-Bupot para detectar retenciones aún no corregidas antes de declarar.',
    },
    {
        q: '¿Qué contiene el archivo CSV Coretax descargado de Nusawache?',
        a: 'Contiene la facturación bruta combinada, ajustes de cupones del vendedor, correcciones por devolución y el resumen del 0,5% de PPh 22 cerrado por el propietario en la Puerta C.',
    },
    {
        q: '¿Para qué sirven las 3 puertas de aprobación (A, B y C)?',
        a: 'La Puerta A detiene la creación del PDF de reclamo hasta que eliges los pedidos. La Puerta B detiene cambios de precio o reglas COD. La Puerta C bloquea la hoja fiscal PMK 37/2025.',
    },
    {
        q: '¿Puedo editar las cifras propuestas o rechazar el plan antes de aprobar?',
        a: 'Sí. Puedes excluir pedidos en la Puerta A, editar precios en la Puerta B o rechazar con una nota para que el sistema recalcule una alternativa.',
    },
    {
        q: '¿Cómo se reparten los permisos entre los 4 roles del equipo?',
        a: 'El Propietario tiene acceso total incluida la Puerta C fiscal. Finanzas sube CSV y opera las Puertas A y B (alza máxima de 10%). Almacén sube fotos sin ver ventas. El Contador Externo solo lee y descarga documentos fiscales cerrados.',
    },
    {
        q: '¿Cómo recibo alertas de plazos de reclamo fuera de la aplicación?',
        a: 'Desde Auditoría y Archivo, el Propietario o Finanzas puede enviar alertas de vencimiento (menos de 24 horas) y cuota fiscal por Telegram, correo o Webhook.',
    },
    {
        q: '¿Nusawache sustituye a un asesor fiscal certificado?',
        a: 'No. Nusawache ordena los registros, revisa PPh 22 y prepara borradores CSV Coretax. Las declaraciones oficiales deben revisarse con un contador o asesor autorizado.',
    },
];
