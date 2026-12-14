// TermoHPC II - techos medidos de la GPU (ejercicio 6).
//
//   ancho   -> kernel de copia b[i] = a[i] sobre 2 x 512 MB (8 bytes por
//              elemento: una lectura y una escritura). Es el mismo patron de
//              trafico que el Jacobi con los vecinos en cache.
//   calculo -> cada hebra hace 8 cadenas independientes de FMA en registros
//              (2 flop por FMA), sin tocar memoria hasta el final.
//   pcie    -> ancho de banda de subida y bajada con memoria paginable,
//              que es la que usa termo_cuda.
//
// Uso: ./techo_gpu

#include <stdio.h>
#include <stdlib.h>
#include <cuda_runtime.h>

#define CK(x) do { cudaError_t e = (x); if (e != cudaSuccess) { \
    fprintf(stderr, "CUDA %s linea %d\n", cudaGetErrorString(e), __LINE__); \
    exit(1); } } while (0)

__global__ void copia(float *__restrict__ b, const float *__restrict__ a, size_t n) {
    size_t i = (size_t)blockIdx.x * blockDim.x + threadIdx.x;
    if (i < n) {
        b[i] = a[i];
    }
}

// La misma copia con accesos de 16 bytes por hebra (menos instrucciones
// de memoria por byte): se queda la mejor de las dos.
__global__ void copia4(float4 *__restrict__ b, const float4 *__restrict__ a, size_t n4) {
    size_t i = (size_t)blockIdx.x * blockDim.x + threadIdx.x;
    if (i < n4) {
        b[i] = a[i];
    }
}

__global__ void fma_reg(float *out, int iter, float a, float b) {
    float x0 = threadIdx.x, x1 = x0 + 1, x2 = x0 + 2, x3 = x0 + 3;
    float x4 = x0 + 4, x5 = x0 + 5, x6 = x0 + 6, x7 = x0 + 7;
    for (int k = 0; k < iter; k++) {
        x0 = fmaf(x0, a, b); x1 = fmaf(x1, a, b); x2 = fmaf(x2, a, b);
        x3 = fmaf(x3, a, b); x4 = fmaf(x4, a, b); x5 = fmaf(x5, a, b);
        x6 = fmaf(x6, a, b); x7 = fmaf(x7, a, b);
    }
    out[blockIdx.x * blockDim.x + threadIdx.x] = x0 + x1 + x2 + x3 + x4 + x5 + x6 + x7;
}

static float medir(cudaEvent_t a, cudaEvent_t b) {
    float ms;
    CK(cudaEventSynchronize(b));
    CK(cudaEventElapsedTime(&ms, a, b));
    return ms;
}

int main(void) {
    cudaDeviceProp prop;
    CK(cudaGetDeviceProperties(&prop, 0));
    printf("# GPU: %s, %d SM, %.0f MHz, bus %d bits\n", prop.name,
           prop.multiProcessorCount, prop.clockRate / 1e3, prop.memoryBusWidth);
    cudaEvent_t e0, e1;
    CK(cudaEventCreate(&e0));
    CK(cudaEventCreate(&e1));

    size_t n = 128UL * 1024 * 1024;
    float *a, *b;
    CK(cudaMalloc(&a, n * 4));
    CK(cudaMalloc(&b, n * 4));
    CK(cudaMemset(a, 0, n * 4));
    // Calentamiento de ~0,5 s: desde el reposo la GPU tarda en subir los
    // relojes de la memoria, y una copia de 5 ms mediria el estado frio.
    for (int r = 0; r < 100; r++) {
        copia<<<(n + 255) / 256, 256>>>(b, a, n);
    }
    CK(cudaDeviceSynchronize());
    float mejor = 1e30f;
    for (int r = 0; r < 20; r++) {
        CK(cudaEventRecord(e0));
        copia<<<(n + 255) / 256, 256>>>(b, a, n);
        CK(cudaEventRecord(e1));
        float ms = medir(e0, e1);
        if (r > 0 && ms < mejor) mejor = ms;
    }
    float mejor4 = 1e30f;
    for (int r = 0; r < 20; r++) {
        CK(cudaEventRecord(e0));
        copia4<<<(n / 4 + 255) / 256, 256>>>((float4 *)b, (const float4 *)a, n / 4);
        CK(cudaEventRecord(e1));
        float ms = medir(e0, e1);
        if (r > 0 && ms < mejor4) mejor4 = ms;
    }
    printf("COPIA_ESCALAR GBs=%.2f\n", 8.0 * n / (mejor / 1e3) / 1e9);
    printf("COPIA_FLOAT4 GBs=%.2f\n", 8.0 * n / (mejor4 / 1e3) / 1e9);
    if (mejor4 < mejor) mejor = mejor4;
    printf("ANCHO_GPU GBs=%.2f\n", 8.0 * n / (mejor / 1e3) / 1e9);

    int bloques = prop.multiProcessorCount * 16, hebras = 256, iter = 100000;
    float *out;
    CK(cudaMalloc(&out, (size_t)bloques * hebras * 4));
    mejor = 1e30f;
    for (int r = 0; r < 6; r++) {
        CK(cudaEventRecord(e0));
        fma_reg<<<bloques, hebras>>>(out, iter, 0.999999f, 1e-6f);
        CK(cudaEventRecord(e1));
        float ms = medir(e0, e1);
        if (r > 0 && ms < mejor) mejor = ms;
    }
    double flops = 2.0 * 8 * (double)iter * bloques * hebras;
    printf("CALCULO_GPU GFLOPs=%.1f\n", flops / (mejor / 1e3) / 1e9);

    size_t m = 64UL * 1024 * 1024;           // 256 MB
    float *h = (float *)malloc(m * 4);
    for (size_t i = 0; i < m; i++) h[i] = 1;
    float sub = 1e30f, baj = 1e30f;
    for (int r = 0; r < 4; r++) {
        CK(cudaEventRecord(e0));
        CK(cudaMemcpy(a, h, m * 4, cudaMemcpyHostToDevice));
        CK(cudaEventRecord(e1));
        float ms = medir(e0, e1);
        if (ms < sub) sub = ms;
        CK(cudaEventRecord(e0));
        CK(cudaMemcpy(h, a, m * 4, cudaMemcpyDeviceToHost));
        CK(cudaEventRecord(e1));
        ms = medir(e0, e1);
        if (ms < baj) baj = ms;
    }
    printf("PCIE subida_GBs=%.2f bajada_GBs=%.2f\n", 4.0 * m / (sub / 1e3) / 1e9,
           4.0 * m / (baj / 1e3) / 1e9);
    return 0;
}
