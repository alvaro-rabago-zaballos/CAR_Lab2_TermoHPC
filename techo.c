// TermoHPC II - techos medidos de la CPU (ejercicios 5 y 6).
//
//   calculo -> techo de calculo en float: cada hilo hace la misma cadena de
//              FMA sobre registros, sin tocar memoria ni sincronizar. Son 64
//              cadenas independientes que GCC vectoriza con AVX2 (8 floats
//              por registro), asi que mide la potencia pico real por nucleo.
//              Techo de speedup = p * T1 / Tp; GFLOP/s = 2 flop por FMA.
//   ancho   -> ancho de banda con el triad de STREAM en float,
//              a[i] = b[i] + f*c[i], sobre vectores de 256 MB cada uno.
//
// Uso: OMP_PROC_BIND=false ./techo calculo | ancho

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <omp.h>

static const int HILOS[] = {1, 2, 4, 6, 8, 10, 12, 16, 20, 24};
#define NH ((int)(sizeof(HILOS) / sizeof(HILOS[0])))
#define REPS 5
#define CADENAS 64

static double trabajo(long iter, float semilla) {
    float x[CADENAS];
    for (int j = 0; j < CADENAS; j++) {
        x[j] = semilla + j * 1e-3f;
    }
    // a y b no se conocen en compilacion: el bucle no se puede plegar.
    volatile float va = 0.999999f, vb = 1e-6f;
    float a = va, b = vb;
    for (long k = 0; k < iter; k++) {
        for (int j = 0; j < CADENAS; j++) {
            x[j] = x[j] * a + b;
        }
    }
    double s = 0;
    for (int j = 0; j < CADENAS; j++) {
        s += x[j];
    }
    return s;
}

static void modo_calculo(void) {
    long iter = 20000000L;
    double t1 = 0, sumidero = 0;
    double flops = 2.0 * CADENAS * (double)iter;      // por hilo
    printf("# TECHO DE CALCULO float: %d cadenas FMA x %ld iteraciones por hilo, "
           "minimo de %d\n", CADENAS, iter, REPS);
    printf("hilos,tiempo_s,techo_speedup,gflops\n");
    for (int h = 0; h < NH; h++) {
        int p = HILOS[h];
        omp_set_num_threads(p);
        double mejor = 1e30;
        for (int r = 0; r < REPS; r++) {
            double s = 0;
            double t0 = omp_get_wtime();
            #pragma omp parallel reduction(+ : s)
            s += trabajo(iter, 1.0f + omp_get_thread_num() * 1e-6f);
            double t = omp_get_wtime() - t0;
            if (t < mejor) {
                mejor = t;
            }
            sumidero += s;
        }
        if (p == 1) {
            t1 = mejor;
        }
        printf("%d,%.6f,%.3f,%.2f\n", p, mejor, p * t1 / mejor, p * flops / mejor / 1e9);
        fflush(stdout);
    }
    printf("# comprobacion (ignorar): %g\n", sumidero);
}

static void modo_ancho(void) {
    size_t n = 64UL * 1024 * 1024;                    // 256 MB por vector
    float *a = malloc(n * sizeof(float));
    float *b = malloc(n * sizeof(float));
    float *c = malloc(n * sizeof(float));
    if (!a || !b || !c) {
        fprintf(stderr, "sin memoria\n");
        exit(1);
    }
    #pragma omp parallel for
    for (size_t i = 0; i < n; i++) {
        a[i] = 0;
        b[i] = 1;
        c[i] = 2;
    }
    volatile float vf = 3.0f;
    float f = vf;
    printf("# TECHO DE ANCHO DE BANDA: triad float, 3 vectores de %zu MB, "
           "12 bytes por elemento (sin contar la lectura previa de a)\n",
           n * sizeof(float) >> 20);
    printf("hilos,tiempo_s,GBs\n");
    for (int h = 0; h < NH; h++) {
        int p = HILOS[h];
        if (p > 16) {
            break;
        }
        omp_set_num_threads(p);
        double mejor = 1e30;
        for (int r = 0; r < REPS; r++) {
            double t0 = omp_get_wtime();
            #pragma omp parallel for schedule(static)
            for (size_t i = 0; i < n; i++) {
                a[i] = b[i] + f * c[i];
            }
            double t = omp_get_wtime() - t0;
            if (t < mejor) {
                mejor = t;
            }
        }
        printf("%d,%.6f,%.2f\n", p, mejor, 12.0 * n / mejor / 1e9);
        fflush(stdout);
    }
    printf("# comprobacion (ignorar): %g\n", (double)a[n / 2]);
    free(a);
    free(b);
    free(c);
}

int main(int argc, char *argv[]) {
    omp_set_dynamic(0);
    if (argc == 2 && strcmp(argv[1], "calculo") == 0) {
        modo_calculo();
    } else if (argc == 2 && strcmp(argv[1], "ancho") == 0) {
        modo_ancho();
    } else {
        printf("Uso: techo calculo | ancho\n");
        return 1;
    }
    return 0;
}
