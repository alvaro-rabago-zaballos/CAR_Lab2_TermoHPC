// Portada, indices, introduccion, metodologia y ejercicios 1 y 2.
const fs = require("fs");
const path = require("path");
const { d, P, H1, H1c, H2, H3, VI, SALTO, pie, nota, codigo, fichero, tabla, figura, csv, num, pct,
  cien, ANCHO, AZUL_OSC, RAIZ } = require("./base");

function portada() {
  const tnr = (t, o = {}) => new d.Paragraph({ alignment: d.AlignmentType.CENTER, spacing: { after: 200 },
    children: [new d.TextRun({ text: t, font: "Times New Roman", size: 24, color: "000000", ...o })] });
  const cal = (t, o = {}) => new d.Paragraph({ alignment: d.AlignmentType.CENTER, spacing: { after: 80 },
    children: [new d.TextRun({ text: t, size: 20, color: "1F3864", ...o })] });
  const gris = (t) => cal(t, { color: "7F7F7F" });
  const logo = fs.readFileSync(path.join(__dirname, "logo_ufv.png"));
  return [
    new d.Paragraph({ spacing: { before: 1400 } }),
    tnr("UNIVERSIDAD FRANCISCO DE VITORIA", { bold: true }),
    tnr("ESCUELA POLITÉCNICA SUPERIOR", { bold: true }),
    new d.Paragraph({ alignment: d.AlignmentType.CENTER, spacing: { before: 200, after: 600 },
      children: [new d.ImageRun({ type: "png", data: logo, transformation: { width: 300, height: 75 } })] }),
    tnr("Computación de Alto Rendimiento", { bold: true, size: 22 }),
    new d.Paragraph({ spacing: { after: 300 } }),
    tnr("Laboratorio 2", { bold: true, size: 22 }),
    tnr("TermoHPC II — Proyecto final: de MPI a la GPU", { bold: true, size: 22 }),
    new d.Paragraph({ spacing: { after: 900 } }),
    tnr("Andrés Barredo, Natalia Arranz, Francho Chabier Lendines, Nuria de Vivar, Paula González y Álvaro Rábago"),
    new d.Paragraph({ spacing: { after: 300 } }),
    cal("Nombre del grupo: Grupo 5"),
    cal("Fecha: 14/12/2026"),
    new d.Paragraph({ spacing: { after: 500 } }),
    cal("Equipo de medida"),
    gris("Procesador y núcleos: Intel Core i7-13620H, 10 núcleos (6 de rendimiento y 4 de eficiencia), 16 hilos"),
    gris("GPU: NVIDIA GeForce RTX 4060 Laptop, 8 GB GDDR6, 24 SM"),
    gris("Memoria RAM: 16 GB"),
    gris("Sistema operativo: Windows 11 con WSL2 (Ubuntu 24.04)"),
    cal("Compilador: GCC 13.3.0 · OpenMPI 4.1.6 · CUDA 12.0"),
  ];
}

function indices() {
  return [
    SALTO(),
    new d.Paragraph({ children: [new d.TextRun({ text: "Índice", bold: true, size: 32, color: "21405A" })], spacing: { after: 120 } }),
    new d.TableOfContents("Índice", { hyperlink: true, headingStyleRange: "1-2" }),
    SALTO(),
    new d.Paragraph({ children: [new d.TextRun({ text: "Índice de figuras", bold: true, size: 32, color: "21405A" })], spacing: { after: 120 } }),
    new d.TableOfContents("Índice de figuras", { hyperlink: true, captionLabelIncludingNumbers: "Figura" }),
    SALTO(),
    new d.Paragraph({ children: [new d.TextRun({ text: "Índice de tablas", bold: true, size: 32, color: "21405A" })], spacing: { after: 120 } }),
    new d.TableOfContents("Índice de tablas", { hyperlink: true, captionLabelIncludingNumbers: "Tabla" }),
  ];
}

