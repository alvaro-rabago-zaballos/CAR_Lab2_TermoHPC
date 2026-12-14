"""Figuras de TermoHPC II a partir de resultados/*.csv y resultados/techos_bruto.txt.

Uso (desde la raiz del repositorio):  python scripts/figuras.py
Genera las figuras en figuras/ con el mismo estilo que el Laboratorio 1.
"""
import csv
import os
import re

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

AZUL, NARANJA, AQUA, MORADO, GRIS = "#2a78d6", "#eb6834", "#1baf7a", "#8a5cd1", "#8c8b87"
TINTA, TINTA_2, REJILLA = "#0b0b0b", "#52514e", "#e4e3df"
plt.rcParams["font.family"] = "DejaVu Sans"
os.makedirs("figuras", exist_ok=True)


def coma(x, d=2):
    return f"{x:.{d}f}".replace(".", ",")


def leer(nombre):
    with open(f"resultados/{nombre}.csv", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def estilo(ax, logx=False, logy=False):
    for lado in ("top", "right"):
        ax.spines[lado].set_visible(False)
    for lado in ("left", "bottom"):
        ax.spines[lado].set_color(TINTA_2)
    ax.tick_params(colors=TINTA_2, labelsize=10)
    ax.grid(True, color=REJILLA, linewidth=0.8)
    ax.set_axisbelow(True)
    if logx:
        ax.set_xscale("log", base=2)
    if logy:
        ax.set_yscale("log")


def guardar(fig, nombre):
    fig.tight_layout()
    fig.savefig(f"figuras/{nombre}.png")
    plt.close(fig)
    print("figuras/" + nombre + ".png")


def techos():
    txt = open("resultados/techos_bruto.txt", encoding="utf-8").read()
    calc = re.findall(r"^(\d+),([\d.]+),([\d.]+),([\d.]+)$", txt, re.M)
    ancho = re.findall(r"^(\d+),([\d.]+),([\d.]+)$", txt, re.M)
    return {
        "calc": [(int(h), float(s), float(g)) for h, _, s, g in calc],
        "ancho": [(int(h), float(g)) for h, _, g in ancho],
        "gpu_bw": float(re.search(r"ANCHO_GPU GBs=([\d.]+)", txt).group(1)),
        "gpu_calc": float(re.search(r"CALCULO_GPU GFLOPs=([\d.]+)", txt).group(1)),
    }


# ---------------------------------------------------------------- ejercicio 1
def fig_ej1():
    p = leer("ej1_precision")
    N = [int(r["N"]) for r in p]
    tf = [float(r["t_float"]) for r in p]
    td = [float(r["t_double"]) for r in p]
    fig, ax = plt.subplots(figsize=(7.5, 4.5), dpi=200)
    estilo(ax)
    x = range(len(N))
    ax.bar([i - 0.2 for i in x], td, 0.4, color=NARANJA, label="double")
    ax.bar([i + 0.2 for i in x], tf, 0.4, color=AZUL, label="float")
    for i, r in enumerate(p):
        ax.annotate(f"×{coma(float(r['cociente']))}", (i, td[i]), xytext=(0, 4),
                    textcoords="offset points", ha="center", fontsize=9, color=TINTA)
    ax.set_xticks(list(x), [str(n) for n in N])
    ax.set_xlabel("N (malla N × N)")
    ax.set_ylabel("tiempo (s)")
    ax.set_yscale("log")
    ax.legend(frameon=False)
    ax.set_title("Referencia secuencial, 300 pasos, modo 0", fontsize=11, color=TINTA)
    guardar(fig, "fig01_float_double")

    q = [r for r in leer("ej1_partida") if r["modo"] == "0"]
    fig, ax = plt.subplots(figsize=(7.5, 4.2), dpi=200)
    estilo(ax, logx=True)
    n = [int(r["N"]) for r in q]
    c = [float(r["ns_celda_paso"]) for r in q]
    ax.plot(n, c, "o-", color=AZUL)
    for a, b in zip(n, c):
        mb = 2 * a * a * 4 / 1e6
        ax.annotate(f"{coma(b, 3)} ns\n({mb:.0f} MB)", (a, b), xytext=(0, 8),
                    textcoords="offset points", ha="center", fontsize=8.5, color=TINTA)
    ax.axvline((24e6 / 8) ** 0.5, color=GRIS, ls="--", lw=1)
    ax.text(1780, 0.16, "dos mallas = L3 (24 MB)", color=TINTA_2, fontsize=9)
    ax.set_xticks(n, [str(v) for v in n])
    ax.set_ylim(0, 0.45)
    ax.set_xlabel("N")
    ax.set_ylabel("tiempo por casilla y paso (ns)")
    guardar(fig, "fig02_coste_celda")


# ---------------------------------------------------------------- ejercicio 3
def fig_ej3():
    d = leer("ej3_comunicacion")
    fig, axs = plt.subplots(1, 2, figsize=(9, 4), dpi=200, sharey=True)
    for ax, modo in zip(axs, ("0", "1")):
        estilo(ax)
        for N, col in (("2048", AZUL), ("8192", NARANJA)):
            for sol, ls in (("0", "-"), ("1", "--")):
                f = [r for r in d if r["N"] == N and r["modo"] == modo and r["solapa"] == sol]
                ax.plot([int(r["P"]) for r in f], [100 * float(r["frac_comm"]) for r in f],
                        "o" + ls, color=col, ms=4,
                        label=f"N = {N}" + (" (solape)" if sol == "1" else ""))
        ax.set_xticks([1, 2, 4, 8, 12])
        ax.set_xlabel("procesos MPI")
        ax.set_title(f"modo {modo}", fontsize=11, color=TINTA)
    axs[0].set_ylabel("tiempo en comunicación (%)")
    axs[0].legend(frameon=False, fontsize=8.5)
    guardar(fig, "fig03_frac_comunicacion")


# ---------------------------------------------------------------- ejercicio 4
def fig_ej4():
    d = leer("ej4_fases")
    fig, axs = plt.subplots(1, 2, figsize=(9, 4.2), dpi=200)
    for ax, modo in zip(axs, ("0", "1")):
        estilo(ax)
        f = [r for r in d if r["modo"] == modo]
        x = range(len(f))
        s = [1e3 * float(r["subida"]) for r in f]
        c = [1e3 * float(r["calculo"]) for r in f]
        b = [1e3 * float(r["bajada"]) for r in f]
        ax.bar(x, s, color=NARANJA, label="subida")
        ax.bar(x, c, bottom=s, color=AQUA, label="cálculo")
        ax.bar(x, b, bottom=[i + j for i, j in zip(s, c)], color="#f2b38f", label="bajada")
        for i, r in enumerate(f):
            ax.annotate(f"{100 * float(r['frac_transf']):.0f} %", (i, s[i] + c[i] + b[i]),
                        xytext=(0, 3), textcoords="offset points", ha="center", fontsize=8)
        ax.set_xticks(list(x), [r["N"] for r in f])
        ax.set_xlabel("N")
        ax.set_title(f"modo {modo}, {f[0]['pasos']} pasos", fontsize=11, color=TINTA)
    axs[0].set_ylabel("milisegundos")
    axs[0].legend(frameon=False, fontsize=9)
    guardar(fig, "fig04_fases_gpu")

    d = [r for r in leer("ej4_bloques") if r["modo"] == "0"]
    d.sort(key=lambda r: float(r["calculo"]))
    fig, ax = plt.subplots(figsize=(8, 4.2), dpi=200)
    estilo(ax)
    cols = [AZUL if int(r["bx"]) >= 32 else (NARANJA if int(r["bx"]) >= 8 else "#c0392b")
            for r in d]
    ax.bar(range(len(d)), [1e3 * float(r["calculo"]) for r in d], color=cols)
    ax.set_xticks(range(len(d)), [r["bloque"] for r in d], rotation=45)
    ax.set_ylabel("tiempo de cálculo (ms)")
    ax.set_xlabel("bloque (ancho × alto)")
    ax.set_title("N = 4096, 300 pasos, modo 0  (azul: ancho ≥ 32; naranja: 8–16; rojo: < 8)",
                 fontsize=10, color=TINTA)
    guardar(fig, "fig05_bloques")


# ---------------------------------------------------------------- ejercicio 5
def fig_ej5():
    t = techos()
    d = leer("ej5_fuerte")
    techo = {h: s for h, s, _ in t["calc"]}
    for modo, nombre in (("0", "fig06_speedup_modo0"), ("1", "fig07_speedup_modo1")):
        fig, ax = plt.subplots(figsize=(7.5, 4.6), dpi=200)
        estilo(ax)
        hs = sorted(techo)
        ax.plot([1, 24], [1, 24], ":", color=GRIS, label="ideal lineal")
        ax.plot(hs, [techo[h] for h in hs], "s--", color=TINTA_2, ms=4, label="techo medido")
        for v, col, et in (("omp", AZUL, "OpenMP"), ("mpi", NARANJA, "MPI")):
            f = [r for r in d if r["version"] == v and r["modo"] == modo]
            ax.plot([int(r["trabajadores"]) for r in f], [float(r["speedup"]) for r in f],
                    "o-", color=col, label=et)
        ax.set_xticks([1, 2, 4, 6, 8, 10, 12, 16, 20, 24])
        ax.set_xlabel("hilos / procesos")
        ax.set_ylabel("speedup (base: secuencial)")
        ax.set_title(f"Escalabilidad fuerte, N = 2048, modo {modo}", fontsize=11, color=TINTA)
        ax.legend(frameon=False, fontsize=9)
        guardar(fig, nombre)

    fig, ax = plt.subplots(figsize=(7.5, 4.2), dpi=200)
    estilo(ax)
    for v, col in (("omp", AZUL), ("mpi", NARANJA)):
        for modo, ls in (("0", "-"), ("1", "--")):
            f = [r for r in d if r["version"] == v and r["modo"] == modo]
            ax.plot([int(r["trabajadores"]) for r in f], [float(r["eficiencia"]) for r in f],
                    "o" + ls, color=col, ms=4,
                    label=f"{'OpenMP' if v == 'omp' else 'MPI'} modo {modo}")
    ax.set_xticks([1, 2, 4, 6, 8, 10, 12, 16, 20, 24])
    ax.set_xlabel("hilos / procesos")
    ax.set_ylabel("eficiencia")
    ax.legend(frameon=False, fontsize=9)
    guardar(fig, "fig08_eficiencia")

    d = leer("ej5_debil")
    fig, axs = plt.subplots(1, 2, figsize=(9, 4), dpi=200)
    for ax, modo in zip(axs, ("0", "1")):
        estilo(ax)
        f = [r for r in d if r["modo"] == modo]
        p = [int(r["trabajadores"]) for r in f]
        for k, col, et in (("t_omp", AZUL, "OpenMP"), ("t_mpi", NARANJA, "MPI")):
            ax.plot(p, [float(r[k]) for r in f], "o-", color=col, label=et)
        ax.axhline(float(f[0]["t_sec"]), color=GRIS, ls=":", label="ideal (T con 1)")
        for r in f:
            ax.annotate(f"N={r['N']}", (int(r["trabajadores"]), float(r["t_mpi"])),
                        xytext=(0, 6), textcoords="offset points", fontsize=7, ha="center")
        ax.set_xticks(p)
        ax.set_ylim(bottom=0)
        ax.set_xlabel("trabajadores")
        ax.set_title(f"modo {modo}, {f[0]['pasos']} pasos", fontsize=11, color=TINTA)
    axs[0].set_ylabel("tiempo (s)")
    axs[0].legend(frameon=False, fontsize=9)
    guardar(fig, "fig09_debil")


# ---------------------------------------------------------------- ejercicio 6
OPS = {0: 4, 1: 35}          # convenio: ver memoria, apartado del ejercicio 6
BYTES = {"float": 8, "double": 16}


def fig_roofline(puntos):
    t = techos()
    cpu_bw = max(g for _, g in t["ancho"])
    cpu_calc = max(g for _, _, g in t["calc"])
    fig, ax = plt.subplots(figsize=(8, 5), dpi=200)
    estilo(ax)
    ax.set_xscale("log", base=2)
    ax.set_yscale("log")
    xs = [2 ** (k / 8) for k in range(-24, 72)]
    for bw, pico, col, et in ((cpu_bw, cpu_calc, AZUL, "CPU"),
                              (t["gpu_bw"], t["gpu_calc"], AQUA, "GPU")):
        ax.plot(xs, [min(bw * x, pico) for x in xs], color=col, lw=2)
        ax.text(xs[-1], pico * 1.15, f"techo {et}: {pico:.0f} GFLOP/s, {bw:.0f} GB/s",
                ha="right", color=col, fontsize=9)
    bw1 = t["ancho"][0][1]
    ax.plot(xs, [min(bw1 * x, cpu_calc) for x in xs], color=AZUL, lw=1, ls=":")
    ax.text(2 ** 2.2, bw1 * 2 ** 2.2 * 0.45, f"CPU 1 hilo: {bw1:.0f} GB/s", color=AZUL,
            fontsize=8, rotation=0)
    for (x, y, et, col) in puntos:
        ax.plot(x, y, "o", color=col, ms=7)
        ax.annotate(et, (x, y), xytext=(7, -3), textcoords="offset points", fontsize=8.5)
    ax.set_xlabel("intensidad aritmética (operaciones por byte)")
    ax.set_ylabel("GOP/s")
    ax.set_xlim(2 ** -3, 2 ** 8)
    guardar(fig, "fig10_roofline")
    return cpu_bw, cpu_calc, t["gpu_bw"], t["gpu_calc"]


def puntos_roofline():
    """Puntos medidos con N = 8192 (fuera de toda cache). GOP/s = ops * casillas * pasos / t."""
    c = leer("ej7_comparacion")
    pr = leer("ej1_precision")
    celdas = 8190 ** 2
    pts = []
    for m in (0, 1):
        r = next(x for x in c if x["modo"] == str(m) and x["N"] == "8192")
        T = int(r["pasos"])
        I = OPS[m] / BYTES["float"]
        pts.append((I, OPS[m] * celdas * T / float(r["t_omp"]) / 1e9, f"CPU OpenMP, modo {m}", AZUL))
        pts.append((I, OPS[m] * celdas * T / float(r["t_gpu_kernel"]) / 1e9, f"GPU, modo {m}", AQUA))
        pts.append((I, OPS[m] * celdas * T / float(r["t_sec"]) / 1e9, f"CPU secuencial, modo {m}", GRIS))
    p8 = next(x for x in pr if x["N"] == "8192")
    pts.append((OPS[0] / BYTES["double"], OPS[0] * celdas * 300 / float(p8["t_double"]) / 1e9,
                "CPU secuencial double, modo 0", NARANJA))
    return pts


def fig_ej6():
    pts = puntos_roofline()
    techos_ = fig_roofline(pts)
    with open("resultados/ej6_roofline.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["punto", "intensidad", "gops"])
        for x, y, et, _ in pts:
            w.writerow([et, f"{x:.4f}", f"{y:.3f}"])
        w.writerow(["techo_cpu_bw_GBs", "", f"{techos_[0]:.2f}"])
        w.writerow(["techo_cpu_calc_GFLOPs", "", f"{techos_[1]:.2f}"])
        w.writerow(["techo_gpu_bw_GBs", "", f"{techos_[2]:.2f}"])
        w.writerow(["techo_gpu_calc_GFLOPs", "", f"{techos_[3]:.2f}"])


# ---------------------------------------------------------------- ejercicio 7
def fig_ej7():
    d = leer("ej7_comparacion")
    fig, axs = plt.subplots(1, 2, figsize=(10, 4.4), dpi=200)
    for ax, modo in zip(axs, ("0", "1")):
        estilo(ax, logx=True, logy=True)
        f = [r for r in d if r["modo"] == modo]
        N = [int(r["N"]) for r in f]
        for k, col, et in (("t_sec", TINTA_2, "secuencial"), ("t_omp", AZUL, "OpenMP"),
                           ("t_mpi", NARANJA, "MPI"), ("t_gpu_total", AQUA, "GPU (con transf.)"),
                           ("t_gpu_kernel", AQUA, "GPU (solo kernel)")):
            ax.plot(N, [float(r[k]) for r in f], "o--" if "kernel" in k else "o-", color=col,
                    ms=4, label=et, alpha=0.6 if "kernel" in k else 1)
        ax.set_xticks(N, [str(n) for n in N])
        ax.set_xlabel("N")
        ax.set_title(f"modo {modo}, {f[0]['pasos']} pasos", fontsize=11, color=TINTA)
    axs[0].set_ylabel("tiempo (s)")
    axs[0].legend(frameon=False, fontsize=8.5)
    guardar(fig, "fig11_comparacion")


def fig_reto():
    d = leer("reto_hibrido")
    fig, axs = plt.subplots(1, 2, figsize=(9, 4), dpi=200)
    for ax, modo in zip(axs, ("0", "1")):
        estilo(ax)
        f = [r for r in d if r["modo"] == modo]
        ax.bar(range(len(f)), [float(r["tmin"]) for r in f], color=MORADO)
        ax.set_xticks(range(len(f)), [f"{r['procesos']}×{r['hilos']}" for r in f])
        ax.set_xlabel("procesos × hilos")
        ax.set_title(f"modo {modo}", fontsize=11, color=TINTA)
    axs[0].set_ylabel("tiempo (s)")
    guardar(fig, "fig12_hibrido")


if __name__ == "__main__":
    import sys
    for nombre in sys.argv[1:] or ["ej1", "ej3", "ej4", "ej5", "ej6", "ej7", "reto"]:
        globals()["fig_" + nombre]()
