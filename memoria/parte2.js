// Ejercicios 2, 3 y 4.
const { d, P, H1, H2, VI, pie, nota, fichero, tabla, figura, csv, num, pct, cien } = require("./base");

function ej2() {
  const f = csv("ej2_firmas");
  const fd = csv("ej2_float_vs_double");
  const nd = csv("ej2_no_divide");
  const rp = csv("ej2_repetibilidad");
  const ex = csv("extra_gpu_exp");
  const filaF = (r) => [r.version, r.suma.replace(".", ","), r.norma2.replace(".", ","),
    r.er_suma === "0.000e+00" ? "0" : cien(r.er_suma), r.er_norma2 === "0.000e+00" ? "0" : cien(r.er_norma2),
    Number(r.dif_max_campo) === 0 ? "0" : cien(r.dif_max_campo), r.casillas_distintas, r.veredicto];
  const anchos = [2200, 1500, 1250, 900, 900, 950, 870, 500];
  const cab = ["Versión", "Suma", "Norma 2", "Err. rel. suma", "Err. rel. norma", "Dif. máx. campo", "Casillas distintas", "OK"];
  return [
    H1("5. Ejercicio 2 · Verificación numérica de las tres versiones"),
    H2("5.1. La tolerancia, declarada antes de medir"),
    P("La tolerancia la fijamos antes de ver ningún resultado, siguiendo la derivación del apartado V.C:"),
    VI("El épsilon de `float` es ε = 1,19·10⁻⁷. Con temperaturas entre 20 y 100 grados, el escalón representable en la zona caliente es 100·ε ≈ 1,2·10⁻⁵ grados: por debajo de eso no se puede distinguir nada."),
    VI("Cada paso hace como mucho cinco operaciones por casilla en el modo 0 (unas 35 en el modo 1), y cada una redondea como mucho medio escalón. Como Jacobi es un promedio, los errores de pasos anteriores no se amplifican: se mezclan con los de las vecinas y el error se queda en unos pocos escalones aunque se acumulen cientos de pasos."),
    VI("Tomamos un margen de un orden y medio de magnitud sobre eso: **10⁻³ grados** en la diferencia máxima entre campos (un error relativo de 10⁻⁵ sobre campos de orden 100) y **error relativo ≤ 10⁻⁵** en cada componente de la firma."),
    P("En el Laboratorio 1 usamos 10⁻⁹ en `double`. Al pasar a `float` el épsilon crece nueve órdenes de magnitud, así que esa tolerancia hay que multiplicarla por 10⁶: con 10⁻⁹ se rechazaría cualquier programa en `float`, incluido uno perfecto, porque el propio tipo ya tiene escalones de 10⁻⁵."),
    H2("5.2. Qué esperábamos que saliera exacto"),
    P("Antes de mirar la tabla hicimos esta predicción. El **campo** de OpenMP y MPI tiene que salir bit a bit idéntico a la referencia en los dos modos: cada casilla se calcula con la misma `heat_fila`, con las mismas opciones de compilación y sobre los mismos datos, y el reparto no reordena ninguna suma. La GPU en el **modo 0** también tiene que salir exacta: suma los cuatro vecinos en el mismo orden y dividir por 4 es exacto en coma flotante. La GPU en el **modo 1** no puede salir exacta, porque su exponencial no es la de glibc y porque `nvcc` contrae por defecto productos y sumas en instrucciones FMA, que redondean una vez en lugar de dos. Las **firmas** de OpenMP son exactas porque se calculan en serie sobre el campo final; en MPI esperábamos diferencias en los últimos dígitos porque la reducción suma en otro orden."),
    H2("5.3. La tabla de firmas"),
    tabla(cab, f.filter((r) => r.modo === "0").map(filaF), anchos, { letra: 16 }),
    pie("Tabla", "Firmas en el modo 0 (N = 1024, 512 iteraciones) y error contra la referencia secuencial."),
    tabla(cab, f.filter((r) => r.modo === "1").map(filaF), anchos, { letra: 16 }),
    pie("Tabla", "Firmas en el modo 1 (N = 1024, 512 iteraciones) y error contra la referencia secuencial."),
    P(`La predicción se cumple en el campo: todo es bit a bit idéntico salvo la GPU en el modo 1, que difiere en ${cien(f.find((r) => r.modo === "1" && r.version === "GPU __expf").dif_max_campo)} grados en el ${num(100 * f.find((r) => r.modo === "1" && r.version === "GPU __expf").casillas_distintas / 1024 / 1024, 1)} % de las casillas, 26 veces por debajo de la tolerancia y del mismo orden que la diferencia entre \`float\` y \`double\` (${cien(fd[0].dif_max)}).`),
    P("Hubo dos sorpresas. La primera es que la firma de MPI sale idéntica y no solo dentro de la tolerancia. La explicación está en que acumulamos `float` en un `double`: cada valor entre 16 y 128 tiene 24 bits de mantisa y su último bit vale 2⁻¹⁹, y la suma total (2,2·10⁷ < 2²⁵) necesita como mucho 44 bits, menos de los 53 de un `double`. Todas las sumas parciales son exactas y el orden no importa. Es un argumento a favor de acumular en doble, y no lo habíamos previsto."),
    P(`La segunda es que la GPU con \`expf\` precisa tampoco sale exacta: la diferencia máxima es la misma que con \`__expf\`. Para separar las causas compilamos una tercera variante con \`expf\` y \`-fmad=false\`, que prohíbe las FMA. La diferencia máxima sigue siendo ${cien(ex[2].dif_max)} y las casillas distintas solo bajan de ${ex[1].casillas_distintas} a ${ex[2].casillas_distintas}, aunque el error de la suma baja de ${cien(ex[1].er_suma)} a ${cien(ex[2].er_suma)}. La conclusión es que las FMA explican una parte pequeña y el resto viene de que ni la \`expf\` de glibc ni la de CUDA redondean siempre al \`float\` más cercano: cada una se equivoca en el último bit para argumentos distintos, y basta un bit en una conductividad para que la casilla cambie un escalón (ver el ejercicio 4).`),
    H2("5.4. La comparación mal hecha, a propósito"),
    tabla(["Modo", "Criterio", "Dif. máx.", "Err. rel. suma", "Err. rel. norma", "Veredicto"],
      fd.map((r) => [r.modo, r.criterio === "tolerancia Lab1" ? "Lab. 1: 10⁻⁹" : "Lab. 2: 10⁻³ / 10⁻⁵", cien(r.dif_max), cien(r.er_suma), cien(r.er_norma2), r.veredicto]),
      [800, 2200, 1500, 1500, 1500, 1570]),
    pie("Tabla", "Referencia en float comparada contra la referencia en double (N = 1024, 512 iteraciones)."),
    P("Comparamos la referencia en `float` contra la misma referencia compilada en `double`. Con la tolerancia del Laboratorio 1 la verificación falla en los dos modos, y sin embargo los dos programas son correctos: es literalmente el mismo código. Lo que mide esa comparación es la precisión del tipo, no la corrección del reparto, y por eso la referencia contra la que se verifica tiene que estar compilada en el mismo tipo que las versiones rápidas."),
    H2("5.5. El reparto que no divide"),
    tabla(["N", "Procesos", "Modo", "Solape", "Dif. máx.", "Casillas distintas", "Veredicto"],
      nd.map((r) => [r.N, r.P, r.modo, r.solapa === "1" ? "sí" : "no", Number(r.dif_max) === 0 ? "0" : cien(r.dif_max), r.casillas_distintas, r.veredicto]),
      [1100, 1300, 1000, 1100, 1500, 1800, 1270]),
    pie("Tabla", "Verificación de MPI con repartos que no dividen (300 iteraciones)."),
    P("Con N = 1000 y 7 procesos unos reciben 143 filas y otros 142; con N = 1001 y 6, cinco reciben 167 y uno 166. En los ocho casos el campo sale idéntico a la referencia, con la versión bloqueante y con la de solape. Si hubiera un error de índices por uno en el reparto o en los halos, aparecería justo en las filas de frontera entre procesos y la diferencia sería de grados, no de escalones."),
    H2("5.6. La misma ejecución cinco veces"),
    tabla(["Versión", "Ejecución 1", "Ejecución 2", "Ejecución 3", "Ejecución 4", "Ejecución 5", "Resultado"],
      rp.map((r) => [r.version, r.suma_ejec1, r.suma_ejec2, r.suma_ejec3, r.suma_ejec4, r.suma_ejec5, r.resultado]),
      [1500, 1300, 1300, 1300, 1300, 1300, 1070], { letra: 15 }),
    pie("Tabla", "Suma de la firma en cinco ejecuciones independientes (modo 1, N = 1024, 512 iteraciones)."),
    P("Las cinco ejecuciones dan la misma firma en las tres versiones. Si cambiara entre ejecuciones con la misma configuración, el programa no sería determinista: lo más probable sería una condición de carrera (un hilo que lee una fila mientras otro la escribe, como en la versión in situ del Laboratorio 1), un halo que no se espera antes de usarlo o memoria sin inicializar. Una reducción con un orden variable también cambiaría la firma, pero solo en los últimos dígitos."),
  ];
}