function introduccion() {
  return [
    H1("1. Introducción"),
    P("En este laboratorio se retoma la simulación de la difusión de calor en una placa cuadrada por el método de Jacobi que ya resolvimos en el Laboratorio 1 con OpenMP. El problema es el mismo, con dos cambios: ahora se trabaja en precisión simple (`float`) en lugar de doble, y se añade un segundo modo de cálculo en el que la conductividad depende de la temperatura según una ley de tipo Arrhenius, k(T) = e^(−β(T−T₀)) con β = 0,004 y T₀ = 20. El modo 0 hace la media de los cuatro vecinos y el modo 1 una media ponderada por la conductividad de cada uno, con exactamente los mismos accesos a memoria pero unas siete veces más aritmética."),
    P("Sobre una referencia secuencial común se construyen tres versiones paralelas: OpenMP (memoria compartida, la del Laboratorio 1 revisada), MPI (procesos con memoria propia, descomposición por bandas e intercambio de halos) y CUDA (una hebra por casilla en la GPU). Las cuatro comparten la función que actualiza una fila y la firma numérica, de forma que cualquier diferencia entre ellas solo puede venir del reparto."),
    P("La pregunta que guía todo el trabajo es qué camino conviene para este problema, con qué tamaño de malla cambia la respuesta y por qué. Para contestarla no basta con medir tiempos: hay que verificar que las tres versiones dan el mismo resultado, medir los techos de la máquina y situar cada versión en un diagrama roofline que explique si está limitada por la memoria o por el cálculo."),
    H1c("2. Objetivos del laboratorio"),
    P("El objetivo principal es resolver el mismo problema con OpenMP, MPI y CUDA, comprobar que las tres versiones dan el mismo resultado que la referencia y llegar a una recomendación razonada con datos propios. Los objetivos específicos son:"),
    VI("Pasar la referencia del Laboratorio 1 a precisión simple con un `typedef` conmutable y medir lo que se gana con el cambio."),
    VI("Montar un arnés de verificación (firma de tres componentes y comparador con tolerancia) y aplicarlo a todas las versiones, incluidos los repartos que no dividen."),
    VI("Implementar la versión MPI con reparto equilibrado, filas fantasma e intercambio de halos sin interbloqueo, y medir el coste de la comunicación."),
    VI("Implementar la versión CUDA con las iteraciones enteras en la GPU y cronometrar por separado subida, cálculo y bajada."),
    VI("Medir la escalabilidad fuerte y débil y compararla con el techo real de la máquina."),
    VI("Diagnosticar con un diagrama roofline construido con techos medidos si cada versión está limitada por memoria o por cálculo."),
    VI("Comparar las tres tecnologías con honestidad, incluidos los resultados que no favorecen a la conclusión."),
  ];
}

function metodologia() {
  return [
    H1("3. Entorno de trabajo y metodología general"),
    P("Todas las medidas se han hecho en el mismo portátil que en el Laboratorio 1 (Intel Core i7-13620H, 6 núcleos de rendimiento con Hyper-Threading y 4 de eficiencia, 16 hilos lógicos, 24 MB de caché L3), que además tiene una GPU NVIDIA GeForce RTX 4060 Laptop con 8 GB y 24 multiprocesadores. Como en Windows no teníamos MPI ni el compilador de CUDA, todas las versiones se compilan y ejecutan en WSL2 con Ubuntu 24.04, sobre el mismo hardware. Las medidas del Laboratorio 1 se hicieron con GCC 8.1 en Windows y en `double`, así que **no son directamente comparables** con las de aquí; cuando las citamos es solo para razonar."),
    P("El portátil se mantuvo conectado a la corriente, con el plan de energía «Alto rendimiento» y sin otras aplicaciones exigentes. Durante la campaña detectamos una medida contaminada (una instalación de paquetes que se ejecutó a la vez que el ejercicio 5); se descartó entera y se repitió con la máquina libre."),
    tabla(["Campo", "Valor"], [
      ["Máquina", "Intel Core i7-13620H (6P + 4E, 16 hilos), 16 GB, RTX 4060 Laptop 8 GB"],
      ["Sistema", "Windows 11 + WSL2, Ubuntu 24.04.1 LTS, driver NVIDIA 576.88"],
      ["Compilador C", "GCC 13.3.0, `-O3 -march=native -std=c11` (y `-fopenmp` en OpenMP)"],
      ["MPI", "OpenMPI 4.1.6, `mpicc` con las mismas opciones, `mpirun --oversubscribe --bind-to none`"],
      ["CUDA", "CUDA 12.0, `nvcc -O3 -arch=sm_89`"],
      ["Precisión", "`float` en todas las versiones; reducciones en `double`"],
      ["Repeticiones", "5 por configuración (3 para N = 8192 en el ejercicio 7), cada una desde la condición inicial"],
      ["Agregación", "mínimo; se guardan también la mediana y la dispersión (máx − mín)/mín"],
      ["Calentamiento", "CPU: la malla se inicializa antes del cronómetro; GPU: un lanzamiento previo fuera del cronómetro"],
      ["Relojes", "`clock_gettime(CLOCK_MONOTONIC)`, `omp_get_wtime()`, `MPI_Wtime()` + `MPI_Allreduce(MAX)`, eventos de CUDA"],
      ["Estado", "enchufado, plan «Alto rendimiento», sin otras aplicaciones"],
    ], [2200, 6870]),
    pie("Tabla", "Ficha de reproducibilidad."),
    P("Tomamos el mínimo de cinco repeticiones porque es el valor menos afectado por las interrupciones del sistema operativo; la dispersión se publica en las tablas del ejercicio 1 para que se vea que es pequeña. Cada repetición arranca de la condición inicial dentro del mismo proceso, y cada versión comprueba que la firma de todas sus repeticiones es idéntica a la de la primera: así se detecta la trampa del arnés que repite iteraciones sin querer."),
    P("Las campañas están automatizadas con `scripts/campana.py`, que ejecuta cada experimento, guarda la salida en bruto en `resultados/*_bruto.txt` y las tablas en `resultados/*.csv`; las figuras se generan con `scripts/figuras.py` a partir de esos ficheros. Las órdenes exactas de compilación están en el `Makefile`:"),
    ...codigo(fs.readFileSync(path.join(RAIZ, "Makefile"), "utf8").replace(/\r/g, "").trim().split("\n")),
  ];
}

