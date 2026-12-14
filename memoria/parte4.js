// Ejercicios 6 y 7, reto, conclusiones, declaracion, bibliografia y anexo.
const { d, P, H1, H1c, H2, VI, pie, fichero, tabla, figura, csv, num, cien } = require("./base");
const { techos } = require("./parte3");

const CELDAS = 8190 * 8190;

function ej6() {
  const t = techos();
  const rf = csv("ej6_roofline");
  const pr = csv("ej1_precision");
  const c = csv("ej7_comparacion");
  const fila = (m, N) => c.find((r) => r.modo === String(m) && r.N === String(N));
  const g = (et) => Number(rf.find((r) => r.punto === et).gops);
  const cpuBw = Math.max(...t.ancho.map((a) => a.g)), bw1 = t.ancho[0].g;
  const cpuCalc = Math.max(...t.calc.map((a) => a.g));
  const p8 = pr.find((r) => r.N === "8192");
  const bwProg = (ops, tt) => ops * CELDAS * 300 / tt / 1e9 / (ops / 8); // GB/s con 8 B por casilla
  const bwOmp = 8 * CELDAS * 300 / Number(fila(0, 8192).t_omp) / 1e9;
  const bwGpu = 8 * CELDAS * 300 / Number(fila(0, 8192).t_gpu_kernel) / 1e9;
  const bwSecF = 8 * CELDAS * 300 / Number(p8.t_float) / 1e9;
  const bwSecD = 16 * CELDAS * 300 / Number(p8.t_double) / 1e9;
  const pred = t.gpuBw / cpuBw;
  const mejorCpu0 = Math.min(Number(fila(0, 8192).t_omp), Number(fila(0, 8192).t_mpi));
  const ventTot = mejorCpu0 / Number(fila(0, 8192).t_gpu_total);
  const ventKer = Number(fila(0, 8192).t_omp) / Number(fila(0, 8192).t_gpu_kernel);
  const diag = (et, I, bw, pico) => {
    const v = g(et), techo = Math.min(bw * I, pico);
    return [et, num(I, 3), num(v, 1), num(techo, 0), num(100 * v / techo, 0) + " %"];
  };
  const vx = csv("extra_cpu_vexp");
  return [
    H1("9. Ejercicio 6 · El diagrama roofline"),
    H2("9.1. La cuenta a mano"),
    P("Contamos como operación cada suma, resta, multiplicación y división en coma flotante que hace el código de `heat.h` por casilla interior, sin contar índices ni direcciones."),
    VI("**Modo 0.** `(arriba + abajo + izquierda + derecha) * 0,25`: tres sumas y una multiplicación, **4 operaciones**."),
    VI("**Modo 1.** Cada una de las cuatro conductividades hace una resta (T − 20), una multiplicación por −0,004 y una exponencial: 6 operaciones si la exponencial cuenta como 4, en total 24. El numerador son 4 multiplicaciones y 3 sumas, el denominador 3 sumas, y falta la división: **35 operaciones**."),
    P("**Convenio para la exponencial: 4 operaciones.** Tanto `expf` de glibc como `__expf` de CUDA reducen el argumento y evalúan un polinomio corto, que son unas cuatro operaciones de coma flotante (más en la versión precisa). No contamos las comprobaciones de rango ni las conversiones a entero. Si la exponencial contara 1, el modo 1 tendría 23 operaciones; si contara 20, 99. El punto se movería en horizontal pero el diagnóstico de los apartados siguientes no cambia, porque en los dos casos los puntos medidos están lejos de la meseta."),
    P("**Bytes por casilla: 8 en float y 16 en double.** Suponemos que la caché hace su trabajo: cada valor de la malla origen se lee de memoria una sola vez aunque lo usen cinco casillas (tres filas consecutivas caben de sobra en la L1 o en la caché de la GPU), y cada casilla destino se escribe una vez. Son 4 B leídos y 4 B escritos. Con este convenio la intensidad aritmética es **0,5 op/B** en el modo 0 y **4,375 op/B** en el modo 1, en float; en double, la mitad. No contamos la lectura previa de la línea que provoca la escritura en la CPU (escribir sin haberla leído antes cuesta otros 4 B en arquitecturas sin escritura directa), y lo tenemos en cuenta al comparar con el triad."),
    H2("9.2. Los cuatro techos"),
    P("Los techos de cálculo son bucles de cadenas de FMA independientes sobre registros: 64 por hilo en la CPU (`techo.c`) y 8 por hebra en la GPU (`techo_gpu.cu`), con miles de hebras. Los anchos de banda los medimos de dos formas: con un microbenchmark (triad en la CPU, copia en la GPU, 256 MB por vector) y a partir de nuestro propio programa, en el modo 0 con la malla más grande (N = 8192), suponiendo los 8 B por casilla del convenio."),
    ...fichero("techo_gpu.cu"),
    tabla(["Techo", "CPU (12 núcleos)", "GPU (RTX 4060 Laptop)"], [
      ["Cálculo (GFLOP/s, float, FMA = 2)", num(cpuCalc, 0), num(t.gpuCalc, 0)],
      ["Ancho de banda, microbenchmark (GB/s)", `${num(cpuBw, 1)} (triad, 6 hilos)`, `${num(t.gpuBw, 1)} (copia)`],
      ["Ancho de banda, nuestro Jacobi N = 8192 (GB/s)", `${num(bwOmp, 1)} (OpenMP 12 hilos)`, `${num(bwGpu, 1)} (kernel)`],
      ["Ancho de banda con un hilo (GB/s)", `${num(bw1, 1)} (triad) / ${num(bwSecF, 1)} (Jacobi)`, "—"],
      ["Codo (op/B)", num(cpuCalc / cpuBw, 1), num(t.gpuCalc / t.gpuBw, 1)],
      ["PCIe, memoria paginable (GB/s)", "—", num(t.pcie, 1)],
    ], [3900, 2700, 2470], { primeraNegrita: true }),
    pie("Tabla", "Los cuatro techos medidos y el ancho de banda que alcanza nuestro propio programa."),
    P(`En el diagrama dibujamos el microbenchmark, que es el techo de verdad. Nuestro Jacobi en la GPU llega al ${num(100 * bwGpu / t.gpuBw, 0)} % de la copia: un poco por encima, porque la copia y el Jacobi mueven los mismos 8 B por elemento pero el Jacobi reaprovecha en la L2 (32 MB) parte de las filas que la copia no puede reaprovechar. En la CPU nuestro programa se queda en el ${num(100 * bwOmp / cpuBw, 0)} % del triad: es la lectura de la línea antes de escribirla, que el triad paga igual pero en proporción menor (lee 2 vectores por cada uno que escribe), más el reparto estático entre núcleos distintos. Al medir la GPU tuvimos un problema: la primera versión de \`techo_gpu.cu\` daba 200 GB/s, menos de lo que conseguía el propio Jacobi. La copia duraba 5 ms y la GPU no tenía tiempo de subir los relojes de la memoria; con medio segundo de calentamiento sale ${num(t.gpuBw, 0)} GB/s.`),
    H2("9.3. El diagrama y el diagnóstico"),
    P("Situamos siete puntos medidos con N = 8192, que no cabe en ninguna caché: cada modo con la mejor versión de CPU (OpenMP), con la GPU (solo el kernel, que es lo que el diagrama modela) y con la secuencial, más la secuencial en double del ejercicio 1. GOP/s = operaciones por casilla × casillas interiores × pasos / tiempo."),
    ...figura("figuras/fig10_roofline.png", "Diagrama roofline con los cuatro techos medidos y los puntos de N = 8192. La recta de puntos es el ancho de banda de un solo hilo.", 15.5),
    tabla(["Punto", "I (op/B)", "Medido (GOP/s)", "Techo en esa I", "Fracción"], [
      diag("GPU, modo 0", 0.5, t.gpuBw, t.gpuCalc), diag("GPU, modo 1", 4.375, t.gpuBw, t.gpuCalc),
      diag("CPU OpenMP, modo 0", 0.5, cpuBw, cpuCalc), diag("CPU OpenMP, modo 1", 4.375, cpuBw, cpuCalc),
      diag("CPU secuencial, modo 0", 0.5, bw1, cpuCalc), diag("CPU secuencial, modo 1", 4.375, bw1, cpuCalc),
      diag("CPU secuencial double, modo 0", 0.25, bw1, cpuCalc),
    ], [3100, 1200, 1700, 1700, 1370]),
    pie("Tabla", "Posición de cada punto respecto a su techo (los secuenciales, respecto al ancho de banda de un hilo)."),
    VI(`**GPU, modo 0: limitado por memoria.** Está sobre la rampa (${num(100 * g("GPU, modo 0") / (t.gpuBw * 0.5), 0)} % de ella) y a 100 veces de la meseta.`),
    VI(`**GPU, modo 1: limitado por memoria**, aunque calcule exponenciales. Con 4,375 op/B sigue a la izquierda del codo de la GPU (${num(t.gpuCalc / t.gpuBw, 0)} op/B) y está sobre la rampa. Es lo que ya vimos en el ejercicio 4: cada paso del modo 1 cuesta lo mismo que uno del modo 0 con N grande.`),
    VI(`**CPU OpenMP, modo 0: limitado por memoria**, al ${num(100 * g("CPU OpenMP, modo 0") / (cpuBw * 0.5), 0)} % de la rampa por lo explicado en el apartado anterior.`),
    VI(`**CPU OpenMP, modo 1: limitado por otra cosa.** Está al ${num(100 * g("CPU OpenMP, modo 1") / (cpuBw * 4.375), 0)} % de la rampa y al ${num(100 * g("CPU OpenMP, modo 1") / cpuCalc, 0)} % de la meseta. El freno es la exponencial: GCC no puede vectorizar las llamadas a \`expf\` de glibc sin \`-ffast-math\`, así que cada casilla hace cuatro llamadas escalares a biblioteca, y el techo de cálculo supone 8 operaciones vectoriales por instrucción. Lo comprobamos compilando con \`-ffast-math\` (\`termo_sec_vexp\`): GCC llama a la exponencial vectorial de libmvec y la secuencial del modo 1 con N = 1024 baja de ${num(vx[0].t_1024_50p_modo1, 3)} s a ${num(vx[1].t_1024_50p_modo1, 3)} s, ${num(vx[0].t_1024_50p_modo1 / vx[1].t_1024_50p_modo1, 1)} veces menos. El resultado ya no es idéntico al de la referencia (diferencia máxima ${cien(vx[1].dif_max)}, error de la suma ${cien(vx[1].er_suma)}) pero cumple la tolerancia.`),
    VI("**Secuenciales.** El del modo 0 está sobre la rampa de un hilo (un hilo no puede usar todo el ancho de banda de la máquina); el del modo 1 está muy por debajo de todo, por la misma razón que el de OpenMP."),
    H2("9.4. La consecuencia práctica"),
    P("**Modo 0, en las dos plataformas:** lo único que mejora el tiempo es mover menos bytes por casilla. Tendría sentido el bloqueo temporal (hacer varios pasos sobre un trozo de malla mientras está en caché, que sube la intensidad) o pasar la malla a media precisión si la tolerancia lo permitiera. Sería tiempo perdido optimizar la aritmética, usar memoria compartida en la GPU para reaprovechar vecinos (la caché ya lo hace: estamos en el techo con 8 B por casilla) o añadir hilos en la CPU a partir de 6, que ya saturan la memoria."),
    P("**Modo 1 en la CPU:** vectorizar la exponencial, con `-ffast-math` o con una aproximación propia, que ya hemos medido que da 6,5 veces. Al hacerlo el punto subiría hasta cerca de la rampa y pasaría a estar limitado por memoria como los demás. **Modo 1 en la GPU:** lo mismo que en el modo 0. Cambiar `expf` por `__expf` es una pérdida de tiempo y lo medimos: las tres variantes del ejercicio 4 tardan lo mismo."),
    H2("9.5. El cambio de precisión en el diagrama"),
    P(`Al pasar de double a float las operaciones son las mismas y los bytes por casilla se dividen por dos, así que la intensidad se duplica (de 0,25 a 0,5 op/B) y el punto se mueve hacia la derecha sobre la misma rampa. Como los dos están en la parte inclinada, el diagrama predice que el rendimiento en GOP/s se duplica y el tiempo se divide por 2. Medimos ${num(Number(p8.t_double) / Number(p8.t_float), 3)} con N = 8192: el diagrama acierta. Visto en ancho de banda, la secuencial mueve ${num(bwSecF, 1)} GB/s en float y ${num(bwSecD, 1)} en double, el mismo número. Con N = 2048 el cociente era 2,44 porque en float la malla cabe mejor en las cachés: el diagrama, con una sola rampa de memoria principal, no puede ver ese efecto.`),
    H2("9.6. La predicción de la ventaja de la GPU"),
    P(`Si las dos versiones del modo 0 están limitadas por memoria, la ventaja de la GPU es la razón entre anchos de banda: ${num(t.gpuBw, 0)}/${num(cpuBw, 1)} = **${num(pred, 2)}**. Medimos con N = 8192 una ventaja de ${num(ventTot, 2)} frente a la mejor versión de CPU (MPI con 6 procesos) incluyendo las transferencias, y de ${num(ventKer, 2)} comparando solo el kernel con OpenMP. La predicción se queda corta un ${num(100 * (ventKer / pred - 1), 0)} % en el segundo caso, y la diferencia está entera en el apartado 9.2: la GPU usa el 100 % de su ancho de banda y nuestra CPU solo el ${num(100 * bwOmp / cpuBw, 0)} %. Con los anchos de banda que alcanzan los programas, ${num(bwGpu, 0)}/${num(bwOmp, 1)} = ${num(bwGpu / bwOmp, 2)}, la predicción coincide con la medida (lo cual es casi una tautología: es la misma medida). En el modo 1 la predicción no vale, porque la CPU no está limitada por memoria: la ventaja medida es de ${num(Number(fila(1, 8192).t_omp) / Number(fila(1, 8192).t_gpu_kernel), 0)} veces.`),
  ];
}

