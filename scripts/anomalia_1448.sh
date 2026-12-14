# Anomalia de N = 1448 (ejercicio 5): misma ejecucion con las mallas en mmap (normal)
# y en el heap (GLIBC_TUNABLES). Se ejecuta en WSL desde cualquier carpeta.
cd "/mnt/c/Users/abarr/Documents/QUINTODECARRERA/CAR/practicagrupo/CAR_Lab2_TermoHPC"
cat /sys/kernel/mm/transparent_hugepage/enabled
for n in 1440 1448; do
 printf "N=%s m0 normal   " $n; ./termo_sec $n 300 0 5 | grep minimo
 printf "N=%s m0 heap     " $n; GLIBC_TUNABLES=glibc.malloc.mmap_threshold=2000000000 ./termo_sec $n 300 0 5 | grep minimo
 printf "N=%s m1 normal   " $n; ./termo_sec $n 30 1 5 | grep minimo
 printf "N=%s m1 heap     " $n; GLIBC_TUNABLES=glibc.malloc.mmap_threshold=2000000000 ./termo_sec $n 30 1 5 | grep minimo
done
