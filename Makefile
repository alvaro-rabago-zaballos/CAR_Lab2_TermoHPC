# TermoHPC II - ordenes de compilacion de todas las versiones.
# Todas las medidas se hacen en WSL2 (Ubuntu 24.04) sobre el mismo portatil.
#
#   make            compila todo lo que haya disponible
#   make cpu        solo secuencial, OpenMP y techos de CPU
#   make mpi        version MPI (y la hibrida MPI + OpenMP)
#   make cuda       version CUDA y techos de GPU

CC      = gcc
MPICC   = mpicc
NVCC    = nvcc
CFLAGS  = -O3 -march=native -std=c11 -Wall -Wextra
NVFLAGS = -O3 -arch=sm_89
LDLIBS  = -lm

CPU  = termo_sec termo_sec_d termo_sec_vexp termo_omp techo
MPI  = termo_mpi termo_mpi_d termo_hib
CUDA = termo_cuda termo_cuda_precisa termo_cuda_nofma termo_cuda_d techo_gpu

.PHONY: all cpu mpi cuda clean
all: cpu mpi cuda
cpu: $(CPU)
mpi: $(MPI)
cuda: $(CUDA)

# Referencia secuencial en float (la que se usa para verificar) y en double.
termo_sec: termo_ej1.c heat.h
	$(CC) $(CFLAGS) $< -o $@ $(LDLIBS)
termo_sec_d: termo_ej1.c heat.h
	$(CC) $(CFLAGS) -DUSA_DOUBLE $< -o $@ $(LDLIBS)

# Variante solo para el ejercicio 7: con -ffast-math GCC llama a la exponencial
# vectorizada de glibc (libmvec). No se usa como referencia.
termo_sec_vexp: termo_ej1.c heat.h
	$(CC) $(CFLAGS) -ffast-math $< -o $@ $(LDLIBS)

# OpenMP: el mismo fuente con -fopenmp.
termo_omp: termo_ej1.c heat.h
	$(CC) $(CFLAGS) -fopenmp $< -o $@ $(LDLIBS)

# MPI: mismas opciones que la secuencial. La hibrida sale del mismo fuente.
termo_mpi: termo_mpi.c heat.h
	$(MPICC) $(CFLAGS) $< -o $@ $(LDLIBS)
termo_mpi_d: termo_mpi.c heat.h
	$(MPICC) $(CFLAGS) -DUSA_DOUBLE $< -o $@ $(LDLIBS)
termo_hib: termo_mpi.c heat.h
	$(MPICC) $(CFLAGS) -fopenmp $< -o $@ $(LDLIBS)

# CUDA: por defecto exponencial rapida del hardware (__expf);
# la variante _precisa usa expf, la de la biblioteca de CUDA.
termo_cuda: termo_cuda.cu heat.h
	$(NVCC) $(NVFLAGS) $< -o $@
termo_cuda_precisa: termo_cuda.cu heat.h
	$(NVCC) $(NVFLAGS) -DEXP_PRECISA $< -o $@
termo_cuda_nofma: termo_cuda.cu heat.h
	$(NVCC) $(NVFLAGS) -DEXP_PRECISA -fmad=false $< -o $@
termo_cuda_d: termo_cuda.cu heat.h
	$(NVCC) $(NVFLAGS) -DUSA_DOUBLE $< -o $@

# Techos medidos para el roofline.
techo: techo.c
	$(CC) $(CFLAGS) -fopenmp $< -o $@ $(LDLIBS)
techo_gpu: techo_gpu.cu
	$(NVCC) $(NVFLAGS) $< -o $@

clean:
	rm -f $(CPU) $(MPI) $(CUDA) *.bin