function ej1() {
  const pr = csv("ej1_precision");
  const pa = csv("ej1_partida");
  const o1 = csv("ej1_omp1");
  const bruto = fs.readFileSync(path.join(RAIZ, "resultados/ej1_bruto.txt"), "utf8").replace(/\r/g, "");
  const trivial = bruto.split("### ").filter((b) => b.includes("./termo_sec 8 1"))
    .map((b) => b.split("\n").slice(1).filter((l) => l.trim()).filter((l) => !l.startsWith("Precision") && !l.startsWith("Version")));
  return [
    H1("4. Ejercicio 1 · La referencia secuencial y el arnés de verificación"),
    H2("4.1. Código"),
    P("Partimos del código del Laboratorio 1. Todo lo que comparten las versiones está en `heat.h`: el tipo `real`, que es `float` salvo que se compile con `-DUSA_DOUBLE`; las constantes del problema con una conversión explícita al tipo; la inicialización por filas globales (`heat_init_fila`); la actualización de una fila interior en los dos modos (`heat_fila`); y la firma con su comparador. En el modo 1 cada conductividad se calcula una sola vez y se reutiliza en el numerador y en el denominador, así que se pagan cuatro exponenciales por casilla y no ocho."),
    ...fichero("heat.h"),
    P("El programa `termo_ej1.c` es a la vez la referencia secuencial (compilado sin `-fopenmp`) y la versión OpenMP (el mismo fuente con `-fopenmp`, que reparte las filas con `schedule(static)`). Además de simular, puede guardar el campo final en binario y comparar dos campos casilla a casilla, que es lo que usamos para la verificación del ejercicio 2."),
    ...fichero("termo_ej1.c"),
    H2("4.2. El caso trivial"),
    P("Con una malla de 8 × 8 y una sola iteración, el interior arranca a 20 °C, la fila 0 está a 100 °C y el resto del borde a 20 °C. Calculamos a mano tres casillas:"),
    VI("u[1][3], modo 0: (100 + 20 + 20 + 20) / 4 = **40**. Es la fila pegada al borde caliente."),
    VI("u[2][3], modo 0: (20 + 20 + 20 + 20) / 4 = **20**. Después de un paso el calor todavía no ha llegado a la fila 2."),
    VI("u[1][3], modo 1: k(100) = e^(−0,004·80) = e^(−0,32) = 0,726149 y k(20) = 1, así que u = (0,726149·100 + 3·20) / (0,726149 + 3) = 132,6149 / 3,726149 = **35,5903**. Sale menos que en el modo 0 porque el vecino caliente conduce peor y pesa menos en la media."),
    P("La salida del programa coincide en las tres casillas (en la primera fila de la malla impresa se ve también que el borde no cambia):"),
    ...codigo(trivial[0].filter((l) => !l.startsWith("Rep=") && !l.startsWith("Tiempo")).slice(1)),
    ...codigo(trivial[1].filter((l) => l.startsWith("u["))),
    H2("4.3. Lo que se gana con el cambio de precisión"),
    P("**Predicción.** El problema está limitado por la memoria: por cada casilla y paso se lee el valor viejo y se escribe el nuevo (las vecinas se reutilizan desde la caché al recorrer por filas). Son 8 bytes en `float` y 16 en `double`, así que esperábamos un cociente `double`/`float` de 2."),
    tabla(["N", "float (s)", "disp.", "double (s)", "disp.", "Cociente double/float"],
      pr.map((r) => [r.N, num(r.t_float, 4), pct(r.disp_float), num(r.t_double, 4), pct(r.disp_double), num(r.cociente, 2)]),
      [1100, 1500, 1200, 1500, 1200, 2570]),
    pie("Tabla", "Referencia secuencial en float y en double, 300 pasos, modo 0 (mínimo de 5 repeticiones)."),
    ...figura("figuras/fig01_float_double.png", "Tiempo de la referencia en double y en float, con el cociente encima.", 13),
    P(`Con N = 4096 y 8192 el cociente medido es ${num(pr[1].cociente, 2)} y ${num(pr[2].cociente, 2)}, justo lo que predicen los bytes. Con N = 2048 sale ${num(pr[0].cociente, 2)}, bastante más de lo predicho, y ahí aparece el segundo efecto: las dos mallas en \`float\` ocupan 33,5 MB, apenas por encima de los 24 MB de L3, así que una parte del trabajo sobrevive en caché de un paso al siguiente; en \`double\` ocupan 67 MB y todo sale a memoria principal. Además, cuando los datos están en caché el límite pasa a ser el cálculo, y con AVX2 cada instrucción procesa 8 \`float\` frente a 4 \`double\`. Los dos efectos van en la misma dirección y por eso el cociente supera 2 solo en el tamaño que está en la frontera de la caché.`),
    P(`**Lo que se pierde.** El épsilon de \`float\` es 1,19·10⁻⁷ frente a 2,22·10⁻¹⁶ en \`double\`. Sobre temperaturas de orden 100 el escalón más pequeño representable es 1,2·10⁻⁵ grados. Medido con N = 1024 y 512 pasos, la mayor diferencia entre el campo en \`float\` y el mismo en \`double\` es de ${cien(csv("ej2_float_vs_double")[0].dif_max)} grados en el modo 0 (unos cuatro escalones), un error relativo de 5·10⁻⁷: irrelevante para una placa cuyos bordes se fijan a 20 y 100 grados.`),
    H2("4.4. La firma numérica y el comparador"),
    P("La firma resume un campo en tres números acumulados siempre en `double`: la suma, la norma euclídea y el máximo absoluto. Uno solo no basta porque cada componente es ciega a un tipo de error distinto. La suma no ve dos errores de signo contrario que se compensan (una fila desplazada, por ejemplo); la norma euclídea sí, porque eleva al cuadrado; y el máximo detecta un único valor fuera de rango, como un borde que se ha sobrescrito, que en la suma de un millón de casillas quedaría diluido. `firma_ok` compara las tres componentes por error relativo con una tolerancia que se pasa como parámetro, y el modo `comparar` del programa calcula además la diferencia máxima casilla a casilla entre dos campos guardados."),
    H2("4.5. Los tiempos de partida"),
    tabla(["N", "Pasos", "Modo", "Mínimo (s)", "Mediana (s)", "Dispersión", "ns por casilla y paso"],
      pa.map((r) => [r.N, r.pasos, r.modo, num(r.min, 4), num(r.mediana, 4), pct(r.disp), num(r.ns_celda_paso, 3)]),
      [1000, 900, 900, 1500, 1500, 1400, 1870]),
    pie("Tabla", "Tiempos de la referencia secuencial en float (5 repeticiones)."),
    ...figura("figuras/fig02_coste_celda.png", "Tiempo por casilla y paso de la referencia (modo 0) y memoria de las dos mallas.", 13),
    P(`El coste por casilla se duplica al pasar de N = 1024 (las dos mallas, 8 MB, caben en L3) a N = 2048, y se estabiliza en ${num(pa[2].ns_celda_paso, 2)} ns a partir de N = 4096, cuando todo sale a memoria principal. Es el mismo salto que vimos en el Laboratorio 1, ahora desplazado al doble de N porque cada casilla ocupa la mitad. El modo 1 cuesta ${num(pa[4].ns_celda_paso, 2)} ns por casilla, unas 60 veces más que el modo 0 con los mismos accesos a memoria: ahí el tiempo lo pone la exponencial, que GCC resuelve con cuatro llamadas a \`expf\` de la biblioteca sin vectorizar.`),
    H2("4.6. Por qué la referencia secuencial y no OpenMP con un hilo"),
    tabla(["N", "Pasos", "Modo", "Secuencial (s)", "OpenMP 1 hilo (s)", "Diferencia"],
      o1.map((r) => [r.N, r.pasos, r.modo, num(r.t_sec, 4), num(r.t_omp1, 4), num(r.sobrecoste_pct, 2) + " %"]),
      [1100, 1100, 1100, 1900, 2000, 1870]),
    pie("Tabla", "Referencia secuencial frente a la versión OpenMP ejecutada con un hilo."),
    P(`La referencia tiene que ser un programa que no dependa de ninguna pieza del entorno paralelo. La versión OpenMP con un hilo sigue abriendo una región paralela en cada paso, su bucle se compila como una función aparte y el compilador puede optimizarlo de forma distinta. Esa diferencia se llama **sobrecoste de la paralelización** (overhead). Aquí ha salido de ${num(o1[0].sobrecoste_pct, 2)} % y ${num(o1[1].sobrecoste_pct, 2)} %, del orden de la dispersión de las medidas y con signo cambiante, así que en este programa es despreciable. Aun así, el speedup se calcula siempre contra la referencia secuencial: es la única base que no favorece a ninguna versión.`),
  ];
}

module.exports = { portada, indices, introduccion, metodologia, ej1 };
