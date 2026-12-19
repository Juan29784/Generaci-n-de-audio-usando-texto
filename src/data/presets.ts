import type { DialoguePreset, StylePreset, ToneMode, VoiceOption } from '../types/audio';

export const VOICE_OPTIONS: VoiceOption[] = [
  {
    id: 'Gacrux',
    name: 'Gacrux',
    register: 'Media · Madura',
    category: 'mayores',
    bestFor: 'Ideal para personas mayores, testimonios y memoria',
    description:
      'Timbre maduro, sereno y con peso emocional, muy convincente para voces mayores cálidas y experimentadas.',
    sampleCue:
      'Cuando miro atrás y recuerdo aquella plaza en los años setenta, todavía puedo sentir el aroma del café recién molido por la mañana.',
  },
  {
    id: 'Algenib',
    name: 'Algenib',
    register: 'Grave · Curtida',
    category: 'mayores',
    bestFor: 'Ideal para ancianos sabios, crónicas y misterio',
    description:
      'Voz grave con textura ligeramente rasposa y carácter veterano, ideal para relatos profundos o personajes mayores.',
    sampleCue:
      'Escucha bien lo que voy a contarte, porque pocos recuerdan ya cómo sonaba el viento entre aquellos muros de piedra.',
  },
  {
    id: 'Sadaltager',
    name: 'Sadaltager',
    register: 'Media · Erudita',
    category: 'mayores',
    bestFor: 'Ideal para profesores veteranos y ensayos',
    description:
      'Registro pausado, reflexivo y cultivado que transmite experiencia académica y serenidad.',
    sampleCue:
      'A lo largo de décadas de estudio hemos comprobado que las ideas más duraderas nacen siempre de una buena pregunta.',
  },
  {
    id: 'Orus',
    name: 'Orus',
    register: 'Media-grave · Firme',
    category: 'mayores',
    bestFor: 'Ideal para voces adultas serenas y discursos',
    description:
      'Proyección sobria, madura y constante, pensada para discursos formales y lecturas solemnes.',
    sampleCue:
      'Hoy nos reunimos para valorar el camino recorrido y asumir con claridad el compromiso de la próxima etapa.',
  },
  {
    id: 'Kore',
    name: 'Kore',
    register: 'Media · Clara',
    category: 'exposicion',
    bestFor: 'Ideal para exposiciones orales y ponencias',
    description:
      'Articulación nítida, balanceada y estructurada para presentar temas complejos ante una audiencia.',
    sampleCue:
      'Buenos días a todos. Hoy vamos a recorrer los tres pilares clave de esta exposición y cómo se conectan con los resultados del proyecto.',
  },
  {
    id: 'Fenrir',
    name: 'Fenrir',
    register: 'Media-grave · Firme',
    category: 'exposicion',
    bestFor: 'Ideal para defensas de proyecto y charlas técnicas',
    description:
      'Proyección directa y segura, pensada para captar atención y transmitir convicción al exponer.',
    sampleCue:
      'En esta sección presentamos la evidencia principal que respalda nuestra propuesta y el impacto medible obtenido en cada etapa.',
  },
  {
    id: 'Rasalgethi',
    name: 'Rasalgethi',
    register: 'Media · Informativa',
    category: 'exposicion',
    bestFor: 'Ideal para presentaciones ejecutivas y reportes',
    description:
      'Dicción precisa y tono informativo profesional para explicar datos, métricas y conclusiones.',
    sampleCue:
      'El informe del último trimestre muestra un crecimiento sostenido en la adopción regional y una reducción clara de los tiempos de entrega.',
  },
  {
    id: 'Puck',
    name: 'Puck',
    register: 'Media-alta · Expresiva',
    category: 'exposicion',
    bestFor: 'Ideal para exposiciones divulgativas y pódcast',
    description:
      'Tono ágil, entusiasta y cercano para mantener el interés en presentaciones dinámicas.',
    sampleCue:
      '¡Hola! Antes de pasar a la siguiente diapositiva, veamos un dato curioso que explica por qué este fenómeno ocurre más rápido de lo que pensamos.',
  },
  {
    id: 'Leda',
    name: 'Leda',
    register: 'Aguda · Juvenil',
    category: 'exposicion',
    bestFor: 'Ideal para cápsulas educativas y tono fresco',
    description:
      'Voz ligera, luminosa y expresiva para contenido divulgativo, bienvenida y aprendizaje.',
    sampleCue:
      '¿Sabías que con un par de ajustes sencillos puedes transformar cualquier texto escrito en una narración mucho más viva?',
  },
  {
    id: 'Charon',
    name: 'Charon',
    register: 'Grave · Serena',
    category: 'narrativa',
    bestFor: 'Ideal para audioguías, misterio y documentales',
    description:
      'Voz profunda, pausada y envolvente para describir obras, escenas nocturnas y relatos históricos.',
    sampleCue:
      'Ante nosotros se encuentra una pieza clave de la exposición: obsérvese el trazo diagonal y el juego de luces en el centro.',
  },
  {
    id: 'Sulafat',
    name: 'Sulafat',
    register: 'Media · Cálida',
    category: 'narrativa',
    bestFor: 'Ideal para relatos nostálgicos y memorias',
    description:
      'Timbre cálido y cercano que aporta ternura y autenticidad a cartas, crónicas y audiolibros.',
    sampleCue:
      'Guardábamos aquellas postales en una caja de lata azul, convencidos de que el verano duraría para siempre.',
  },
  {
    id: 'Vindemiatrix',
    name: 'Vindemiatrix',
    register: 'Media · Delicada',
    category: 'narrativa',
    bestFor: 'Ideal para poesía, introspección y calma',
    description:
      'Voz suave, delicada y pausada para textos literarios intimistas y lecturas contemplativas.',
    sampleCue:
      'La tarde caía despacio sobre el jardín, dejando apenas un murmullo de hojas entre las ramas.',
  },
  {
    id: 'Schedar',
    name: 'Schedar',
    register: 'Media-grave · Constante',
    category: 'narrativa',
    bestFor: 'Ideal para audiolibros y PDFs extensos',
    description:
      'Ritmo parejo y descansado diseñado para sesiones largas de lectura continua sin fatiga.',
    sampleCue:
      'Capítulo primero. Antes de emprender la travesía, cada integrante revisó el mapa con detenimiento bajo la lámpara del muelle.',
  },
  {
    id: 'Aoede',
    name: 'Aoede',
    register: 'Media · Natural',
    category: 'narrativa',
    bestFor: 'Ideal para narrativa contemporánea y ensayos',
    description:
      'Fluidez natural y relajada, muy versátil para artículos largos y comentarios culturales.',
    sampleCue:
      'Leer en voz alta cambia la manera en que percibimos el ritmo de una frase y revela matices que en silencio pasan inadvertidos.',
  },
  {
    id: 'Zephyr',
    name: 'Zephyr',
    register: 'Media · Suave',
    category: 'narrativa',
    bestFor: 'Ideal para recorridos guiados y explicaciones amables',
    description:
      'Cadencia cálida y amable para introducir conceptos paso a paso con cercanía.',
    sampleCue:
      'Te invitamos a avanzar con calma por esta sala mientras repasamos los materiales originales y su historia.',
  },
];

