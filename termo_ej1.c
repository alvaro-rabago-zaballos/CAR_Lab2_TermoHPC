
#define _POSIX_C_SOURCE 200809L

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
#include <limits.h>
#include <errno.h>
#include "heat.h"

// Reloj de pared segun la plataforma y la version.
#ifdef _OPENMP
#include <omp.h>
static double reloj(void) {
    return omp_get_wtime();
}
#elif defined(_WIN32)
#include <windows.h>
static double reloj(void) {
    static LARGE_INTEGER frecuencia;
    LARGE_INTEGER contador;

    if (frecuencia.QuadPart == 0) {
        QueryPerformanceFrequency(&frecuencia);
    }
    QueryPerformanceCounter(&contador);
    return (double)contador.QuadPart / (double)frecuencia.QuadPart;
}
#else
#include <time.h>
static double reloj(void) {
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    return (double)t.tv_sec + (double)t.tv_nsec * 1e-9;
}
#endif

// Inicializa la malla completa.
void inicializar(real *malla, int N) {
    for (int i = 0; i < N; i++) {
        heat_init_fila(malla + (size_t)i * N, N, i);
    }
}

// Calcula un paso de Jacobi.
void paso_jacobi(const real *actual, real *nueva, int N, int modo) {
#ifdef _OPENMP
    #pragma omp parallel for schedule(static)
#endif
    for (int i = 1; i < N - 1; i++) {
        size_t pos = (size_t)i * N;
        heat_fila(nueva + pos, actual + pos - N,
                  actual + pos, actual + pos + N, N, modo);
    }
}

// Comprueba los bordes fijos y el rango de temperaturas.
int comprobar_campo(const real *malla, int N) {
    for (int i = 0; i < N; i++) {
        for (int j = 0; j < N; j++) {
            double temperatura = malla[(size_t)i * N + j];

            if (!isfinite(temperatura)) {
                return 0;
            }
            if (i == 0) {
                if (temperatura != T_CALIENTE) {
                    return 0;
                }
            } else if (i == N - 1 || j == 0 || j == N - 1) {
                if (temperatura != T_AMBIENTE) {
                    return 0;
                }
            } else if (temperatura < T_AMBIENTE - TOL_CAMPO ||
                       temperatura > T_CALIENTE + TOL_CAMPO) {
                return 0;
            }
        }
    }
    return 1;
}

// Guarda el campo final en formato binario, por filas.
int guardar_campo(const real *malla, size_t n, const char *nombre) {
    FILE *fichero = fopen(nombre, "wb");
    if (fichero == NULL) {
        return 0;
    }
    size_t escritos = fwrite(malla, sizeof(real), n, fichero);
    int cierre = fclose(fichero);
    return escritos == n && cierre == 0;
}

// Muestra el campo del caso trivial.
void mostrar_malla(const real *malla, int N) {
    for (int i = 0; i < N; i++) {
        for (int j = 0; j < N; j++) {
            printf("%11.6f", (double)malla[(size_t)i * N + j]);
        }
        printf("\n");
    }
    printf("u[0][3]=%.9g u[1][3]=%.9g u[2][3]=%.9g\n",
           (double)malla[3], (double)malla[N + 3],
           (double)malla[2 * N + 3]);
}