function ej7() {
  const c = csv("ej7_comparacion");
  const vx = csv("extra_cpu_vexp");
  const f = (m, N) => c.find((r) => r.modo === String(m) && r.N === String(N));
  const filas = (m) => c.filter((r) => r.modo === String(m)).map((r) => {
    const cpu = Math.min(Number(r.t_omp), Number(r.t_mpi));
    return [r.N, num(r.t_sec, 4), num(r.t_omp, 4), num(r.t_mpi, 4), num(r.t_gpu_total, 4), num(r.t_gpu_kernel, 4), num(cpu / r.t_gpu_total, 2)];
  });
  const cab = ["N", "Secuencial", "OpenMP", "MPI", "GPU total", "GPU kernel", "Mejor CPU / GPU"];
  const an = [800, 1300, 1250, 1250, 1300, 1300, 1870];
  const v = (m, N) => Math.min(Number(f(m, N).t_omp), Number(f(m, N).t_mpi)) / Number(f(m, N).t_gpu_total);
  const vexp = Number(vx[0].t_1024_50p_modo1) / Number(vx[1].t_1024_50p_modo1);
  return [
    H1("10. Ejercicio 7 · La comparación honesta"),
    H2("10.1. La gráfica que lo junta todo"),
    P("Las cuatro versiones con N de 256 a 8192, 300 pasos en el modo 0 y 50 en el modo 1. OpenMP usa el número de hilos que mejor resultado dio en el ejercicio 5 (12 en el modo 0, 16 en el modo 1) y MPI el número de procesos (6 y 12). La GPU se mide con transferencias (subida, todos los pasos y bajada) y el tiempo del kernel solo se da como referencia. Mínimo de 5 repeticiones (3 con N = 8192)."),
    ...figura("figuras/fig11_comparacion.png", "Tiempo frente a tamaño de malla de las cuatro versiones, en ejes logarítmicos.", 16),
    tabla(cab, filas(0), an, { letra: 17 }),
    pie("Tabla", "Comparación final, modo 0 (300 pasos). Tiempos en segundos."),
    tabla(cab, filas(1), an, { letra: 17 }),
    pie("Tabla", "Comparación final, modo 1 (50 pasos). Tiempos en segundos."),
    P(`En el modo 0 el cruce está entre N = 512 y N = 1024: con 512 OpenMP gana a la GPU (${num(f(0, 512).t_omp, 4)} s frente a ${num(f(0, 512).t_gpu_total, 4)} s) porque cada paso de la GPU cuesta unos 10 µs, casi todo el coste de lanzar el kernel (ejercicio 4), y OpenMP lo hace en 8; con 1024 la GPU ya gana por ${num(v(0, 1024), 2)} y con 2048 por ${num(v(0, 2048), 1)}. Por encima la ventaja se estabiliza en unas 5 veces, la razón de anchos de banda. En el modo 1 no hay cruce: la GPU gana en todos los tamaños, de ${num(v(1, 256), 1)} veces con N = 256 a ${num(v(1, 8192), 0)} con N = 8192.`),
    H2("10.2. La recomendación"),
    tabla(["Tamaño", "Modo 0 (media)", "Modo 1 (exponencial)", "Depende de"], [
      ["N ≤ 512", "OpenMP", "GPU", "Del número de pasos. Si son pocos, el coste fijo de la GPU (contexto, reserva, transferencias) pesa más y OpenMP gana también en el modo 1."],
      ["512 < N ≤ 1024", "GPU, por poco", "GPU", "De que haya una GPU libre. Si no, OpenMP: la diferencia en el modo 0 es de un 30 %."],
      ["N ≥ 2048", "GPU (≈ 5 veces)", "GPU (hasta 28 veces)", "De que la malla quepa en la memoria de la GPU (8 GB: hasta N ≈ 30 000 en float) y no tenga que volver al procesador cada paso. Si hubiera que bajarla cada pocos pasos, el PCIe (11 GB/s) es más lento que la memoria de la CPU."],
      ["Varios nodos", "MPI (o híbrido)", "MPI (o híbrido)", "Del tamaño. En un solo portátil MPI no gana nada salvo con N ≥ 4096 en el modo 0; solo tiene sentido cuando cada nodo aporta su propia memoria."],
    ], [1500, 1700, 1800, 4070]),
    pie("Tabla", "Qué versión elegiríamos según el tamaño y el modo."),
    H2("10.3. Lo que no nos favorece"),
    VI(`**La ventaja de la GPU en el modo 1 está inflada.** La CPU calcula la exponencial con llamadas escalares a glibc. Con \`-ffast-math\` la secuencial va ${num(vexp, 1)} veces más rápida, y el resultado sigue dentro de la tolerancia. No lo hemos usado en las versiones paralelas para que todas las de CPU den el mismo campo bit a bit que la referencia, pero es una decisión nuestra, no una limitación de la CPU. Si la ganancia se mantuviera con 16 hilos, la ventaja de la GPU con N = 8192 bajaría de ${num(v(1, 8192), 0)} a unas ${num(v(1, 8192) / vexp, 0)} veces: sigue ganando, pero por mucho menos. Es una estimación, no lo hemos medido.`),
    VI(`**MPI le gana a OpenMP en la memoria compartida con N grande.** Con N = 4096 y 8192 en el modo 0, MPI con 6 procesos tarda ${num(f(0, 8192).t_mpi, 3)} s y OpenMP con 12 hilos ${num(f(0, 8192).t_omp, 3)} s, a pesar de los halos y de que en el ejercicio 5 OpenMP escalaba mejor. Creemos que es porque cada proceso reserva y toca su propia banda, de modo que sus páginas y su caché no se comparten con otros, y porque 6 procesos en los 6 núcleos de rendimiento no sufren el reparto desigual que sufre OpenMP con núcleos de eficiencia. No lo hemos comprobado más allá.`),
    VI(`**Con mallas pequeñas la GPU no vale la pena en el modo 0**, y el portátil va al revés de lo que dice la ficha técnica: la GPU tiene 4 veces el ancho de banda pero con N = 256 tarda casi el doble que OpenMP. Con N = 64–512 el tiempo de cada paso es el de lanzar un kernel (ejercicio 4).`),
    VI("**Las anomalías de memoria.** N = 1448 va la mitad de rápido que N = 1440 por el alineamiento de las dos mallas (ejercicio 5). Cualquier tabla de tiempos de un solo tamaño podría haber caído en un caso así."),
    H2("10.4. La autocrítica de la comparación"),
    P("La comparación no es del todo justa y no todas las versiones han recibido el mismo esfuerzo. A favor de la GPU: la CPU no vectoriza la exponencial, y la versión OpenMP usa `schedule(static)` aunque en el Laboratorio 1 comprobamos que en este portátil `dynamic,16` era un 12,7 % mejor, porque lo heredamos del código del ejercicio 1 y no lo volvimos a medir. MPI se lanza sin fijar procesos a núcleos (`--bind-to none`), y el tiempo de la GPU no incluye la creación del contexto CUDA ni la reserva de memoria, que son decenas de milisegundos y con mallas pequeñas pesarían más que el cálculo. A favor de la CPU: el kernel de la GPU es el más sencillo posible, sin memoria compartida ni bloqueo temporal, y la subida y la bajada usan memoria paginable (con memoria fijada irían algo más rápido). Como el kernel ya está en el techo de memoria, creemos que el primer grupo pesa más que el segundo. Todas las versiones se compilan con las mismas opciones (`-O3 -march=native`), todas verifican contra la misma referencia y todos los tiempos salen del mismo portátil enchufado, con el mismo plan de energía y sin otros programas pesados."),
    H2("10.5. La afirmación de portada"),
    P("**En nuestro portátil, con la malla dentro de la GPU durante todo el cálculo, la GPU gana a la mejor versión de procesador desde N = 1024, unas 5 veces en el modo 0 (lo que da la razón entre anchos de banda, porque las dos versiones están limitadas por la memoria) y hasta 28 veces en el modo 1, donde el procesador además paga una exponencial sin vectorizar; con mallas de 512 o menos en el modo 0 gana OpenMP.**"),
  ];
}

