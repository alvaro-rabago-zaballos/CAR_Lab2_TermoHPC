// TermoHPC II - Ejercicio 3: version MPI con descomposicion 1D por bandas.
//
// Cada proceso guarda sus filas propias mas dos filas fantasma (halo), una
// arriba y otra abajo, que se refrescan en cada iteracion con MPI_Sendrecv.
// El calculo de cada fila es la misma heat_fila() que usan la secuencial y
// OpenMP, asi que cualquier diferencia solo puede venir del reparto.
//
// Compilado con -fopenmp sale la version hibrida (reto): MPI entre procesos
// y OpenMP repartiendo las filas de la banda dentro de cada proceso.
//
// Uso: mpirun -np P ./termo_mpi N pasos modo [repeticiones] [solapa] [campo.bin]
//      solapa = 0 -> MPI_Sendrecv y luego calculo (por defecto)
//      solapa = 1 -> MPI_Irecv/MPI_Isend, calculo de las filas interiores
//                    mientras viajan los mensajes y despues las dos fronteras

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <mpi.h>
#include "heat.h"

#ifdef _OPENMP
#include <omp.h>
#endif

#ifdef USA_DOUBLE
#define MPI_REAL_T MPI_DOUBLE
#else
#define MPI_REAL_T MPI_FLOAT
#endif

// Reparto equilibrado: los primeros N % P procesos reciben una fila mas.
// Ningun proceso tiene mas de una fila de diferencia con otro.
static void reparto(int N, int P, int r, int *inicio, int *filas) {
    int base = N / P;
    int resto = N % P;
    *filas = base + (r < resto ? 1 : 0);
    *inicio = r * base + (r < resto ? r : resto);
}

// Actualiza las filas locales [l0, l1] (indices locales, 1 = primera propia)
// que sean interiores de la placa. Las filas globales 0 y N-1 son borde fijo.
static void calcular_filas(real *dst, const real *src, int N, int modo,
                           int inicio, int l0, int l1) {
#ifdef _OPENMP
    #pragma omp parallel for schedule(static)
#endif
    for (int l = l0; l <= l1; l++) {
        int gi = inicio + l - 1;
        if (gi == 0 || gi == N - 1) {
            continue;
        }
        size_t pos = (size_t)l * N;
        heat_fila(dst + pos, src + pos - N, src + pos, src + pos + N, N, modo);
    }
}