// Ejecuta la simulacion, mide el tiempo y verifica la firma.
int ejecutar_simulacion(int N, int pasos, int modo, int repeticiones,
                        const char *archivo) {
    if (N < 3 || pasos < 1 || modo < 0 || modo > 1 || repeticiones < 1 ||
        (size_t)N > SIZE_MAX / sizeof(real) / (size_t)N) {
        fprintf(stderr, "Parametros incorrectos.\n");
        return 1;
    }

    size_t elementos = (size_t)N * N;
    real *actual = malloc(elementos * sizeof(real));
    real *nueva = malloc(elementos * sizeof(real));

    if (actual == NULL || nueva == NULL) {
        fprintf(stderr, "Error al reservar memoria.\n");
        free(actual);
        free(nueva);
        return 1;
    }

    double minimo = 0.0;
    firma_t primera = {0, 0, 0};
    int correcto = 1;
    int hilos = 1;
#ifdef _OPENMP
    #pragma omp parallel
    {
        #pragma omp single
        hilos = omp_get_num_threads();
    }
#endif
    printf("\nN=%d Pasos=%d Modo=%d Hilos=%d Repeticiones=%d\n",
           N, pasos, modo, hilos, repeticiones);

    for (int r = 0; r < repeticiones; r++) {
        inicializar(actual, N);
        inicializar(nueva, N);

        double inicio = reloj();
        for (int paso = 0; paso < pasos; paso++) {
            paso_jacobi(actual, nueva, N, modo);

            real *temporal = actual;
            actual = nueva;
            nueva = temporal;
        }
        double tiempo = reloj() - inicio;

        if (r == 0 || tiempo < minimo) {
            minimo = tiempo;
        }

        // La firma y las comprobaciones quedan fuera del cronometro.
        firma_t firma = {0, 0, 0};
        firma_acumula(&firma, actual, elementos);
        firma_finaliza(&firma);

        if (r == 0) {
            primera = firma;
        }
        int bien = comprobar_campo(actual, N) && firma_ok(firma, primera, 0.0);
        if (!bien) {
            correcto = 0;
        }
        printf("Rep=%d Tiempo=%.9f Suma=%.17g Norma2=%.17g "
               "Maxabs=%.9g Verificacion=%s\n", r + 1, tiempo,
               firma.suma, firma.norma2, firma.maxabs, bien ? "OK" : "FALLO");
        fflush(stdout);
    }

    printf("Tiempo minimo: %.9f s\n", minimo);
    if (N == 8) {
        mostrar_malla(actual, N);
    }
    if (archivo != NULL && correcto) {
        if (!guardar_campo(actual, elementos, archivo)) {
            fprintf(stderr, "Error al guardar el campo.\n");
            correcto = 0;
        } else {
            printf("Campo guardado en %s\n", archivo);
        }
    }

    free(actual);
    free(nueva);
    return correcto ? 0 : 1;
}

// Lee un valor de un campo en float o double.
int leer_valor(FILE *fichero, int doble, double *valor) {
    if (doble) {
        return fread(valor, sizeof(double), 1, fichero) == 1;
    }
    float dato;
    if (fread(&dato, sizeof(float), 1, fichero) != 1) {
        return 0;
    }
    *valor = dato;
    return 1;
}

// Compara dos campos y sus firmas numericas.
int comparar_campos(int N, const char *referencia, int doble_ref,
                    const char *candidato, int doble_cand,
                    double tol_campo, double tol_firma) {
    if (N < 3 || (size_t)N > SIZE_MAX / sizeof(double) / (size_t)N) {
        return 1;
    }
    FILE *ref = fopen(referencia, "rb");
    FILE *cand = fopen(candidato, "rb");
    if (ref == NULL || cand == NULL) {
        if (ref != NULL) {
            fclose(ref);
        }
        if (cand != NULL) {
            fclose(cand);
        }
        fprintf(stderr, "Error al abrir los campos.\n");
        return 1;
    }

    firma_t firma_ref = {0, 0, 0};
    firma_t firma_cand = {0, 0, 0};
    double diferencia_max = 0.0;
    size_t distintos = 0;
    size_t elementos = (size_t)N * N;
    int correcto = 1;

    for (size_t i = 0; i < elementos; i++) {
        double a, b;
        if (!leer_valor(ref, doble_ref, &a) ||
            !leer_valor(cand, doble_cand, &b) ||
            !isfinite(a) || !isfinite(b)) {
            correcto = 0;
            break;
        }
        double diferencia = fabs(a - b);
        if (diferencia > diferencia_max) {
            diferencia_max = diferencia;
        }
        if (diferencia != 0.0) {
            distintos++;
        }
        firma_valor(&firma_ref, a);
        firma_valor(&firma_cand, b);
    }

    if (fgetc(ref) != EOF || fgetc(cand) != EOF || ferror(ref) || ferror(cand)) {
        correcto = 0;
    }
    fclose(ref);
    fclose(cand);
    if (!correcto) {
        fprintf(stderr, "Campos incorrectos o incompletos.\n");
        return 1;
    }

    firma_finaliza(&firma_ref);
    firma_finaliza(&firma_cand);
    printf("Error relativo suma: %.9e\n", error_relativo(firma_cand.suma, firma_ref.suma));
    printf("Error relativo norma2: %.9e\n", error_relativo(firma_cand.norma2, firma_ref.norma2));
    printf("Error relativo maxabs: %.9e\n", error_relativo(firma_cand.maxabs, firma_ref.maxabs));
    printf("Diferencia maxima: %.9e\n", diferencia_max);
    printf("Casillas distintas: %zu de %zu\n", distintos, elementos);
    printf("TolCampo=%.9g TolFirma=%.9g\n", tol_campo, tol_firma);

    correcto = diferencia_max <= tol_campo && firma_ok(firma_cand, firma_ref, tol_firma);
    printf("Verificacion: %s\n", correcto ? "OK" : "FALLO");
    return correcto ? 0 : 1;
}

