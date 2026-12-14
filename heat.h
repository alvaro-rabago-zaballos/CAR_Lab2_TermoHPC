
#ifndef HEAT_H
#define HEAT_H

#include <stddef.h>
#include <math.h>

#ifdef USA_DOUBLE
typedef double real;
#else
typedef float real;
#endif

#define T_CALIENTE ((real)100.0)
#define T_AMBIENTE ((real)20.0)
#define ARR_BETA ((real)0.004)
#define TOL_CAMPO 1e-3
#define TOL_FIRMA 1e-5

// Inicializa una fila segun su posicion global.
static inline void heat_init_fila(real *fila, int N, int gi) {
    for (int j = 0; j < N; j++) {
        fila[j] = gi == 0 ? T_CALIENTE : T_AMBIENTE;
    }
}

// Calcula la conductividad en la precision seleccionada.
static inline real conductividad(real temperatura) {
#ifdef USA_DOUBLE
    return exp(-ARR_BETA * (temperatura - T_AMBIENTE));
#else
    return expf(-ARR_BETA * (temperatura - T_AMBIENTE));
#endif
}

// Actualiza las casillas interiores de una fila.
static inline void heat_fila(real *dst, const real *arr,
                             const real *cen, const real *aba,
                             int N, int modo) {
    if (modo == 0) {
        for (int j = 1; j < N - 1; j++) {
            dst[j] = (arr[j] + aba[j] +
                      cen[j - 1] + cen[j + 1]) / (real)4;
        }
    } else {
        for (int j = 1; j < N - 1; j++) {
            real arriba = arr[j];
            real abajo = aba[j];
            real izquierda = cen[j - 1];
            real derecha = cen[j + 1];

            real ka = conductividad(arriba);
            real kb = conductividad(abajo);
            real ki = conductividad(izquierda);
            real kd = conductividad(derecha);

            dst[j] = (ka * arriba + kb * abajo +
                      ki * izquierda + kd * derecha) /
                     (ka + kb + ki + kd);
        }
    }
}

// Las tres componentes de la firma se acumulan en double.
typedef struct {
    double suma;
    double norma2;
    double maxabs;
} firma_t;

static inline void firma_valor(firma_t *f, double valor) {
    f->suma += valor;
    f->norma2 += valor * valor;

    if (fabs(valor) > f->maxabs) {
        f->maxabs = fabs(valor);
    }
}

static inline void firma_acumula(firma_t *f, const real *u, size_t n) {
    for (size_t i = 0; i < n; i++) {
        firma_valor(f, (double)u[i]);
    }
}

// Se aplica la raiz despues de acumular todos los cuadrados.
static inline void firma_finaliza(firma_t *f) {
    f->norma2 = sqrt(f->norma2);
}

static inline double error_relativo(double valor, double referencia) {
    if (!isfinite(valor) || !isfinite(referencia)) {
        return INFINITY;
    }
    if (referencia == 0.0) {
        return valor == 0.0 ? 0.0 : INFINITY;
    }
    return fabs(valor - referencia) / fabs(referencia);
}

static inline int firma_ok(firma_t a, firma_t b, double tol) {
    return isfinite(tol) && tol >= 0.0 &&
           error_relativo(a.suma, b.suma) <= tol &&
           error_relativo(a.norma2, b.norma2) <= tol &&
           error_relativo(a.maxabs, b.maxabs) <= tol;
}

#endif
