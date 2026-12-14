"""Campana de medida de TermoHPC II. Se ejecuta en WSL desde la raiz del repo.

    python3 scripts/campana.py EXPERIMENTO [EXPERIMENTO ...]

Experimentos: ej1 ej2 ej3 ej4 techos ej5 ej7 reto

Cada configuracion se ejecuta con REPS repeticiones dentro del mismo proceso
(cada una desde la condicion inicial) y se toma el MINIMO, que es el valor
menos contaminado por el sistema operativo. Tambien se guarda la mediana y la
dispersion (max-min)/min. La salida en bruto de cada ejecucion se anade a
resultados/EXPERIMENTO_bruto.txt y las tablas a resultados/*.csv.
"""
import csv
import os
import re
import statistics
import subprocess
import sys
import time

REPS = 5
MPIRUN = ["mpirun", "--oversubscribe", "--bind-to", "none"]
os.makedirs("resultados", exist_ok=True)
BRUTO = None


def run(cmd, env=None):
    e = dict(os.environ)
    e["OMP_DYNAMIC"] = "false"
    if env:
        e.update(env)
    t = time.strftime("%H:%M:%S")
    out = subprocess.run(cmd, capture_output=True, text=True, env=e)
    with open(BRUTO, "a") as f:
        f.write(f"\n### {t} {' '.join(env and [f'{k}={v}' for k, v in env.items()] or [])} "
                f"{' '.join(cmd)}\n{out.stdout}{out.stderr}")
    if out.returncode != 0:
        print(out.stdout, out.stderr)
        raise SystemExit(f"fallo: {' '.join(cmd)}")
    return out.stdout


def campos(linea):
    return dict(re.findall(r"(\w+)=([^\s]+)", linea))


def tiempos_rep(salida, clave="Tiempo"):
    return [float(campos(l)[clave]) for l in salida.splitlines()
            if l.startswith("Rep=")]


def resumen(ts):
    return min(ts), statistics.median(ts), (max(ts) - min(ts)) / min(ts)


def firma(salida):
    for l in salida.splitlines()[::-1]:
        if "Suma=" in l:
            c = campos(l)
            return float(c["Suma"]), float(c["Norma2"]), float(c["Maxabs"])