int main(int argc, char *argv[]) {
#ifdef _OPENMP
    int nivel;
    MPI_Init_thread(&argc, &argv, MPI_THREAD_FUNNELED, &nivel);
#else
    MPI_Init(&argc, &argv);
#endif
    int rank, P;
    MPI_Comm_rank(MPI_COMM_WORLD, &rank);
    MPI_Comm_size(MPI_COMM_WORLD, &P);

    if (argc < 4) {
        if (rank == 0) {
            printf("Uso: termo_mpi N pasos modo [repeticiones] [solapa] [campo.bin]\n");
        }
        MPI_Finalize();
        return 1;
    }
    int N = atoi(argv[1]);
    int pasos = atoi(argv[2]);
    int modo = atoi(argv[3]);
    int repeticiones = argc > 4 ? atoi(argv[4]) : 1;
    int solapa = argc > 5 ? atoi(argv[5]) : 0;
    const char *archivo = argc > 6 ? argv[6] : NULL;

    if (N < 3 || pasos < 1 || modo < 0 || modo > 1 || repeticiones < 1 ||
        P > N) {
        if (rank == 0) {
            fprintf(stderr, "Parametros incorrectos.\n");
        }
        MPI_Finalize();
        return 1;
    }

    int inicio, filas;
    reparto(N, P, rank, &inicio, &filas);

    // Vecinos: en los extremos MPI_PROC_NULL convierte el envio y la
    // recepcion en operaciones vacias, sin condicionales en el bucle.
    int arriba = rank > 0 ? rank - 1 : MPI_PROC_NULL;
    int abajo = rank < P - 1 ? rank + 1 : MPI_PROC_NULL;

    // filas propias + 2 filas fantasma
    size_t elementos = (size_t)(filas + 2) * N;
    real *u = malloc(elementos * sizeof(real));
    real *v = malloc(elementos * sizeof(real));
    if (u == NULL || v == NULL) {
        fprintf(stderr, "Error al reservar memoria en el proceso %d.\n", rank);
        MPI_Abort(MPI_COMM_WORLD, 1);
    }

    int hilos = 1;
#ifdef _OPENMP
    hilos = omp_get_max_threads();
#endif

    double mejor = 1e30, comm_media_mejor = 0.0, comm_max_mejor = 0.0;
    firma_t primera = {0, 0, 0};
    int estable = 1;

    for (int rep = 0; rep < repeticiones; rep++) {
        // Cada repeticion arranca de la condicion inicial: cada proceso
        // rellena sus filas globales (y las de sus halos) por su cuenta.
        for (int l = 0; l < filas + 2; l++) {
            int gi = inicio + l - 1;
            if (gi >= 0 && gi < N) {
                heat_init_fila(u + (size_t)l * N, N, gi);
                heat_init_fila(v + (size_t)l * N, N, gi);
            }
        }

        double t_comm = 0.0;
        MPI_Barrier(MPI_COMM_WORLD);
        double t0 = MPI_Wtime();

        for (int paso = 0; paso < pasos; paso++) {
            real *primera_fila = u + (size_t)1 * N;
            real *ultima_fila = u + (size_t)filas * N;
            real *halo_arriba = u;
            real *halo_abajo = u + (size_t)(filas + 1) * N;

            if (!solapa) {
                // Sendrecv empareja envio y recepcion en una sola llamada:
                // no puede interbloquearse aunque todos la llamen a la vez.
                double tc = MPI_Wtime();
                MPI_Sendrecv(primera_fila, N, MPI_REAL_T, arriba, 0,
                             halo_abajo, N, MPI_REAL_T, abajo, 0,
                             MPI_COMM_WORLD, MPI_STATUS_IGNORE);
                MPI_Sendrecv(ultima_fila, N, MPI_REAL_T, abajo, 1,
                             halo_arriba, N, MPI_REAL_T, arriba, 1,
                             MPI_COMM_WORLD, MPI_STATUS_IGNORE);
                t_comm += MPI_Wtime() - tc;
                calcular_filas(v, u, N, modo, inicio, 1, filas);
            } else {
                MPI_Request req[4];
                double tc = MPI_Wtime();
                MPI_Irecv(halo_arriba, N, MPI_REAL_T, arriba, 1, MPI_COMM_WORLD, &req[0]);
                MPI_Irecv(halo_abajo, N, MPI_REAL_T, abajo, 0, MPI_COMM_WORLD, &req[1]);
                MPI_Isend(primera_fila, N, MPI_REAL_T, arriba, 0, MPI_COMM_WORLD, &req[2]);
                MPI_Isend(ultima_fila, N, MPI_REAL_T, abajo, 1, MPI_COMM_WORLD, &req[3]);
                t_comm += MPI_Wtime() - tc;
                // Filas que no tocan el halo: se calculan mientras viajan.
                calcular_filas(v, u, N, modo, inicio, 2, filas - 1);
                tc = MPI_Wtime();
                MPI_Waitall(4, req, MPI_STATUSES_IGNORE);
                t_comm += MPI_Wtime() - tc;
                calcular_filas(v, u, N, modo, inicio, 1, 1);
                if (filas > 1) {
                    calcular_filas(v, u, N, modo, inicio, filas, filas);
                }
            }
            real *tmp = u;
            u = v;
            v = tmp;
        }

        double dt = MPI_Wtime() - t0, dt_max, comm_suma, comm_max;
        // El tiempo del conjunto es el del proceso mas lento.
        MPI_Allreduce(&dt, &dt_max, 1, MPI_DOUBLE, MPI_MAX, MPI_COMM_WORLD);
        MPI_Allreduce(&t_comm, &comm_suma, 1, MPI_DOUBLE, MPI_SUM, MPI_COMM_WORLD);
        MPI_Allreduce(&t_comm, &comm_max, 1, MPI_DOUBLE, MPI_MAX, MPI_COMM_WORLD);

        // Firma global: cada proceso firma SOLO sus filas propias (nunca los
        // halos), y las sumas se reducen en double.
        firma_t local = {0, 0, 0}, global = {0, 0, 0};
        firma_acumula(&local, u + N, (size_t)filas * N);
        MPI_Reduce(&local.suma, &global.suma, 1, MPI_DOUBLE, MPI_SUM, 0, MPI_COMM_WORLD);
        MPI_Reduce(&local.norma2, &global.norma2, 1, MPI_DOUBLE, MPI_SUM, 0, MPI_COMM_WORLD);
        MPI_Reduce(&local.maxabs, &global.maxabs, 1, MPI_DOUBLE, MPI_MAX, 0, MPI_COMM_WORLD);

        if (rank == 0) {
            firma_finaliza(&global);
            if (rep == 0) {
                primera = global;
            } else if (!firma_ok(global, primera, 0.0)) {
                estable = 0;
            }
            if (dt_max < mejor) {
                mejor = dt_max;
                comm_media_mejor = comm_suma / P;
                comm_max_mejor = comm_max;
            }
            printf("Rep=%d Tiempo=%.9f Comm_media=%.9f Comm_max=%.9f "
                   "Suma=%.17g Norma2=%.17g Maxabs=%.9g\n", rep + 1, dt_max,
                   comm_suma / P, comm_max, global.suma, global.norma2,
                   global.maxabs);
            fflush(stdout);
        }
    }

    if (rank == 0) {
        printf("RESULTADO P=%d Hilos=%d N=%d Pasos=%d Modo=%d Solapa=%d "
               "Tmin=%.9f Comm=%.9f CommMax=%.9f Frac=%.4f "
               "Suma=%.17g Norma2=%.17g Maxabs=%.9g Repetible=%s\n",
               P, hilos, N, pasos, modo, solapa, mejor, comm_media_mejor,
               comm_max_mejor, comm_media_mejor / mejor, primera.suma,
               primera.norma2, primera.maxabs, estable ? "OK" : "FALLO");
    }

    // Campo completo en el proceso 0 para compararlo casilla a casilla.
    if (archivo != NULL) {
        int *cuentas = NULL, *desplaz = NULL;
        real *campo = NULL;
        if (rank == 0) {
            cuentas = malloc(P * sizeof(int));
            desplaz = malloc(P * sizeof(int));
            campo = malloc((size_t)N * N * sizeof(real));
            for (int r = 0; r < P; r++) {
                int ini, f;
                reparto(N, P, r, &ini, &f);
                cuentas[r] = f * N;
                desplaz[r] = ini * N;
            }
        }
        MPI_Gatherv(u + N, filas * N, MPI_REAL_T, campo, cuentas, desplaz,
                    MPI_REAL_T, 0, MPI_COMM_WORLD);
        if (rank == 0) {
            FILE *f = fopen(archivo, "wb");
            if (f != NULL) {
                fwrite(campo, sizeof(real), (size_t)N * N, f);
                fclose(f);
                printf("Campo guardado en %s\n", archivo);
            }
            free(cuentas);
            free(desplaz);
            free(campo);
        }
    }

    free(u);
    free(v);
    MPI_Finalize();
    return 0;
}
