// Ejercicio 5: escalabilidad fuerte y debil.
const fs = require("fs");
const path = require("path");
const { P, H1, H2, VI, pie, fichero, tabla, figura, csv, num, pct, RAIZ } = require("./base");

function techos() {
  const txt = fs.readFileSync(path.join(RAIZ, "resultados/techos_bruto.txt"), "utf8");
  const calc = [...txt.matchAll(/^(\d+),([\d.]+),([\d.]+),([\d.]+)\r?$/gm)].map((m) => ({ h: +m[1], t: +m[2], s: +m[3], g: +m[4] }));
  const ancho = [...txt.matchAll(/^(\d+),([\d.]+),([\d.]+)\r?$/gm)].map((m) => ({ h: +m[1], t: +m[2], g: +m[3] }));
  const v = (re) => Number(txt.match(re)[1]);
  return { calc, ancho, gpuBw: v(/ANCHO_GPU GBs=([\d.]+)/), gpuCalc: v(/CALCULO_GPU GFLOPs=([\d.]+)/),
    pcie: v(/subida_GBs=([\d.]+)/) };
}

function ej5() {
  const t = techos();
  const fu = csv("ej5_fuerte");
  const de = csv("ej5_debil");
  const sp = (v, m, w) => Number(fu.find((r) => r.version === v && r.modo === m && r.trabajadores === String(w)).speedup);
  const te = (w) => t.calc.find((c) => c.h === w).s;
  const filaFu = (m) => [1, 2, 4, 6, 8, 10, 12, 16, 20, 24].map((w) => {
    const o = fu.find((r) => r.version === "omp" && r.modo === m && r.trabajadores === String(w));
    const p = fu.find((r) => r.version === "mpi" && r.modo === m && r.trabajadores === String(w));
    return [String(w), num(te(w), 2), num(o.tmin, 4), num(o.speedup, 2), num(o.eficiencia, 2),
      p ? num(p.tmin, 4) : "—", p ? num(p.speedup, 2) : "—", p ? num(p.eficiencia, 2) : "—"];
  });
  const cab = ["Trab.", "Techo", "OpenMP (s)", "Speedup", "Efic.", "MPI (s)", "Speedup", "Efic."];
  const an = [800, 900, 1300, 1100, 900, 1300, 1100, 1670];
  const hueco = (v, m) => {
    const s = sp(v, m, 12), T = te(12);
    return [v === "omp" ? "OpenMP" : "MPI", `modo ${m}`, num(s, 2), num(12 - T, 2) + ` (${num(100 * (12 - T) / 12, 1)} %)`,
      num(T - s, 2) + ` (${num(100 * (T - s) / 12, 1)} %)`];
  };
  const sec0 = Number(fu.find((r) => r.version === "sec" && r.modo === "0").tmin);
  const omp12 = Number(fu.find((r) => r.version === "omp" && r.modo === "0" && r.trabajadores === "12").tmin);
  const gbs = (tt) => 2046 * 2046 * 8 * 300 / tt / 1e9;
  return [
    H1("8. Ejercicio 5 · Escalabilidad fuerte y débil"),
    H2("8.1. El techo real de la máquina"),
    P("El techo lo medimos con `techo.c`: cada hilo ejecuta la misma cadena de 64 FMA independientes sobre registros en `float`, que GCC vectoriza con AVX2, sin tocar memoria y sin sincronizar. Con p hilos se hace p veces el trabajo de uno, así que el techo de speedup es p·T₁/T_p. Con el mismo programa medimos el ancho de banda con el triad de STREAM en `float`."),
    ...fichero("techo.c"),
    tabla(["Hilos", "1", "2", "4", "6", "8", "10", "12", "16", "20", "24"],
      [["Techo de speedup", ...t.calc.map((c) => num(c.s, 2))], ["GFLOP/s", ...t.calc.map((c) => num(c.g, 0))],
        ["Triad (GB/s)", ...[1, 2, 4, 6, 8, 10, 12, 16, 20, 24].map((h) => { const a = t.ancho.find((x) => x.h === h); return a ? num(a.g, 1) : "—"; })]],
      [1900, 717, 717, 717, 717, 717, 717, 717, 717, 717, 717], { primeraNegrita: true }),
    pie("Tabla", "Techo de cálculo y ancho de banda medidos (mínimo de 5 repeticiones)."),
    P(`A diferencia del Laboratorio 1, donde la cadena era de operaciones dependientes y los dos hilos de un núcleo se repartían los huecos, aquí cada hilo satura las unidades FMA de su núcleo. Por eso el techo crece casi lineal hasta 6 hilos (${num(te(6), 2)}, uno por núcleo de rendimiento), el segundo hilo de cada núcleo no aporta nada y los núcleos de eficiencia suben el techo poco a poco hasta ${num(te(24), 2)} con 24 hilos. Con 8 hilos el techo baja respecto a 6 (${num(te(8), 2)}): dos hilos comparten núcleo y todos esperan al más lento. El ancho de banda se satura con 4–6 hilos en unos ${num(Math.max(...t.ancho.map((a) => a.g)), 0)} GB/s; un solo hilo consigue ${num(t.ancho[0].g, 0)} GB/s.`),
    H2("8.2. Escalabilidad fuerte"),
    P("Malla N = 2048, 300 pasos en el modo 0 y 50 en el modo 1, OpenMP de 1 a 24 hilos y MPI de 1 a 12 procesos. El speedup es siempre contra la referencia secuencial del ejercicio 1 y el mínimo de cinco repeticiones."),
    tabla(cab, filaFu("0"), an, { letra: 17 }),
    pie("Tabla", `Escalabilidad fuerte, modo 0 (N = 2048, 300 pasos). T secuencial = ${num(sec0, 4)} s.`),
    tabla(cab, filaFu("1"), an, { letra: 17 }),
    pie("Tabla", `Escalabilidad fuerte, modo 1 (N = 2048, 50 pasos). T secuencial = ${num(fu.find((r) => r.version === "sec" && r.modo === "1").tmin, 4)} s.`),
    ...figura("figuras/fig06_speedup_modo0.png", "Speedup en el modo 0 con la diagonal ideal y el techo medido.", 14),
    ...figura("figuras/fig07_speedup_modo1.png", "Speedup en el modo 1 con la diagonal ideal y el techo medido.", 14),
    ...figura("figuras/fig08_eficiencia.png", "Eficiencia de OpenMP y MPI en los dos modos.", 13),
    H2("8.3. Descomposición del hueco"),
    P("Para el mayor número de trabajadores común a las dos versiones (12) separamos la distancia al ideal lineal en lo que pone el hardware (ideal menos techo) y lo que pone el programa (techo menos medida). Los porcentajes son sobre el ideal, 12."),
    tabla(["Versión", "Modo", "Speedup con 12", "Lo pone el hardware", "Lo pone el programa"],
      [hueco("omp", "0"), hueco("mpi", "0"), hueco("omp", "1"), hueco("mpi", "1")], [1500, 1200, 1700, 2300, 2370]),
    pie("Tabla", `Hueco hasta el ideal con 12 trabajadores (techo medido con 12 hilos: ${num(te(12), 2)}).`),
    P(`En el modo 1 la mayor parte del hueco es del hardware: con 12 trabajadores el programa se queda a ${num(te(12) - sp("omp", "1", 12), 1)} puntos del techo, frente a ${num(12 - te(12), 1)} que pone la máquina, y OpenMP con 16 hilos llega a ${num(sp("omp", "1", 16), 2)} frente a un techo de ${num(te(16), 2)}. En el modo 0 el programa se queda a más de 3 puntos del techo, pero no porque esté mal paralelizado: el techo de la tabla es de cálculo, y el modo 0 no está limitado por el cálculo sino por la memoria.`),
    H2("8.4. La discrepancia entre modos"),
    P(`Las dos curvas son muy distintas porque los dos modos están limitados por recursos distintos. El modo 1 hace unas 35 operaciones por casilla con los mismos accesos que el modo 0; cada hilo pasa casi todo su tiempo calculando exponenciales y apenas pide datos a la memoria, así que añadir núcleos añade potencia útil y la curva sigue al techo de cálculo, incluido el escalón de 8 trabajadores. El modo 0 hace 4 operaciones por cada 8 bytes: un solo hilo ya mueve ${num(gbs(sec0), 0)} GB/s, casi lo mismo que el triad con un hilo, y el ancho de banda de la máquina solo llega a ${num(Math.max(...t.ancho.map((a) => a.g)), 0)} GB/s. Si toda la malla saliera a memoria principal, el speedup del modo 0 no podría pasar de ${num(Math.max(...t.ancho.map((a) => a.g)) / t.ancho[0].g, 1)}. Medimos ${num(sp("omp", "0", 12), 2)} porque con N = 2048 las dos mallas (33,5 MB) caben casi enteras en la suma de las cachés L2 y L3, y con 12 hilos parte del tráfico no sale del chip. Es el mismo fenómeno que hace que el cociente de precisión del ejercicio 1 sea mayor con este tamaño, y el ejercicio 6 lo cuantifica.`),
    P("MPI escala algo peor que OpenMP en el modo 0 (2,86 frente a 3,65 con 12) y casi igual en el modo 1. La diferencia es la comunicación del ejercicio 3: en el modo 0 cada paso es corto y los dos intercambios de halos pesan hasta un tercio del tiempo; en el modo 1 cada paso es siete veces más largo y pesan muy poco. Con más de 12 hilos OpenMP empeora en el modo 0 (hay más hilos que procesadores libres y el ancho de banda ya está saturado)."),
    H2("8.5. Escalabilidad débil"),
    P("Mantenemos constante el número de casillas por trabajador, 1024² ≈ 1,05 millones: con p trabajadores la malla tiene N = 1024·√p, redondeado (1024, 1448, 2048, 2896 y 3547). En el ideal el tiempo no cambia."),
    tabla(["Trab.", "N", "Modo 0 OpenMP (s)", "Modo 0 MPI (s)", "Efic. MPI", "Modo 1 OpenMP (s)", "Modo 1 MPI (s)", "Efic. MPI"],
      de.filter((r) => r.modo === "0").map((r) => {
        const r1 = de.find((x) => x.modo === "1" && x.trabajadores === r.trabajadores);
        const b0 = Number(de[0].t_mpi), b1 = Number(de.find((x) => x.modo === "1").t_mpi);
        return [r.trabajadores, r.N, num(r.t_omp, 4), num(r.t_mpi, 4), num(b0 / r.t_mpi, 2), num(r1.t_omp, 4), num(r1.t_mpi, 4), num(b1 / r1.t_mpi, 2)];
      }), [800, 900, 1300, 1200, 1000, 1350, 1250, 1270], { letra: 17 }),
    pie("Tabla", "Escalabilidad débil (modo 0 con 300 pasos, modo 1 con 30; mínimo de 5 repeticiones)."),
    ...figura("figuras/fig09_debil.png", "Tiempo frente a trabajadores con el trabajo por trabajador constante.", 15.5),
    H2("8.6. Las dos preguntas y la limitación del experimento débil"),
    P(`La escalabilidad fuerte contesta a «¿merece la pena añadir máquina a mi problema?». Para N = 2048, en el modo 1 sí: con 12–16 trabajadores el tiempo baja más de 5 veces, cerca de lo que el hardware permite. En el modo 0 solo hasta unos 6 trabajadores, con un speedup de 3: a partir de ahí añadir hilos o procesos no compra nada, porque lo que falta es ancho de banda. La débil contesta a «¿podré atacar un problema mayor si consigo más máquina?». En el modo 1 la respuesta es razonable hasta 4 trabajadores (eficiencia ${num(Number(de.find((x) => x.modo === "1").t_mpi) / Number(de.find((x) => x.modo === "1" && x.trabajadores === "4").t_mpi), 2)} con MPI) y cae a ${num(Number(de.find((x) => x.modo === "1").t_mpi) / Number(de.find((x) => x.modo === "1" && x.trabajadores === "12").t_mpi), 2)} con 12, más de lo que cae el techo de cálculo de la máquina (${num(te(12), 2)}/12 = ${num(te(12) / 12, 2)}). La diferencia es la memoria: con el problema cuatro veces mayor que en el caso base, la malla ya no cabe en las cachés. En el modo 0 la respuesta es que no.`),
    P(`Pero la curva débil del modo 0 sale peor de lo que el reparto merece, y es el problema del que avisa el apartado V.D. Con un trabajador la malla de 1024 (8 MB) cabe en la L3; al crecer el problema sale a memoria principal, así que en cada punto cambian a la vez el reparto y el régimen de memoria. Además, en una sola máquina todos los trabajadores comparten el mismo ancho de banda: el trabajo por trabajador es constante, pero el ancho de banda por trabajador baja como 1/p. En un clúster cada nodo traería su propia memoria y la curva sería otra.`),
    P(`El punto de 2 trabajadores tiene además una anomalía que no es del reparto. OpenMP con N = 1448 tarda ${num(de[1].t_omp, 3)} s en el modo 0 y ${num(de.find((x) => x.modo === "1" && x.trabajadores === "2").t_omp, 3)} s en el modo 1, casi el doble que con 4 hilos y N = 2048, mientras que MPI (${num(de[1].t_mpi, 3)} s) no la sufre. La secuencial con N = 1448 también es lenta, y con N = 1440 y 1456 no. Con N = 1448 cada malla ocupa casi exactamente 8 MB, y las dos quedan separadas en memoria por una potencia de dos: con las páginas enormes que el sistema tiene activadas, cada casilla de una malla compite por el mismo conjunto de caché que la misma casilla de la otra. Lo comprobamos ejecutando lo mismo con las mallas reservadas en el heap en vez de con \`mmap\` (\`scripts/anomalia_1448.sh\`): el tiempo vuelve a ser el de N = 1440. MPI no lo sufre porque cada proceso reserva solo su banda. Es la misma familia de problema que la anomalía de N = 256 del Laboratorio 1.`),
  ];
}

module.exports = { ej5, techos };