export const TONE_MODES: ToneMode[] = [
  {
    id: 'exposicion',
    label: 'Exposición oral',
    stylePrompt:
      'Expositor claro, seguro y estructurado en español, con pausas naturales para presentar ideas ante una audiencia',
    expressive: false,
    recommendedVoice: 'Kore',
  },
  {
    id: 'narrativo',
    label: 'Narrativo',
    stylePrompt:
      'Narrador literario envolvente en español, ritmo fluido y cadencia cuidada para relatar historias o crónicas',
    expressive: false,
    recommendedVoice: 'Schedar',
  },
  {
    id: 'elocuente',
    label: 'Elocuente',
    stylePrompt:
      'Orador elocuente, persuasivo y con proyección firme en español, enfatizando argumentos clave con elegancia',
    expressive: true,
    recommendedVoice: 'Fenrir',
  },
  {
    id: 'misterioso',
    label: 'Misterioso',
    stylePrompt:
      'Voz baja, intrigante y misteriosa en español, ritmo pausado con suspenso sutil en cada frase',
    expressive: true,
    recommendedVoice: 'Charon',
  },
  {
    id: 'nostalgico',
    label: 'Nostálgico',
    stylePrompt:
      'Voz cálida, melancólica y nostálgica en español, evocando recuerdos lejanos con suavidad y pausa',
    expressive: true,
    recommendedVoice: 'Sulafat',
  },
  {
    id: 'persona-mayor',
    label: 'Persona mayor',
    stylePrompt:
      'Voz de persona mayor sabia y entrañable en español, timbre maduro y vivido, ritmo pausado y respiración natural',
    expressive: true,
    recommendedVoice: 'Gacrux',
  },
  {
    id: 'audioguia',
    label: 'Audioguía',
    stylePrompt:
      'Narrador sereno y culto de audioguía de museo en español, tono pausado, evocador y descriptivo',
    expressive: false,
    recommendedVoice: 'Charon',
  },
];