def escribe(nombre, cab, filas):
    with open(f"resultados/{nombre}.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(cab)
        w.writerows(filas)
    print(f"-> resultados/{nombre}.csv")
    for fila in filas:
        print("  ", fila)


# ----------------------------------------------------------------------------
def sec(N, T, modo, reps=REPS, doble=False, archivo=None):
    cmd = ["./termo_sec_d" if doble else "./termo_sec", str(N), str(T), str(modo), str(reps)]
    if archivo:
        cmd.append(archivo)
    return run(cmd)


def omp(N, T, modo, hilos, reps=REPS, archivo=None, sched=None):
    cmd = ["./termo_omp", str(N), str(T), str(modo), str(reps)]
    if archivo:
        cmd.append(archivo)
    return run(cmd, {"OMP_NUM_THREADS": str(hilos)})


def mpi(N, T, modo, P, reps=REPS, solapa=0, archivo=None, hilos=None, exe="./termo_mpi"):
    cmd = MPIRUN + ["-np", str(P)]
    env = None
    if hilos:
        cmd += ["-x", "OMP_NUM_THREADS"]
        env = {"OMP_NUM_THREADS": str(hilos)}
    cmd += [exe, str(N), str(T), str(modo), str(reps), str(solapa)]
    if archivo:
        cmd.append(archivo)
    out = run(cmd, env)
    res = [l for l in out.splitlines() if l.startswith("RESULTADO")][0]
    return out, campos(res)


def gpu(N, T, modo, reps=REPS, bx=32, by=8, archivo=None, exe="./termo_cuda"):
    cmd = [exe, str(N), str(T), str(modo), str(reps), str(bx), str(by)]
    if archivo:
        cmd.append(archivo)
    out = run(cmd)
    res = [l for l in out.splitlines() if l.startswith("RESULTADO")][0]
    return out, campos(res)


def comparar(N, ref, cand, tref="float", tcand="float", tol_campo=None, tol_firma=None):
    cmd = ["./termo_sec", "comparar", str(N), ref, tref, cand, tcand]
    if tol_campo is not None:
        cmd += [str(tol_campo), str(tol_firma)]
    out = subprocess.run(cmd, capture_output=True, text=True).stdout
    with open(BRUTO, "a") as f:
        f.write(f"\n### {' '.join(cmd)}\n{out}")
    c = {}
    for l in out.splitlines():
        if ":" in l:
            k, v = l.split(":", 1)
            c[k.strip()] = v.strip()
    return c


# ----------------------------------------------------------------------------
def ej1():
    filas = []
    for N in (2048, 4096, 8192):
        tf = resumen(tiempos_rep(sec(N, 300, 0)))
        td = resumen(tiempos_rep(sec(N, 300, 0, doble=True)))
        filas.append([N, f"{tf[0]:.6f}", f"{tf[2]:.3f}", f"{td[0]:.6f}", f"{td[2]:.3f}",
                      f"{td[0] / tf[0]:.3f}"])
    escribe("ej1_precision", ["N", "t_float", "disp_float", "t_double", "disp_double",
                              "cociente"], filas)
    filas = []
    for N, T, m in ((1024, 200, 0), (2048, 200, 0), (4096, 200, 0), (8192, 200, 0),
                    (1024, 50, 1)):
        ts = tiempos_rep(sec(N, T, m))
        mn, med, d = resumen(ts)
        filas.append([N, T, m] + [f"{t:.6f}" for t in ts] + [f"{mn:.6f}", f"{med:.6f}",
                                                             f"{d:.3f}",
                                                             f"{mn / ((N - 2) ** 2 * T) * 1e9:.3f}"])
    escribe("ej1_partida", ["N", "pasos", "modo"] + [f"rep{i + 1}" for i in range(REPS)] +
            ["min", "mediana", "disp", "ns_celda_paso"], filas)
    filas = []
    for N, T, m in ((2048, 200, 0), (1024, 50, 1)):
        ts = resumen(tiempos_rep(sec(N, T, m)))[0]
        to = resumen(tiempos_rep(omp(N, T, m, 1)))[0]
        filas.append([N, T, m, f"{ts:.6f}", f"{to:.6f}", f"{(to - ts) / ts * 100:.2f}"])
    escribe("ej1_omp1", ["N", "pasos", "modo", "t_sec", "t_omp1", "sobrecoste_pct"], filas)
    run(["./termo_sec", "8", "1", "0"])
    run(["./termo_sec", "8", "1", "1"])


def ej2():
    N, T = 1024, 512
    filas = []
    for m in (0, 1):
        ref = f"/tmp/ref{m}.bin"
        s = firma(sec(N, T, m, reps=1, archivo=ref))
        def fila(nombre, out, archivo):
            f = firma(out)
            c = comparar(N, ref, archivo)
            er = [abs(a - b) / abs(b) for a, b in zip(f, s)]
            filas.append([m, nombre, f"{f[0]:.10f}", f"{f[1]:.10f}", f"{f[2]:.7f}",
                          f"{er[0]:.3e}", f"{er[1]:.3e}", f"{er[2]:.3e}",
                          c["Diferencia maxima"], c["Casillas distintas"].split()[0],
                          "OK" if max(er) <= 1e-5 and float(c["Diferencia maxima"]) <= 1e-3
                          else "FALLO"])
        fila("secuencial", sec(N, T, m, reps=1), ref)
        for h in (1, 4, 8):
            a = f"/tmp/omp{h}.bin"
            fila(f"OpenMP {h} hilos", omp(N, T, m, h, reps=1, archivo=a), a)
        for P in (1, 4, 8):
            a = f"/tmp/mpi{P}.bin"
            fila(f"MPI {P} procesos", mpi(N, T, m, P, reps=1, archivo=a)[0], a)
        a = "/tmp/mpis.bin"
        fila("MPI 8 procesos (solape)", mpi(N, T, m, 8, reps=1, solapa=1, archivo=a)[0], a)
        a = "/tmp/gpu.bin"
        fila("GPU __expf", gpu(N, T, m, reps=1, archivo=a)[0], a)
        a = "/tmp/gpup.bin"
        fila("GPU expf", gpu(N, T, m, reps=1, archivo=a, exe="./termo_cuda_precisa")[0], a)
    escribe("ej2_firmas", ["modo", "version", "suma", "norma2", "maxabs", "er_suma",
                           "er_norma2", "er_maxabs", "dif_max_campo", "casillas_distintas",
                           "veredicto"], filas)

    # Comparacion mal hecha a proposito: float contra referencia double.
    filas = []
    for m in (0, 1):
        sec(N, T, m, reps=1, doble=True, archivo=f"/tmp/refd{m}.bin")
        for nombre, tc, tf in (("tolerancia Lab1", 1e-9, 1e-9), ("tolerancia Lab2", 1e-3, 1e-5)):
            c = comparar(N, f"/tmp/refd{m}.bin", f"/tmp/ref{m}.bin", "double", "float", tc, tf)
            filas.append([m, nombre, c["Diferencia maxima"], c["Error relativo suma"],
                          c["Error relativo norma2"], c["Verificacion"]])
    escribe("ej2_float_vs_double", ["modo", "criterio", "dif_max", "er_suma", "er_norma2",
                                    "veredicto"], filas)

    # Repartos que no dividen.
    filas = []
    for Nn, P in ((1000, 7), (1001, 6)):
        for m in (0, 1):
            sec(Nn, 300, m, reps=1, archivo="/tmp/r.bin")
            for sol in (0, 1):
                out, r = mpi(Nn, 300, m, P, reps=1, solapa=sol, archivo="/tmp/c.bin")
                c = comparar(Nn, "/tmp/r.bin", "/tmp/c.bin")
                filas.append([Nn, P, m, sol, c["Diferencia maxima"],
                              c["Casillas distintas"].split()[0], c["Error relativo suma"],
                              c["Verificacion"]])
    escribe("ej2_no_divide", ["N", "P", "modo", "solapa", "dif_max", "casillas_distintas",
                              "er_suma", "veredicto"], filas)

    # La misma ejecucion cinco veces (procesos distintos).
    filas = []
    for nombre, f in (("OpenMP 8 hilos", lambda: omp(N, T, 1, 8, reps=1)),
                      ("MPI 4 procesos", lambda: mpi(N, T, 1, 4, reps=1)[0]),
                      ("GPU __expf", lambda: gpu(N, T, 1, reps=1)[0])):
        fs = [firma(f()) for _ in range(5)]
        filas.append([nombre] + [f"{x[0]:.10f}" for x in fs] +
                     ["identicas" if len(set(fs)) == 1 else "DISTINTAS"])
    escribe("ej2_repetibilidad", ["version"] + [f"suma_ejec{i + 1}" for i in range(5)] +
            ["resultado"], filas)


def ej3():
    filas = []
    for N, T in ((2048, 300), (8192, 30)):
        for m in (0, 1):
            Tm = T if m == 0 else max(T // 6, 5)
            for sol in (0, 1):
                for P in (1, 2, 4, 8, 12):
                    _, r = mpi(N, Tm, m, P, solapa=sol)
                    filas.append([N, Tm, m, sol, P, r["Tmin"], r["Comm"], r["CommMax"],
                                  r["Frac"]])
    escribe("ej3_comunicacion", ["N", "pasos", "modo", "solapa", "P", "tmin", "comm_media",
                                 "comm_max", "frac_comm"], filas)


def ej4():
    filas = []
    for m, T in ((0, 300), (1, 50)):
        for N in (512, 1024, 2048, 4096, 8192):
            _, r = gpu(N, T, m)
            filas.append([N, T, m, r["Subida"], r["Calculo"], r["Bajada"], r["Total"],
                          r["FracTransf"]])
    escribe("ej4_fases", ["N", "pasos", "modo", "subida", "calculo", "bajada", "total",
                          "frac_transf"], filas)
    filas = []
    for bx, by in ((32, 8), (16, 16), (8, 32), (64, 4), (128, 2), (256, 1), (32, 32),
                   (32, 4), (16, 8), (8, 8), (4, 64), (1, 256)):
        for m, T in ((0, 300), (1, 100)):
            _, r = gpu(4096, T, m, bx=bx, by=by)
            filas.append([f"{bx}x{by}", bx, by, m, T, r["Calculo"]])
    escribe("ej4_bloques", ["bloque", "bx", "by", "modo", "pasos", "calculo"], filas)
    filas = []
    out = run(["./termo_cuda", "lanzamiento"])
    filas.append(["kernel_vacio", campos(out.strip().splitlines()[-1])["kernel_vacio_us"]])
    for N in (64, 128, 256, 512):
        _, r = gpu(N, 2000, 0)
        filas.append([f"jacobi_N{N}", f"{float(r['Calculo']) / 2000 * 1e6:.3f}"])
    escribe("ej4_lanzamiento", ["medida", "us_por_lanzamiento"], filas)


def techos():
    run(["./techo", "calculo"])
    run(["./techo", "ancho"])
    run(["./techo_gpu"])
    with open(BRUTO) as f:
        print(f.read()[-3000:])


def ej5():
    N = 2048
    filas = []
    for m, T in ((0, 300), (1, 50)):
        t1 = resumen(tiempos_rep(sec(N, T, m)))[0]
        filas.append(["sec", m, T, 1, f"{t1:.6f}", "1.000", "1.000"])
        for h in (1, 2, 4, 6, 8, 10, 12, 16, 20, 24):
            t = resumen(tiempos_rep(omp(N, T, m, h)))[0]
            filas.append(["omp", m, T, h, f"{t:.6f}", f"{t1 / t:.3f}", f"{t1 / t / h:.3f}"])
        for P in (1, 2, 4, 6, 8, 10, 12):
            _, r = mpi(N, T, m, P)
            t = float(r["Tmin"])
            filas.append(["mpi", m, T, P, f"{t:.6f}", f"{t1 / t:.3f}", f"{t1 / t / P:.3f}"])
    escribe("ej5_fuerte", ["version", "modo", "pasos", "trabajadores", "tmin", "speedup",
                           "eficiencia"], filas)
    # Debil: celdas por trabajador constantes = 1024^2  ->  N = 1024 * sqrt(p)
    filas = []
    for m, T in ((0, 300), (1, 30)):
        for p in (1, 2, 4, 8, 12):
            Np = int(round(1024 * p ** 0.5))
            ts = resumen(tiempos_rep(sec(Np, T, m)))[0]
            to = resumen(tiempos_rep(omp(Np, T, m, p)))[0]
            _, r = mpi(Np, T, m, p)
            filas.append([m, T, p, Np, f"{ts:.6f}", f"{to:.6f}", r["Tmin"]])
    escribe("ej5_debil", ["modo", "pasos", "trabajadores", "N", "t_sec", "t_omp", "t_mpi"],
            filas)


def ej7():
    filas = []
    for m, T in ((0, 300), (1, 50)):
        for N in (256, 512, 1024, 2048, 4096, 8192):
            reps = REPS if N <= 4096 else 3
            ts = resumen(tiempos_rep(sec(N, T, m, reps=reps)))[0]
            to = resumen(tiempos_rep(omp(N, T, m, OMP_MEJOR[m], reps=reps)))[0]
            _, r = mpi(N, T, m, MPI_MEJOR[m], reps=reps)
            _, g = gpu(N, T, m, reps=reps)
            filas.append([m, T, N, f"{ts:.6f}", f"{to:.6f}", r["Tmin"], g["Total"],
                          g["Calculo"]])
    escribe("ej7_comparacion", ["modo", "pasos", "N", "t_sec", "t_omp", "t_mpi", "t_gpu_total",
                                "t_gpu_kernel"], filas)


def reto():
    filas = []
    for m, T in ((0, 300), (1, 50)):
        for P, h in ((1, 12), (2, 6), (3, 4), (4, 3), (6, 2), (12, 1)):
            _, r = mpi(2048, T, m, P, hilos=h, exe="./termo_hib")
            filas.append([m, T, P, h, r["Tmin"], r["Frac"]])
    escribe("reto_hibrido", ["modo", "pasos", "procesos", "hilos", "tmin", "frac_comm"], filas)


def extra():
    """Dos comprobaciones para la honestidad de la comparacion (ej. 4 y 7)."""
    N, T = 1024, 512
    sec(N, T, 1, reps=1, archivo="/tmp/ref1.bin")
    filas = []
    for exe, nombre in (("./termo_cuda", "__expf, FMA (por defecto)"),
                        ("./termo_cuda_precisa", "expf, FMA"),
                        ("./termo_cuda_nofma", "expf, sin FMA (-fmad=false)")):
        out, r = gpu(N, T, 1, reps=1, archivo="/tmp/g.bin", exe=exe)
        c = comparar(N, "/tmp/ref1.bin", "/tmp/g.bin")
        _, t = gpu(4096, 100, 1, exe=exe)
        filas.append([nombre, c["Diferencia maxima"], c["Casillas distintas"].split()[0],
                      c["Error relativo suma"], t["Calculo"]])
    escribe("extra_gpu_exp", ["variante", "dif_max", "casillas_distintas", "er_suma",
                              "calculo_4096_100p"], filas)
    # CPU con la exponencial vectorizada de glibc (libmvec, -fno-math-errno).
    filas = []
    for exe in ("./termo_sec", "./termo_sec_vexp"):
        ts = resumen(tiempos_rep(run([exe, "1024", "50", "1", str(REPS)])))[0]
        run([exe, str(N), str(T), "1", "1", "/tmp/v.bin"])
        c = comparar(N, "/tmp/ref1.bin", "/tmp/v.bin")
        filas.append([exe, f"{ts:.6f}", c["Diferencia maxima"], c["Error relativo suma"]])
    escribe("extra_cpu_vexp", ["version", "t_1024_50p_modo1", "dif_max", "er_suma"], filas)


# Mejor numero de trabajadores (se fija tras el ejercicio 5).
OMP_MEJOR = {0: 12, 1: 16}
MPI_MEJOR = {0: 6, 1: 12}

if __name__ == "__main__":
    for exp in sys.argv[1:]:
        BRUTO = f"resultados/{exp}_bruto.txt"
        open(BRUTO, "w").close()
        print(f"=== {exp} ({time.strftime('%d/%m/%Y %H:%M')})")
        globals()[exp]()