// Barridos de medida del ejercicio 1.
int medir(void) {
    const int repeticiones = 4;
#ifdef _OPENMP
    omp_set_num_threads(1);
    printf("\nOpenMP con un hilo\n");
    if (ejecutar_simulacion(2048, 200, 0, repeticiones, NULL)) {
        return 1;
    }
    return ejecutar_simulacion(1024, 50, 1, repeticiones, NULL);
#else
    int tamanos[] = {2048, 4096, 8192};
    printf("\nComparacion de precisiones: 300 pasos, modo 0\n");
    printf("Prediccion double/float: aproximadamente 2 si domina memoria.\n");
    for (int i = 0; i < 3; i++) {
        if (ejecutar_simulacion(tamanos[i], 300, 0, repeticiones, NULL)) {
            return 1;
        }
    }
#ifndef USA_DOUBLE
    int base[] = {1024, 2048, 4096, 8192};
    printf("\nTiempos secuenciales de partida\n");
    for (int i = 0; i < 4; i++) {
        if (ejecutar_simulacion(base[i], 200, 0, repeticiones, NULL)) {
            return 1;
        }
    }
    return ejecutar_simulacion(1024, 50, 1, repeticiones, NULL);
#else
    return 0;
#endif
#endif
}

// Validacion de los argumentos de entrada.
int entero(const char *texto, int *valor) {
    char *fin;
    errno = 0;
    long numero = strtol(texto, &fin, 10);
    if (errno || fin == texto || *fin || numero < 0 || numero > INT_MAX) {
        return 0;
    }
    *valor = (int)numero;
    return 1;
}

int tolerancia(const char *texto, double *valor) {
    char *fin;
    *valor = strtod(texto, &fin);
    return fin != texto && !*fin && isfinite(*valor) && *valor >= 0;
}

int tipo(const char *texto) {
    if (strcmp(texto, "float") == 0) {
        return 0;
    }
    if (strcmp(texto, "double") == 0) {
        return 1;
    }
    return -1;
}

int main(int argc, char *argv[]) {
#ifdef USA_DOUBLE
    printf("Precision: double\n");
#else
    printf("Precision: float\n");
#endif
#ifdef _OPENMP
    omp_set_dynamic(0);
    printf("OpenMP. Resolucion reloj: %.9g s\n", omp_get_wtick());
#else
    printf("Version: secuencial\n");
#endif

    if (argc == 2 && strcmp(argv[1], "medir") == 0) {
        return medir();
    }

    int N, pasos, modo;
    int repeticiones = 1;
    if (argc >= 7 && argc <= 9 && strcmp(argv[1], "comparar") == 0) {
        int doble_ref = tipo(argv[4]);
        int doble_cand = tipo(argv[6]);
        double tol_campo = TOL_CAMPO;
        double tol_firma = TOL_FIRMA;
        if (!entero(argv[2], &N) || doble_ref < 0 || doble_cand < 0 ||
            (argc >= 8 && !tolerancia(argv[7], &tol_campo)) ||
            (argc == 9 && !tolerancia(argv[8], &tol_firma))) {
            fprintf(stderr, "Parametros de comparacion incorrectos.\n");
            return 1;
        }
        return comparar_campos(N, argv[3], doble_ref, argv[5], doble_cand,
                               tol_campo, tol_firma);
    }

    if (argc >= 4 && argc <= 6 && entero(argv[1], &N) &&
        entero(argv[2], &pasos) && entero(argv[3], &modo) &&
        (argc < 5 || entero(argv[4], &repeticiones))) {
        const char *archivo = argc == 6 ? argv[5] : NULL;
        return ejecutar_simulacion(N, pasos, modo, repeticiones, archivo);
    }

    printf("Uso: termo N pasos modo [repeticiones] [campo.bin]\n");
    printf("     termo medir\n");
    printf("     termo comparar N ref.bin float|double cand.bin float|double "
           "[tol_campo] [tol_firma]\n");
    return 1;
}
