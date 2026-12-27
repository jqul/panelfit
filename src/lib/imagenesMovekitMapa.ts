// Cruce entre los nombres de los ejercicios (en español, sin acentos ni mayúsculas) y el ejercicio de MoveKit
// (https://movekit.com, vídeos 3D de 480p con marca de agua). Agrupado por slug para que pese poco.
//
// SOLO PARA USO PERSONAL: los vídeos de previews.movekit.com son una vista previa de evaluación y su licencia no permite
// ofrecerlos en producción. Por eso este módulo se carga bajo demanda solo si el perfil del entrenador lo activa
// expresamente (lib/imagenesMovekit.ts) y nunca entra en el paquete inicial.
//
// Generado a partir del cruce con free-exercise-db (el de las fotos) y del cruce que publica MoveKit, revisado a mano, más los
// nombres que de verdad se escriben en los planes. Un ejercicio que no está aquí no enseña vídeo: mejor ninguno que uno equivocado.
export const MOVEKIT_POR_SLUG: Record<string, string[]> = {
 'arnold-press': [
  'press arnold',
  'press arnold con mancuerna'
 ],
 'assault-bike': [
  'air bicicleta',
  'airbike',
  'assault bike',
  'bicicleta de aire'
 ],
 'back-extension': [
  'extension lumbar',
  'hiperextension',
  'hiperextension a 45 grados',
  'hiperextensiones'
 ],
 'band-assisted-pull-up': [
  'dominadas con banda'
 ],
 'band-lateral-raise': [
  'elevaciones laterales con banda'
 ],
 'band-overhead-press': [
  'press de hombro con banda elastica',
  'press de hombros con banda'
 ],
 'band-squat': [
  'sentadilla con banda',
  'sentadilla con banda elastica'
 ],
 'barbell-bench-press': [
  'banca',
  'banca ligero',
  'banca parada',
  'press banca',
  'press banca con barra',
  'press banca pesado',
  'press banca plano',
  'press banca tumbado',
  'press de banca'
 ],
 'barbell-bent-over-row': [
  'remo',
  'remo con barra',
  'remo con barra inclinado',
  'remo en barra',
  'remo en barra o gironda',
  'remo inclinado con barra'
 ],
 'barbell-clean-and-jerk': [
  'clean and jerk'
 ],
 'barbell-close-grip-bench-press': [
  'press banca agarre cerrado',
  'press banca con agarre cerrado',
  'press cerrado',
  'press cerrado close grip bench press'
 ],
 'barbell-curl': [
  'curl',
  'curl biceps barra',
  'curl con barra',
  'curl de biceps',
  'curl de biceps con barra'
 ],
 'barbell-deadlift': [
  'peso muerto',
  'peso muerto con barra',
  'peso muerto convencional',
  'peso muerto pesado'
 ],
 'barbell-drag-curl': [
  'curl drag'
 ],
 'barbell-forward-lunges': [
  'zancada con barra',
  'zancadas con barra'
 ],
 'barbell-glute-bridge': [
  'gluteo puente con barra',
  'puente de gluteo con barra'
 ],
 'barbell-hack-squat': [
  'sentadilla hack con barra'
 ],
 'barbell-hip-thrust': [
  'empuje de cadera',
  'hip thrust',
  'hip thrust con barra'
 ],
 'barbell-incline-bench-press': [
  'press banca inclinado',
  'press inclinado',
  'press inclinado con barra'
 ],
 'barbell-overhead-press': [
  'press militar',
  'press militar barra',
  'press militar con barra',
  'press militar de pie',
  'press militar de pie con barra'
 ],
 'barbell-power-snatch': [
  'power snatch'
 ],
 'barbell-rack-pull': [
  'rack pull'
 ],
 'barbell-romanian-deadlift': [
  'peso muerto rumano',
  'peso muerto rumano con barra'
 ],
 'barbell-shrug': [
  'encogimiento de hombros con barra',
  'encogimiento de hombros con barra shrugs',
  'encogimientos',
  'encogimientos con barra',
  'encogimientos de hombros'
 ],
 'barbell-snatch': [
  'snatch'
 ],
 'barbell-squat': [
  'sentadilla',
  'sentadilla barra',
  'sentadilla barra alta',
  'sentadilla con barra',
  'sentadilla libre',
  'sentadilla pesada',
  'sentadilla tempo',
  'sentadilla trasera',
  'sentadillas'
 ],
 'barbell-upright-row': [
  'remo al menton',
  'remo al menton con barra',
  'remo vertical'
 ],
 'battle-ropes': [
  'battle ropes',
  'cuerdas de batalla'
 ],
 'behind-the-neck-press': [
  'press tras nuca'
 ],
 'bench-dips': [
  'fondos de triceps en banco',
  'fondos en banco',
  'fondos en banco con lastre',
  'fondos entre bancos'
 ],
 'bodyweight-russian-twist': [
  'giro ruso',
  'giro ruso sentado',
  'giros rusos',
  'russian twist'
 ],
 'box-jump': [
  'box jump',
  'box jump salto al cajon',
  'salto al cajon'
 ],
 'cable-30-degree-shrug': [
  'encogimiento de hombros con polea'
 ],
 'cable-bar-curl': [
  'curl con banda de pie',
  'curl en polea'
 ],
 'cable-bar-pushdown': [
  'extension de triceps en polea',
  'extension de triceps en polea con barra recta',
  'extension triceps polea',
  'jalon de triceps',
  'press down',
  'triceps en polea'
 ],
 'cable-chest-press': [
  'press de pecho en polea de pie'
 ],
 'cable-front-raise': [
  'elevacion frontal con polea',
  'elevaciones frontales en polea'
 ],
 'cable-kickback': [
  'patada de gluteo en polea'
 ],
 'cable-low-single-arm-lateral-raise': [
  'elevaciones laterales en polea'
 ],
 'cable-overhead-press': [
  'press de hombro con polea'
 ],
 'cable-pallof-press': [
  'pallof press'
 ],
 'cable-pull-through': [
  'pull through en polea'
 ],
 'cable-rope-hammer-curl': [
  'curl martillo con cuerda',
  'curl martillo en polea'
 ],
 'cable-rope-overhead-tricep-extension': [
  'extension de triceps por encima de la cabeza en polea'
 ],
 'cable-rope-pushdown': [
  'extension de triceps con cuerda',
  'extension de triceps en polea con cuerda'
 ],
 'cable-standing-rear-delt-fly': [
  'pajaros en polea'
 ],
 'cable-straight-bar-reverse-curl': [
  'curl inverso con polea'
 ],
 'calf-raise-seated': [
  'elevacion de gemelo sentado con maquina de palanca',
  'elevacion de talones sentado',
  'gemelos sentado'
 ],
 'chin-ups': [
  'dominada supina',
  'dominadas agarre supino',
  'dominadas con agarre estrecho',
  'dominadas supinas'
 ],
 'close-grip-barbell-curl': [
  'curl de pie agarre cerrado con barra'
 ],
 'close-grip-incline-push-up': [
  'inclinado agarre cerrado flexion'
 ],
 'cross-body-hammer-curl': [
  'curl de biceps cruzado cross body'
 ],
 'crunches': [
  'abdominal',
  'abdominales',
  'crunch',
  'crunch abdominal'
 ],
 'cuban-press': [
  'cuban press'
 ],
 'dead-bug': [
  'dead bug'
 ],
 'decline-barbell-bench-press': [
  'press banca declinado',
  'press declinado con barra'
 ],
 'decline-crunch': [
  'crunch en banco declinado',
  'declinado abdominal'
 ],
 'decline-machine-chest-press': [
  'press de pecho declinado con maquina de palanca'
 ],
 'decline-push-up': [
  'declinado flexion',
  'flexiones declinadas'
 ],
 'deficit-deadlift': [
  'peso muerto deficit'
 ],
 'dumbbell-bench-press': [
  'press banca con mancuernas',
  'press con mancuernas'
 ],
 'dumbbell-chest-fly': [
  'apertura con mancuerna',
  'aperturas',
  'aperturas con mancuernas',
  'aperturas con mancuernas planas',
  'aperturas en banco',
  'aperturas tumbado mancuernas'
 ],
 'dumbbell-concentration-curl': [
  'curl concentrado',
  'curl concentrado con mancuerna'
 ],
 'dumbbell-curl': [
  'curl biceps mancuernas',
  'curl con mancuernas',
  'curl de biceps alterno',
  'curl de biceps alterno con mancuerna',
  'curl de biceps con mancuerna',
  'curl de biceps con mancuernas'
 ],
 'dumbbell-decline-bench-press': [
  'press declinado',
  'press declinado con mancuernas',
  'press declinado mancuernas'
 ],
 'dumbbell-decline-chest-fly': [
  'apertura declinado con mancuerna',
  'aperturas declinadas con mancuernas'
 ],
 'dumbbell-decline-skullcrusher': [
  'extension de triceps declinado con mancuerna'
 ],
 'dumbbell-farmer-carry': [
  'farmer walk paseo del granjero',
  'paseo del granjero'
 ],
 'dumbbell-front-raise': [
  'elevacion frontal con mancuerna',
  'elevaciones frontales',
  'elevaciones frontales con mancuernas'
 ],
 'dumbbell-hammer-curl': [
  'curl martillo',
  'curl martillo con mancuerna',
  'curl martillo con mancuernas'
 ],
 'dumbbell-incline-bench-press': [
  'press inclinado con mancuernas',
  'press inclinado mancuernas',
  'presss inclinado mancuernas'
 ],
 'dumbbell-incline-chest-fly': [
  'apertura inclinado con mancuerna',
  'aperturas en banco inclinado',
  'aperturas inclinadas con mancuernas'
 ],
 'dumbbell-incline-curl': [
  'curl de biceps en banco inclinado',
  'curl en banco inclinado con mancuernas',
  'curl inclinado',
  'curl inclinado con mancuerna',
  'curl inclinado con mancuernas'
 ],
 'dumbbell-incline-row': [
  'remo inclinado con mancuerna'
 ],
 'dumbbell-lateral-raise': [
  'elevacion lateral',
  'elevacion lateral con mancuernas',
  'elevaciones laterales',
  'elevaciones laterales con mancuernas',
  'vuelos laterales'
 ],
 'dumbbell-preacher-curl': [
  'curl predicador con mancuerna'
 ],
 'dumbbell-reverse-lunge': [
  'zancada posterior con mancuerna'
 ],
 'dumbbell-seated-full-lateral-raise': [
  'elevaciones laterales sentado'
 ],
 'dumbbell-seated-overhead-press': [
  'press de hombro con mancuernas',
  'press de hombros con mancuernas',
  'press hombro mancuernas',
  'press militar con mancuernas',
  'press militar mancuernas'
 ],
 'dumbbell-shrug': [
  'encogimiento de hombros con mancuerna',
  'encogimiento de hombros con mancuernas',
  'encogimientos con mancuernas'
 ],
 'dumbbell-single-arm-row': [
  'remo a una mano con mancuerna',
  'remo con mancuerna',
  'remo con mancuerna a una mano',
  'remo mancuerna una mano'
 ],
 'dumbbell-skullcrusher': [
  'extension de triceps tumbado con mancuerna'
 ],
 'dumbbell-squat': [
  'sentadilla con mancuerna',
  'sentadilla con mancuernas'
 ],
 'dumbbell-stiff-leg-deadlift': [
  'peso muerto con mancuernas',
  'peso muerto rumano con mancuerna',
  'peso muerto rumano con mancuernas'
 ],
 'dumbbell-tricep-kickback': [
  'patada de triceps',
  'patada de triceps con mancuerna'
 ],
 'elbow-side-plank': [
  'plancha lateral'
 ],
 'elliptical': [
  'eliptica'
 ],
 'ez-bar-skullcrusher': [
  'extension de triceps con barra z',
  'extension de triceps tumbado con barra z',
  'press frances',
  'press frances con barra z',
  'rompecraneos'
 ],
 'front-plank': [
  'plancha',
  'plancha frontal',
  'plancha plank'
 ],
 'front-squat': [
  'sentadilla frontal',
  'sentadilla frontal con barra',
  'sentadilla frontal front squat'
 ],
 'glute-bridge': [
  'glute bridge',
  'puente de gluteo',
  'puente de gluteo glute bridge'
 ],
 'good-mornings': [
  'buenos dias',
  'buenos dias good morning',
  'good morning'
 ],
 'hammer-strength-iso-lateral-row': [
  'remo en maquina hammer'
 ],
 'hang-clean': [
  'hang clean'
 ],
 'incline-machine-chest-press': [
  'press de pecho inclinado con maquina de palanca',
  'press inclinado en maquina'
 ],
 'incline-push-up': [
  'flexiones inclinadas',
  'inclinado flexion'
 ],
 'indoor-cycling-spin': [
  'bicicleta de spinning',
  'bicicleta estatica'
 ],
 'inverted-row': [
  'dominadas australianas',
  'remo invertido'
 ],
 'jm-press': [
  'press jm'
 ],
 'jump-rope': [
  'comba',
  'salto con cuerda',
  'saltos a la comba',
  'saltos a la comba gemelo'
 ],
 'jump-squats': [
  'sentadilla con salto',
  'sentadilla con salto jump squat',
  'sentadilla salto'
 ],
 'kettlebell-goblet-squat': [
  'sentadilla goblet',
  'sentadilla goblet con mancuerna'
 ],
 'kettlebell-seated-overhead-press': [
  'press sentado con kettlebell'
 ],
 'kettlebell-single-arm-row': [
  'remo a un brazo con kettlebell'
 ],
 'kettlebell-thruster': [
  'thruster con kettlebell'
 ],
 'kettlebell-windmill': [
  'kettlebell windmill'
 ],
 'kneeling-cable-crunch': [
  'abdominal en polea',
  'crunch con cuerda en polea',
  'crunch en polea',
  'crunch en polea cable crunch'
 ],
 'lunge-walking': [
  'zancadas',
  'zancadas alternas',
  'zancadas caminando'
 ],
 'lying-cambered-barbell-row': [
  'remo cambered barra tumbado'
 ],
 'lying-leg-curl': [
  'curl femoral',
  'curl femoral en maquina',
  'curl femoral tumbado',
  'leg curl'
 ],
 'lying-straight-leg-raise': [
  'elevacion de piernas',
  'elevacion de piernas en banco'
 ],
 'machine-assisted-pull-up': [
  'dominadas asistidas'
 ],
 'machine-chest-press': [
  'press de pecho con maquina de palanca',
  'press de pecho en maquina'
 ],
 'machine-crunch': [
  'crunch en maquina'
 ],
 'machine-dips': [
  'fondos en maquina'
 ],
 'machine-face-pulls': [
  'face pull',
  'face pull con banda',
  'face pull con cuerda',
  'facepull'
 ],
 'machine-hack-squat': [
  'sentadilla hack',
  'sentadilla hack en maquina',
  'sentadilla hack hack squat'
 ],
 'machine-hip-abduction': [
  'abduccion en maquina',
  'abductores en maquina'
 ],
 'machine-hip-adduction': [
  'aduccion en maquina',
  'aductores en maquina'
 ],
 'machine-lateral-raise': [
  'elevaciones laterales en maquina'
 ],
 'machine-leg-extension': [
  'extension cuadriceps',
  'extension de cuadriceps',
  'extension de cuadriceps en maquina',
  'extension de piernas',
  'leg extension'
 ],
 'machine-leg-press': [
  'prensa',
  'prensa 45',
  'prensa de piernas',
  'prensa de piernas leg press',
  'prensa inclinada'
 ],
 'machine-neutral-row': [
  'remo en maquina',
  'remo maquina'
 ],
 'machine-preacher-curl': [
  'curl en maquina predicador'
 ],
 'machine-seated-cable-row': [
  'remo en polea',
  'remo en polea baja',
  'remo sentado con polea',
  'remo sentado en polea'
 ],
 'machine-tricep-extension': [
  'extension de triceps en maquina'
 ],
 'mountain-climber': [
  'escaladores mountain climbers',
  'mountain climbers'
 ],
 'muscle-up': [
  'muscle up'
 ],
 'neutral-grip-lat-pulldown': [
  'jalon al pecho con agarre en v',
  'jalon con agarre en v'
 ],
 'parralel-bar-dips': [
  'fondos',
  'fondos en paralelas',
  'fondos en paralelas pecho'
 ],
 'plate-front-raise': [
  'elevaciones frontales con disco'
 ],
 'power-clean': [
  'power clean'
 ],
 'pull-ups': [
  'dominada',
  'dominada prona',
  'dominadas',
  'dominadas con agarre ancho',
  'dominadas pronas'
 ],
 'push-up': [
  'flexion',
  'flexiones',
  'flexiones de brazos',
  'flexiones push ups'
 ],
 'reverse-crunch': [
  'crunch inverso'
 ],
 'reverse-grip-barbell-curl': [
  'curl inverso',
  'curl inverso con barra'
 ],
 'reverse-grip-incline-push-up': [
  'inclinado agarre inverso flexion'
 ],
 'reverse-grip-tricep-pushdown': [
  'extension de triceps en polea con agarre supino',
  'extension de triceps en polea inversa'
 ],
 'reverse-hyperextension': [
  'hiperextension inversa'
 ],
 'reverse-pec-deck': [
  'aperturas en maquina pec deck inverso',
  'pajaros en maquina',
  'pajaros en maquina invertida'
 ],
 'rowing-machine-steady-state': [
  'maquina de remo',
  'remo ergometro'
 ],
 'seated-barbell-military-press': [
  'press militar sentado',
  'press militar sentado con barra'
 ],
 'seated-calf-raise': [
  'elevacion de gemelo sentado con barra'
 ],
 'seated-dumbbell-curl': [
  'curl sentado con mancuerna'
 ],
 'seated-leg-curl': [
  'curl femoral sentado'
 ],
 'selectorized-overhead-press-machine': [
  'press de hombros en maquina'
 ],
 'single-arm-dumbbell-overhead-press': [
  'press de hombro a un brazo con mancuerna'
 ],
 'single-arm-lat-pulldown': [
  'jalon a un brazo',
  'jalon a un brazo con polea'
 ],
 'single-leg-glute-bridge': [
  'puente de gluteo a una pierna'
 ],
 'sissy-squat': [
  'sissy squat'
 ],
 'sit-up': [
  'sit up'
 ],
 'smith-machine-bench-press': [
  'press banca en multipower',
  'press en multipower smith machine'
 ],
 'smith-machine-calf-raise': [
  'elevacion de talones en multipower'
 ],
 'smith-machine-decline-bench-press': [
  'press declinado en multipower'
 ],
 'smith-machine-incline-bench-press': [
  'press inclinado en multipower'
 ],
 'smith-machine-overhead-press': [
  'press de hombro con maquina smith',
  'press de hombros en multipower',
  'press militar en multipower'
 ],
 'smith-machine-squat': [
  'sentadilla con maquina smith',
  'sentadilla en multipower',
  'sentadilla smith machine'
 ],
 'spider-curl': [
  'curl arana',
  'curl spider'
 ],
 'split-jerk': [
  'split jerk'
 ],
 'stability-ball-leg-curl': [
  'curl femoral con balon'
 ],
 'stair-climber': [
  'escaladora'
 ],
 'standing-calf-raise-machine': [
  'elevacion de gemelo de pie con maquina de palanca',
  'elevacion de talones',
  'elevacion de talones de pie en maquina',
  'elevacion de talones de pie gemelo',
  'elevacion de talones gemelo',
  'gemelos de pie'
 ],
 'straight-arm-lat-pulldown': [
  'jalon con brazos rectos',
  'pullover en polea'
 ],
 'sumo-deadlift': [
  'peso muerto sumo',
  'peso muerto sumo con barra'
 ],
 'supermans': [
  'superman'
 ],
 'trap-bar-deadlift': [
  'peso muerto con barra hexagonal'
 ],
 'treadmill-run': [
  'cinta de correr'
 ],
 'weighted-pull-ups': [
  'dominadas con lastre',
  'dominadas lastradas'
 ],
 'wide-grip-barbell-curl': [
  'curl de pie agarre ancho con barra'
 ],
 'wide-grip-lat-pulldown': [
  'jalon al pecho',
  'jalon al pecho agarre ancho',
  'jalon al pecho polea',
  'jalon ancho'
 ],
 'wide-grip-pull-up': [
  'agarre ancho posterior dominada'
 ],
 'zercher-squat': [
  'sentadilla zercher'
 ],
 'zottman-curl': [
  'curl zottman'
 ]
}