export const STYLE_PRESETS: StylePreset[] = [
  {
    id: 'exposicion-oral',
    label: 'Guion de exposición',
    stylePrompt: TONE_MODES[0].stylePrompt,
    recommendedVoice: 'Kore',
    expressive: false,
    sampleText:
      'Buenos días y gracias por acompañarnos en esta exposición. En los próximos minutos abordaremos el planteamiento del problema, la metodología aplicada y las conclusiones principales de nuestra investigación.\n\nPara comenzar, conviene observar cómo ha evolucionado el escenario durante la última década y por qué este punto marca un cambio decisivo.',
  },
  {
    id: 'relato-misterioso',
    label: 'Relato misterioso',
    stylePrompt: TONE_MODES[3].stylePrompt,
    recommendedVoice: 'Algenib',
    expressive: true,
    sampleText:
      'Nadie en el pueblo recordaba quién había cerrado la puerta del faro aquella noche de noviembre. <breath> Sin embargo, cada vez que subía la marea, una luz tenue volvía a encenderse detrás del cristal empañado.',
  },
  {
    id: 'memoria-mayor',
    label: 'Recuerdo nostálgico',
    stylePrompt: TONE_MODES[5].stylePrompt,
    recommendedVoice: 'Gacrux',
    expressive: true,
    sampleText:
      'Cuando yo era joven, el tren de la tarde tardaba casi tres horas en cruzar el valle. <breath> Nadie tenía prisa por llegar; la gente abría las ventanillas y conversaba de pueblo en pueblo como si el tiempo nos perteneciera.',
  },
  {
    id: 'audioguia-museo',
    label: 'Audioguía de museo',
    stylePrompt: TONE_MODES[6].stylePrompt,
    recommendedVoice: 'Charon',
    expressive: false,
    sampleText:
      'Sala dos: Geometría y luz. En esta obra de gran formato, la composición se organiza alrededor de un eje silencioso que invita al espectador a detenerse.\n\nSi observamos el cuadrante superior izquierdo, notaremos cómo los pigmentos minerales generan profundidad sin recurrir a contornos marcados.',
  },
];

export const DIALOGUE_PRESETS: DialoguePreset[] = [
  {
    id: 'exposicion-dupla',
    label: 'Exposición en dupla',
    speakers: [
      {
        id: 'A',
        name: 'Sofía',
        voiceName: 'Kore',
        style: 'Expositora principal clara, estructurada y segura ante audiencia',
      },
      {
        id: 'B',
        name: 'Daniel',
        voiceName: 'Fenrir',
        style: 'Co-expositor técnico firme y preciso al explicar resultados',
      },
    ],
    turns: [
      {
        speakerId: 'A',
        text: 'Bienvenidos a nuestra exposición. Hoy presentaremos el diagnóstico inicial y la propuesta de mejora desarrollada durante este trimestre.',
      },
      {
        speakerId: 'B',
        text: 'Así es, Sofía. En la primera fase analizamos tres indicadores clave que nos permitieron detectar el cuello de botella principal.',
      },
      {
        speakerId: 'A',
        text: 'Con esa base, pasamos ahora a revisar las soluciones implementadas y el impacto observado en las pruebas de campo.',
      },
    ],
  },
  {
    id: 'abuelo-nieta',
    label: 'Relato generacional',
    speakers: [
      {
        id: 'A',
        name: 'Don Mateo',
        voiceName: 'Algenib',
        style: 'Hombre mayor de 75 años, voz grave, sabia, nostálgica y pausada',
      },
      {
        id: 'B',
        name: 'Clara',
        voiceName: 'Leda',
        style: 'Joven curiosa, cálida y atenta',
      },
    ],
    turns: [
      {
        speakerId: 'B',
        text: 'Abuelo, ¿de verdad escribían todas las cartas a mano antes de enviarlas por barco?',
      },
      {
        speakerId: 'A',
        text: '<breath> Claro que sí, hija. Uno pensaba cada palabra con calma, porque sabía que la respuesta tardaría semanas en cruzar el océano.',
      },
      {
        speakerId: 'B',
        text: '|mhm| Me gustaría haber vivido ese ritmo aunque fuera un día.',
      },
    ],
  },
];

export const EXPRESSIVE_CUES = [
  { token: '<breath>', label: 'Respiración' },
  { token: '<laugh>', label: 'Risa breve' },
  { token: '<gasp>', label: 'Sorpresa' },
  { token: '|mhm|', label: 'Asentimiento (mhm)' },
  { token: '|yeah|', label: 'Afirmación (yeah)' },
];