function ej3() {
  const c = csv("ej3_comunicacion");
  const fila = (N, m, s) => c.filter((r) => r.N === N && r.modo === m && r.solapa === s);
  const f2 = fila("2048", "0", "0"), f8 = fila("8192", "0", "0");
  const s2 = fila("2048", "0", "1"), s8 = fila("8192", "0", "1");
  const g = (a, b) => num(100 * (Number(b.tmin) - Number(a.tmin)) / Number(a.tmin), 1) + " %";
  return [
    H1("6. Ejercicio 3 · La versión MPI: descomposición de dominio e intercambio de halos"),
    H2("6.1. Código"),
    ...fichero("termo_mpi.c"),
    H2("6.2. El reparto"),
    P("Cada proceso se queda con una banda de filas consecutivas de la malla global. Con base = N / P y resto = N mod P, los `resto` primeros procesos reciben una fila más, y el proceso r empieza en la fila r·base + min(r, resto). Así ningún proceso tiene más de una fila de diferencia con otro: con N = 2048 y 7 procesos el reparto es 293, 293, 293, 293, 292, 292, 292, en lugar de 292 para seis y 296 para el último. Como hay una sincronización por iteración, todos esperan al más cargado, y la diferencia máxima de una fila es lo mínimo posible."),
    P("Las filas globales 0 y N − 1 son borde fijo: el proceso que las tiene no las actualiza nunca. Cada proceso inicializa sus filas (y las de sus halos) con `heat_init_fila` sobre su índice global, de modo que el estado inicial es el mismo que el secuencial sin que nadie conozca la malla completa."),
    H2("6.3. Los halos"),
    P("Cada proceso reserva filas + 2 filas: la 0 y la última son las filas fantasma, copias de la última fila del vecino de arriba y de la primera del de abajo. En cada iteración, antes de calcular, se hacen dos `MPI_Sendrecv`: el primero envía la primera fila propia hacia arriba y recibe el halo de abajo; el segundo envía la última fila hacia abajo y recibe el halo de arriba. Los extremos de la placa se tratan con `MPI_PROC_NULL`: el proceso 0 no tiene vecino arriba y el último no lo tiene abajo, y enviar o recibir de `MPI_PROC_NULL` no hace nada, así que el bucle no necesita ningún condicional."),
    P("Elegimos `MPI_Sendrecv` porque es la forma más simple de hacerlo correcto. **No puede interbloquearse** porque cada llamada lleva su envío y su recepción emparejados: la biblioteca puede completar la recepción mientras el envío está pendiente, de modo que ningún proceso se queda bloqueado en un envío esperando a que el otro llegue a su recepción. El clásico interbloqueo aparece cuando todos hacen un `MPI_Send` bloqueante antes de su `MPI_Recv` y los mensajes son lo bastante grandes para no caber en el búfer interno; con `Sendrecv` ese orden no existe."),
    H2("6.4. La firma global"),
    P("Cada proceso acumula en `double` la firma de sus filas propias (a partir de `u + N` y `filas·N` elementos), nunca la de los halos, porque esas filas ya las cuenta el vecino. Después `MPI_Reduce` suma las sumas y los cuadrados en el proceso 0, toma el máximo de los máximos y solo entonces se hace la raíz de la norma. La tabla de firmas del ejercicio 2 confirma que cada fila se cuenta una vez: si se contaran los halos, la suma saldría mayor en 2·(P − 1) filas."),
    H2("6.5. El coste de hablar"),
    P("Instrumentamos el programa midiendo con `MPI_Wtime` el tiempo que cada proceso pasa dentro de las llamadas de comunicación, y publicamos la media entre procesos dividida por el tiempo total (el del proceso más lento). Ese tiempo incluye la espera a que el vecino llegue al intercambio, así que mide comunicación más desequilibrio, que es lo que de verdad no se dedica a calcular."),
    tabla(["Procesos", "Tiempo N = 2048 (s)", "Comunicación", "Fracción", "Tiempo N = 8192 (s)", "Comunicación", "Fracción"],
      f2.map((r, k) => [r.P, num(r.tmin, 4), num(r.comm_media, 4), pct(r.frac_comm), num(f8[k].tmin, 4), num(f8[k].comm_media, 4), pct(f8[k].frac_comm)]),
      [1000, 1450, 1300, 1050, 1450, 1300, 1520]),
    pie("Tabla", "Fracción del tiempo en comunicación, modo 0 (N = 2048 con 300 pasos; N = 8192 con 30 pasos)."),
    ...figura("figuras/fig03_frac_comunicacion.png", "Fracción del tiempo en comunicación según los procesos, el tamaño y el modo (línea discontinua: versión con solape).", 15.5),
    P(`La fracción **baja** al pasar de N = 2048 a N = 8192: con 4 procesos de ${pct(f2[2].frac_comm)} a ${pct(f8[2].frac_comm)}, y con 12 de ${pct(f2[4].frac_comm)} a ${pct(f8[4].frac_comm)}. Es el argumento de superficie frente a volumen: en cada paso un proceso envía y recibe dos filas, 4·N·4 bytes, que solo crecen con N, mientras que lo que calcula son N²/P casillas. La relación comunicación/cálculo va como P/N, así que multiplicar N por 4 la divide por 4. En el modo 1 la fracción es todavía menor porque el cálculo por casilla es mucho más caro y los mensajes son los mismos.`),
    P("Por encima de 6 procesos la fracción da un salto (del 10 % al 32 % con N = 2048). No es que los mensajes sean más caros: con más de seis procesos algunos caen en los núcleos de eficiencia o comparten núcleo físico, van más lentos, y sus vecinos se quedan esperando dentro de `MPI_Sendrecv`. La columna de comunicación máxima del fichero de resultados (hasta el doble de la media) confirma que unos procesos esperan mucho más que otros."),
    H2("6.6. Bandas frente a bloques"),
    P("Defendemos la descomposición 1D con las cuatro piezas del apartado 8.3.3. **Reparto**: bandas de filas contiguas, que en una malla guardada por filas son memoria contigua, así que cada proceso recorre su banda igual que el secuencial. **Comunicación**: dos mensajes por paso con filas enteras, contiguas, que se envían sin empaquetar. **Sincronización**: solo con los dos vecinos, implícita en el intercambio. **Lo que cuesta**: el volumen por proceso no baja al añadir procesos. En 1D cada proceso intercambia 2N valores sea cual sea P; en 2D, con bloques de N/√P de lado, intercambiaría 4N/√P. El 2D mueve menos datos por proceso cuando 4/√P < 2, es decir, a partir de **P > 4**, y con 16 procesos movería la mitad."),
    P("Aun así nos quedamos con 1D porque en un solo portátil, con P ≤ 12 y N ≥ 2048, la ventaja de volumen del 2D es pequeña (con 12 procesos, 1,15N frente a 2N valores) y se paga con el doble de mensajes por paso (cuatro vecinos en lugar de dos) y con columnas no contiguas, que hay que empaquetar o describir con un tipo derivado. Además, por debajo de 6 procesos la comunicación no llega al 10 % del tiempo. El 2D compensaría en un clúster con decenas de procesos, donde el volumen sí domina."),
    H2("6.7. Reto: solapar cálculo y comunicación"),
    P("La variante con solape (`solapa = 1`) lanza los `MPI_Irecv` y `MPI_Isend` de los halos, calcula las filas 2 a filas − 1, que no dependen del halo, espera con `MPI_Waitall` y calcula al final las dos filas de frontera. Verifica igual que la otra (ejercicio 2)."),
    tabla(["Procesos", "N = 2048 bloqueante (s)", "N = 2048 solape (s)", "Cambio", "N = 8192 bloqueante (s)", "N = 8192 solape (s)", "Cambio"],
      f2.slice(1).map((r, k) => [r.P, num(r.tmin, 4), num(s2[k + 1].tmin, 4), g(r, s2[k + 1]), num(f8[k + 1].tmin, 4), num(s8[k + 1].tmin, 4), g(f8[k + 1], s8[k + 1])]),
      [1000, 1450, 1350, 1000, 1450, 1350, 1470]),
    pie("Tabla", "Versión bloqueante frente a la versión con solape, modo 0."),
    P(`El solape gana con N = 2048 (entre un ${g(f2[2], s2[2]).replace("-", "")} y un ${g(f2[4], s2[4]).replace("-", "")} menos de tiempo con 4 y 12 procesos) y casi nada con N = 8192. Que gane poco era lo esperable: en una sola máquina OpenMPI pasa los mensajes por memoria compartida y la copia la hace la propia CPU cuando el receptor la empareja, así que no hay un hardware que mueva los datos mientras se calcula. Lo que se gana es sobre todo espera: con dos \`Sendrecv\` seguidos cada proceso espera dos veces a sus vecinos, y con las no bloqueantes los cuatro mensajes están en marcha a la vez y el proceso más lento retrasa menos a los demás. Con N = 8192 la comunicación ya es una fracción pequeña del tiempo y no hay casi nada que esconder.`),
  ];
}