function reto() {
  const r = csv("reto_hibrido");
  const fu = csv("ej5_fuerte");
  const omp12 = (m) => Number(fu.find((x) => x.version === "omp" && x.modo === m && x.trabajadores === "12").tmin);
  const filas = r.filter((x) => x.modo === "0").map((x) => {
    const y = r.find((z) => z.modo === "1" && z.procesos === x.procesos);
    return [`${x.procesos} × ${x.hilos}`, num(x.tmin, 4), num(100 * x.frac_comm, 1) + " %", num(y.tmin, 4), num(100 * y.frac_comm, 1) + " %"];
  });
  return [
    H1("11. Reto · El híbrido MPI + OpenMP"),
    P("La versión híbrida sale del mismo fuente que la de MPI, `termo_mpi.c`, compilado con `-fopenmp` (regla `termo_hib` del Makefile). Con `_OPENMP` definido, el programa pide `MPI_THREAD_FUNNELED` en `MPI_Init_thread` (solo el hilo principal llama a MPI, fuera de las regiones paralelas) y la función `calcular_filas` reparte sus filas entre los hilos con el mismo `#pragma omp parallel for` de la versión OpenMP. Sin `-fopenmp` el pragma se ignora y es la versión MPI pura. Para no duplicar, el código está en el apartado 6.1."),
    P("Fijamos 12 trabajadores (los núcleos en los que mejor escalaba MPI) y medimos todos los repartos entre procesos e hilos con N = 2048, 300 pasos en el modo 0 y 50 en el modo 1. El híbrido verifica igual que las demás versiones."),
    tabla(["Procesos × hilos", "Modo 0 (s)", "Comunicación", "Modo 1 (s)", "Comunicación"], filas, [2000, 1700, 1700, 1700, 1970]),
    pie("Tabla", `Todos los repartos de 12 trabajadores (N = 2048). Como referencia, OpenMP puro con 12 hilos tarda ${num(omp12("0"), 4)} s en el modo 0 y ${num(omp12("1"), 4)} s en el modo 1.`),
    ...figura("figuras/fig12_hibrido.png", "Tiempo de cada reparto de 12 trabajadores entre procesos e hilos.", 14),
    P(`No hay un reparto mejor que los dos extremos: gana el de todo hilos (1 × 12) en los dos modos, los repartos intermedios quedan entre un 10 y un 13 % por detrás en el modo 0 y entre un 0 y un 6 % en el modo 1, y el peor es el de todo procesos. No nos parece raro. El híbrido tiene sentido cuando hay varios nodos (MPI entre nodos, hilos dentro) o cuando el nodo tiene varios bancos de memoria y cada proceso puede quedarse con el suyo. Nuestro portátil tiene un solo banco: los procesos no traen memoria nueva y solo añaden halos. La columna de comunicación lo muestra: pasa del 0,1 % con un proceso al 37 % con doce en el modo 0. En el modo 1, donde cada paso es largo y la comunicación pesa poco, todos los repartos están a menos de un 8 % entre sí.`),
  ];
}

