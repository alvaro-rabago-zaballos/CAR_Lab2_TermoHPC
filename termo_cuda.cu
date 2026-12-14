// TermoHPC II - Ejercicio 4: version CUDA.
//
// Una hebra por casilla. Las T iteraciones se hacen enteras en la GPU
// intercambiando punteros entre lanzamientos; la malla solo sube una vez
// y baja una vez. Se cronometran por separado con eventos de CUDA:
// subida, calculo (los T lanzamientos) y bajada.
//
// Exponencial del modo 1:
//   por defecto      __expf  (la rapida del hardware, unidad SFU)
//   -DEXP_PRECISA    expf    (la de la biblioteca de CUDA, error <= 2 ulp)
//
// Uso: termo_cuda N pasos modo [repeticiones] [bx] [by] [campo.bin]
//      termo_cuda lanzamiento     (coste de lanzar un kernel vacio)

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <cuda_runtime.h>
#include "heat.h"

#define CUDA_CHECK(llamada)                                                   \
    do {                                                                      \
        cudaError_t e_ = (llamada);                                           \
        if (e_ != cudaSuccess) {                                              \
            fprintf(stderr, "CUDA: %s en %s:%d (%s)\n",                       \
                    cudaGetErrorString(e_), __FILE__, __LINE__, #llamada);    \
            exit(1);                                                          \
        }                                                                     \
    } while (0)

__device__ __forceinline__ real k_dev(real t) {
#ifdef USA_DOUBLE
    return exp(-ARR_BETA * (t - T_AMBIENTE));
#elif defined(EXP_PRECISA)
    return expf(-ARR_BETA * (t - T_AMBIENTE));
#else
    return __expf(-ARR_BETA * (t - T_AMBIENTE));
#endif
}

// Misma expresion que heat_fila(): mismo orden de sumas.
__global__ void jacobi(real *__restrict__ dst, const real *__restrict__ src,
                       int N, int modo) {
    int j = blockIdx.x * blockDim.x + threadIdx.x;   // columna: contigua
    int i = blockIdx.y * blockDim.y + threadIdx.y;   // fila
    if (i < 1 || i > N - 2 || j < 1 || j > N - 2) {
        return;                                      // borde o fuera
    }
    size_t pos = (size_t)i * N + j;
    real arriba = src[pos - N];
    real abajo = src[pos + N];
    real izquierda = src[pos - 1];
    real derecha = src[pos + 1];
    if (modo == 0) {
        dst[pos] = (arriba + abajo + izquierda + derecha) / (real)4;
    } else {
        real ka = k_dev(arriba);
        real kb = k_dev(abajo);
        real ki = k_dev(izquierda);
        real kd = k_dev(derecha);
        dst[pos] = (ka * arriba + kb * abajo + ki * izquierda + kd * derecha) /
                   (ka + kb + ki + kd);
    }
}

__global__ void vacio(void) {}

static void coste_lanzamiento(void) {
    cudaEvent_t a, b;
    CUDA_CHECK(cudaEventCreate(&a));
    CUDA_CHECK(cudaEventCreate(&b));
    for (int k = 0; k < 100; k++) {
        vacio<<<1, 1>>>();                       // calentamiento
    }
    CUDA_CHECK(cudaDeviceSynchronize());
    const int veces = 10000;
    float mejor = 1e30f;
    for (int r = 0; r < 5; r++) {
        CUDA_CHECK(cudaEventRecord(a));
        for (int k = 0; k < veces; k++) {
            vacio<<<1, 1>>>();
        }
        CUDA_CHECK(cudaGetLastError());
        CUDA_CHECK(cudaEventRecord(b));
        CUDA_CHECK(cudaEventSynchronize(b));
        float ms;
        CUDA_CHECK(cudaEventElapsedTime(&ms, a, b));
        if (ms < mejor) {
            mejor = ms;
        }
    }
    printf("LANZAMIENTO kernel_vacio_us=%.3f\n", mejor * 1000.0f / veces);
}

int main(int argc, char *argv[]) {
    if (argc == 2 && strcmp(argv[1], "lanzamiento") == 0) {
        coste_lanzamiento();
        return 0;
    }
    if (argc < 4) {
        printf("Uso: termo_cuda N pasos modo [repeticiones] [bx] [by] [campo.bin]\n");
        printf("     termo_cuda lanzamiento\n");
        return 1;
    }
    int N = atoi(argv[1]);
    int pasos = atoi(argv[2]);
    int modo = atoi(argv[3]);
    int repeticiones = argc > 4 ? atoi(argv[4]) : 1;
    int bx = argc > 5 ? atoi(argv[5]) : 32;
    int by = argc > 6 ? atoi(argv[6]) : 8;
    const char *archivo = argc > 7 ? argv[7] : NULL;
    if (N < 3 || pasos < 1 || modo < 0 || modo > 1 || repeticiones < 1 ||
        bx < 1 || by < 1 || bx * by > 1024) {
        fprintf(stderr, "Parametros incorrectos.\n");
        return 1;
    }

    size_t n = (size_t)N * N;
    size_t bytes = n * sizeof(real);
    // Dos arrays en el anfitrion: la condicion inicial, que NUNCA se
    // sobrescribe, y el resultado. Asi cada repeticion arranca de cero.
    real *h_ini = (real *)malloc(bytes);
    real *h_res = (real *)malloc(bytes);
    if (h_ini == NULL || h_res == NULL) {
        fprintf(stderr, "Error al reservar memoria.\n");
        return 1;
    }
    for (int i = 0; i < N; i++) {
        heat_init_fila(h_ini + (size_t)i * N, N, i);
    }

    real *d_u, *d_v;
    CUDA_CHECK(cudaMalloc(&d_u, bytes));
    CUDA_CHECK(cudaMalloc(&d_v, bytes));
    cudaEvent_t e0, e1, e2, e3;
    CUDA_CHECK(cudaEventCreate(&e0));
    CUDA_CHECK(cudaEventCreate(&e1));
    CUDA_CHECK(cudaEventCreate(&e2));
    CUDA_CHECK(cudaEventCreate(&e3));

    dim3 bloque(bx, by);
    dim3 rejilla((N + bx - 1) / bx, (N + by - 1) / by);

    // Calentamiento: crea el contexto y carga el kernel fuera del cronometro.
    jacobi<<<rejilla, bloque>>>(d_v, d_u, N, modo);
    CUDA_CHECK(cudaGetLastError());
    CUDA_CHECK(cudaDeviceSynchronize());

    float m_sub = 0, m_cal = 0, m_baj = 0, m_tot = 1e30f;
    firma_t primera = {0, 0, 0};
    int estable = 1;

    for (int rep = 0; rep < repeticiones; rep++) {
        CUDA_CHECK(cudaEventRecord(e0));
        // Subida: la condicion inicial a las dos mallas (los bordes de la
        // nueva tambien tienen que estar a su valor fijo).
        CUDA_CHECK(cudaMemcpy(d_u, h_ini, bytes, cudaMemcpyHostToDevice));
        CUDA_CHECK(cudaMemcpy(d_v, d_u, bytes, cudaMemcpyDeviceToDevice));
        CUDA_CHECK(cudaEventRecord(e1));

        real *a = d_u, *b = d_v;
        for (int p = 0; p < pasos; p++) {
            jacobi<<<rejilla, bloque>>>(b, a, N, modo);
            real *t = a;
            a = b;
            b = t;
        }
        CUDA_CHECK(cudaGetLastError());
        CUDA_CHECK(cudaEventRecord(e2));

        CUDA_CHECK(cudaMemcpy(h_res, a, bytes, cudaMemcpyDeviceToHost));
        CUDA_CHECK(cudaEventRecord(e3));
        CUDA_CHECK(cudaEventSynchronize(e3));

        float sub, cal, baj;
        CUDA_CHECK(cudaEventElapsedTime(&sub, e0, e1));
        CUDA_CHECK(cudaEventElapsedTime(&cal, e1, e2));
        CUDA_CHECK(cudaEventElapsedTime(&baj, e2, e3));

        firma_t f = {0, 0, 0};
        firma_acumula(&f, h_res, n);
        firma_finaliza(&f);
        if (rep == 0) {
            primera = f;
        } else if (!firma_ok(f, primera, 0.0)) {
            estable = 0;
        }
        printf("Rep=%d Subida_ms=%.4f Calculo_ms=%.4f Bajada_ms=%.4f "
               "Suma=%.17g Norma2=%.17g Maxabs=%.9g\n", rep + 1, sub, cal,
               baj, f.suma, f.norma2, f.maxabs);
        if (sub + cal + baj < m_tot) {
            m_tot = sub + cal + baj;
            m_sub = sub;
            m_cal = cal;
            m_baj = baj;
        }
    }

#if defined(USA_DOUBLE)
    const char *expo = "exp(double)";
#elif defined(EXP_PRECISA)
    const char *expo = "expf";
#else
    const char *expo = "__expf";
#endif
    printf("RESULTADO N=%d Pasos=%d Modo=%d Bloque=%dx%d Exp=%s "
           "Subida=%.6f Calculo=%.6f Bajada=%.6f Total=%.6f FracTransf=%.4f "
           "Suma=%.17g Norma2=%.17g Maxabs=%.9g Repetible=%s\n",
           N, pasos, modo, bx, by, expo, m_sub / 1e3, m_cal / 1e3,
           m_baj / 1e3, m_tot / 1e3, (m_sub + m_baj) / m_tot, primera.suma,
           primera.norma2, primera.maxabs, estable ? "OK" : "FALLO");

    if (archivo != NULL) {
        FILE *f = fopen(archivo, "wb");
        if (f != NULL) {
            fwrite(h_res, sizeof(real), n, f);
            fclose(f);
            printf("Campo guardado en %s\n", archivo);
        }
    }

    CUDA_CHECK(cudaFree(d_u));
    CUDA_CHECK(cudaFree(d_v));
    free(h_ini);
    free(h_res);
    return estable ? 0 : 1;
}