function ej4() {
  const fa = csv("ej4_fases");
  const bl = csv("ej4_bloques");
  const la = csv("ej4_lanzamiento");
  const ex = csv("extra_gpu_exp");
  const b0 = bl.filter((r) => r.modo === "0"), b1 = bl.filter((r) => r.modo === "1");
  const ref = Number(b0.find((r) => r.bloque === "32x8").calculo);
  return [
    H1("7. Ejercicio 4 · La versión CUDA: kernel, transferencias y geometría del bloque"),
    H2("7.1. Código"),
    ...fichero("termo_cuda.cu"),
    H2("7.2. El kernel"),
    P("Cada hebra calcula una casilla: la columna sale de `blockIdx.x·blockDim.x + threadIdx.x` y la fila de la dimensión y. La rejilla cubre la malla entera con ⌈N/bx⌉ × ⌈N/by⌉ bloques y las hebras que caen en el borde o fuera de la malla no hacen nada, lo que también resuelve los tamaños que no son múltiplo del bloque. La expresión es la misma que la de `heat_fila`, con el mismo orden de sumas."),
    P("Las T iteraciones se hacen enteras en la GPU: la malla sube una vez, se lanzan T kernels intercambiando los punteros entre lanzamientos y el resultado baja una vez. Todas las llamadas a CUDA pasan por la macro `CUDA_CHECK`, y después de los lanzamientos se comprueba `cudaGetLastError`. Para no caer en el arnés que miente, la condición inicial vive en un array del anfitrión que nunca se sobrescribe y el resultado baja a otro distinto; cada repetición sube de nuevo la condición inicial y el programa comprueba que todas las repeticiones dan la misma firma."),
    H2("7.3. Las tres fases por separado"),
    tabla(["N", "Pasos", "Modo", "Subida (ms)", "Cálculo (ms)", "Bajada (ms)", "Total (ms)", "Transferencia"],
      fa.map((r) => [r.N, r.pasos, r.modo, num(1e3 * r.subida, 2), num(1e3 * r.calculo, 2), num(1e3 * r.bajada, 2), num(1e3 * r.total, 2), pct(r.frac_transf)]),
      [900, 900, 800, 1250, 1300, 1250, 1300, 1370]),
    pie("Tabla", "Tiempo de la GPU por fases, medido con eventos de CUDA (mínimo de 5 repeticiones)."),
    ...figura("figuras/fig04_fases_gpu.png", "Subida, cálculo y bajada en la GPU, con el porcentaje que se lleva la transferencia.", 15.5),
    P(`La subida incluye la copia de la condición inicial a las dos mallas (una por el bus y otra dentro de la GPU). Con N = 8192 se suben 268 MB en ${num(1e3 * fa[4].subida, 1)} ms, unos 9,3 GB/s, cerca de lo que mide el techo de PCIe con memoria paginable (${num(require("./parte3").techos().pcie, 1)} GB/s). En el modo 0, con 300 pasos, la transferencia es el ${pct(fa[0].frac_transf, 0)} del total con N = 512 y el ${pct(fa[4].frac_transf, 0)} con N = 8192; en el modo 1, con 50 pasos, el cálculo es más corto y la transferencia pasa a ser un tercio o la mitad. Cuántas iteraciones se hacen por cada viaje decide si la GPU compensa: la transferencia es fija y el cálculo crece con T.`),
    H2("7.4. La geometría del bloque"),
    tabla(["Bloque", "Hebras", "Modo 0 (ms)", "Respecto a 32×8", "Modo 1 (ms)"],
      b0.map((r, k) => [r.bloque.replace("x", "×"), String(r.bx * r.by), num(1e3 * r.calculo, 1), num(100 * (r.calculo / ref - 1), 1) + " %", num(1e3 * b1[k].calculo, 1)]),
      [1600, 1400, 1900, 2170, 2000]),
    pie("Tabla", "Tiempo de cálculo según la geometría del bloque (N = 4096; modo 0 con 300 pasos, modo 1 con 100)."),
    ...figura("figuras/fig05_bloques.png", "Tiempo de cálculo en el modo 0 para cada geometría de bloque, de la más rápida a la más lenta.", 14),
    P("El ancho importa más que el alto porque decide cuántos sectores de memoria toca un warp. Las 32 hebras de un warp son 32 valores consecutivos de `threadIdx.x`: con un ancho de 32 o más leen 32 `float` contiguos, 128 bytes, que son cuatro sectores de 32 bytes completos. Con ancho 16 u 8 el warp cubre 2 o 4 filas, pero cada trozo sigue siendo de 64 o 32 bytes y llena sectores enteros, por eso apenas se nota (+1 %). Con ancho 4 cada trozo es de 16 bytes y se desperdicia medio sector (+14 %); con ancho 1 cada hebra del warp está en una fila distinta, se tocan 32 sectores para usar 4 bytes de cada uno y el kernel va 3,7 veces más lento (la caché L1 recupera parte, si no serían 8). El alto solo cambia cuántos warps tiene el bloque. El único alto que se nota es el de 32×32: un bloque de 1024 hebras deja en cada multiprocesador sitio para uno solo (el máximo son 1536 hebras), con lo que se pierde un tercio de ocupación y va un 11 % más lento. Nos quedamos con 32×8."),
    H2("7.5. El coste de lanzar"),
    P(`Lanzar 10 000 kernels vacíos cuesta ${num(la[0].us_por_lanzamiento, 1)} µs por lanzamiento (en WSL2 el controlador de Windows añade algo de latencia respecto a Linux nativo). Con mallas pequeñas el tiempo por paso del Jacobi es exactamente ese: ${num(la[2].us_por_lanzamiento, 1)} µs con N = 128 y ${num(la[3].us_por_lanzamiento, 1)} µs con N = 256, así que la GPU pasa todo el tiempo esperando al siguiente lanzamiento. Con N = 1024 un paso cuesta 17 µs y el lanzamiento todavía es un 30 %; con N = 2048 (67 µs) baja al 8 % y con N = 4096 (560 µs) es menos del 1 %. A partir de N ≈ 2048 el coste de lanzar deja de importar.`),
    H2("7.6. La honestidad del kernel"),
    P(`En el modo 1 la versión que medimos usa **\`__expf\`**, la exponencial rápida del hardware, que se calcula en la unidad de funciones especiales con un error de unos 2 ulp para nuestros argumentos (entre −0,32 y 0). La comparamos con la \`expf\` precisa de CUDA y con la precisa sin FMA:`),
    tabla(["Variante", "Dif. máx. campo", "Casillas distintas", "Err. rel. suma", "Cálculo N = 4096, 100 pasos (ms)"],
      ex.map((r) => [r.variante.replace("__expf", "`__expf`").replace("expf,", "`expf`,"), cien(r.dif_max), r.casillas_distintas, cien(r.er_suma), num(1e3 * r.calculo_4096_100p, 1)]),
      [2900, 1500, 1500, 1400, 1770]),
    pie("Tabla", "Variantes de la exponencial en la GPU (verificación con N = 1024 y 512 iteraciones)."),
    P(`La exponencial rápida no cuesta precisión que se note y tampoco gana tiempo: las tres variantes dan la misma diferencia máxima y tardan lo mismo, porque el kernel está limitado por la memoria y la exponencial se esconde detrás de los accesos (ejercicio 6). Por eso consideramos que la comparación en precisión es justa: la GPU da un campo que pasa la tolerancia con 26 veces de margen, y la elección de \`__expf\` no le da ninguna ventaja de tiempo. Donde la comparación no es del todo justa es en el lado de la CPU: paga cuatro llamadas escalares a \`expf\` de glibc por casilla, y eso lo medimos y lo discutimos en el ejercicio 7.`),
  ];
}

module.exports = { ej2, ej3, ej4 };