function cierre() {
  return [
    H1("12. Conclusiones y reflexión del equipo"),
    H2("12.1. Qué hemos aprendido"),
    P("Lo más importante es que el diagrama roofline explica casi todo lo demás. En el Laboratorio 1 llegamos a la conclusión de que TermoHPC estaba limitado por la memoria midiendo una curva de speedup que se paraba; aquí lo hemos visto con cuatro números medidos y una cuenta a mano, y con eso se predicen el cociente float/double (2, medido 1,99), la escalabilidad tan distinta de los dos modos y la ventaja de la GPU (4,4 predicho, 4,8–6 medido). También nos ha enseñado que estar «limitado por otra cosa» es un diagnóstico útil: el punto de la CPU en el modo 1 estaba lejos de los dos techos y la causa resultó ser una exponencial sin vectorizar que se arregla con una opción del compilador."),
    P("La segunda idea es que verificar con una tolerancia hay que pensarlo antes de medir. En el Laboratorio 1 todo salía exacto; aquí la GPU da un campo distinto en el modo 1 y float frente a double falla la tolerancia antigua. Al separar las causas vimos que no era la exponencial rápida sino que glibc y CUDA redondean distinto el último bit, y que el MPI sale exacto aunque sume en otro orden porque los valores en float caben sin redondeo en una suma double. Sin la tabla de firmas no lo habríamos sabido explicar."),
    H2("12.2. Dificultades"),
    P("Instalar OpenMPI y CUDA en WSL y medir desde Windows dio varios problemas: las variables de la línea de órdenes se perdían entre Git Bash y WSL y algunas ejecuciones de MPI recibían un número de procesos vacío, así que pasamos a lanzar todo desde scripts. Tuvimos que repetir los techos y la escalabilidad porque una instalación que corría a la vez contaminó las medidas, y el techo de ancho de banda de la GPU salía por debajo de lo que conseguía nuestro propio kernel hasta que añadimos un calentamiento. La anomalía de N = 1448 nos costó encontrarla: primero pensamos que el proceso caía en un núcleo de eficiencia, pero el modo 1 también era lento y el tamaño vecino no, y la causa era el alineamiento de las dos mallas."),
    H2("12.3. Decisiones de diseño"),
    P("Todo en float con el tipo declarado una vez en `heat.h`. Tolerancias de 10⁻³ en el campo y 10⁻⁵ en la firma, derivadas del épsilon de float. Descomposición en bandas de filas, con dos `MPI_Sendrecv` por paso. Un hilo de GPU por casilla y bloques de 32 × 8. Malla N = 2048 para la escalabilidad fuerte, como en el Laboratorio 1, y N = 8192 para el roofline porque no cabe en ninguna caché. Criterio del mínimo de 5 repeticiones. Una sola campaña automatizada (`scripts/campana.py`) que verifica cada ejecución y guarda la salida en bruto."),
    H2("12.4. Lo esperado frente a lo medido"),
    P("Al final del Laboratorio 1 escribimos tres predicciones. Que MPI en un solo portátil no mejoraría: se cumple, MPI escala igual o peor que OpenMP salvo con las mallas más grandes del modo 0. Que la GPU daría la mayor ganancia por su ancho de banda: se cumple, unas 5 veces en el modo 0, cerca de la razón de anchos de banda. Que con la malla pequeña no ganaría nadie: se cumple en el modo 0, donde la GPU pierde con N ≤ 512, y no en el modo 1, donde gana incluso con N = 256 porque el cálculo de la exponencial compensa el coste de lanzar."),
    VI("No esperábamos que el modo 1 en la GPU estuviera limitado por memoria: pensábamos que la exponencial lo acercaría al techo de cálculo, y está a 12 veces de él, sobre la rampa de memoria."),
    VI("No esperábamos que el reparto híbrido no ganara a OpenMP puro, ni que MPI ganara a OpenMP con las mallas grandes."),
    H1("13. Declaración del trabajo y uso de IA"),
    H2("13.1. Reparto del trabajo"),
    P("Todas las mediciones de esta práctica se han hecho en la misma máquina. El código y la memoria se han repartido entre los integrantes del grupo de la siguiente manera:"),
    VI("Ejercicio 1 y arnés de verificación del ejercicio 2: Álvaro"),
    VI("Ejercicios 2 a 7, reto y campaña de medida: Andrés"),
    new d.Paragraph({ children: [new d.TextRun({ text: "[PENDIENTE: completar con el reparto del resto del grupo]", highlight: "yellow", bold: true })] }),
    P("Equipo de medición: Andrés"),
    H2("13.2. Uso de inteligencia artificial"),
    P("Hemos utilizado Claude (Anthropic) como apoyo durante toda la práctica. La IA generó gran parte del código de los ejercicios 2 a 7 y del reto, los scripts de medida y de figuras, y un primer borrador de la memoria. El grupo ha dirigido el trabajo, ha revisado y comprobado el código y los resultados y es capaz de explicar cualquier parte de la memoria. Todas las medidas son reales y se obtuvieron en el equipo descrito en la sección 3."),
    H1c("14. Repositorio de github"),
    P("https://github.com/alvaro-rabago-zaballos/CAR_Lab2_TermoHPC"),
    P("El repositorio contiene lo mismo que este documento, más las salidas en bruto de todas las ejecuciones (`resultados/`). Todo el código necesario para reproducir las tablas está pegado en la memoria."),
    H1c("15. Bibliografía"),
    P("McCalpin, J. D. (1995). Memory bandwidth and machine balance in current high performance computers. _IEEE Computer Society Technical Committee on Computer Architecture (TCCA) Newsletter_, diciembre, 19–25."),
    P("Message Passing Interface Forum. (2021). _MPI: A Message-Passing Interface Standard, Version 4.0_."),
    P("NVIDIA Corporation. (2024). _CUDA C++ Programming Guide_."),
    P("OpenMP Architecture Review Board. (2015). _OpenMP Application Programming Interface, Version 4.5_."),
    P("Universidad Francisco de Vitoria. (2026). _Computación de Alto Rendimiento. Laboratorio 2: TermoHPC II — Proyecto final: de MPI a la GPU_ [Enunciado de la práctica]."),
    P("Williams, S., Waterman, A. y Patterson, D. (2009). Roofline: an insightful visual performance model for multicore architectures. _Communications of the ACM_, 52(4), 65–76."),
    H1("Anexo · Arnés de medida"),
    P("Script que lanza todas las campañas de este documento. Cada experimento compila, ejecuta, comprueba que la verificación es correcta, guarda la salida en bruto en `resultados/<experimento>_bruto.txt` y escribe el CSV del que salen las tablas. Se ejecuta en WSL con `python3 scripts/campana.py ej1 ej2 ej3 ej4 techos ej5 ej7 reto extra`."),
    ...fichero("scripts/campana.py"),
    ...fichero("scripts/anomalia_1448.sh"),
  ];
}

function resto() {
  return [...ej6(), ...ej7(), ...reto(), ...cierre()];
}

module.exports = { resto };
