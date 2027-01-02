// Stellt die Uhr für vergleich.py. Bauen: cc -shared -fPIC -O2 -o uhr.so uhr.c -ldl
#define _GNU_SOURCE
#include <dlfcn.h>
#include <sys/time.h>
#include <time.h>

static long long fixed_ms = 0;
static int (*real)(clockid_t, struct timespec *);

void stelle_uhr(long long ms) { fixed_ms = ms; }

int clock_gettime(clockid_t id, struct timespec *t) {
    if (!real) real = dlsym(RTLD_NEXT, "clock_gettime");
    if (id != CLOCK_REALTIME || !fixed_ms) return real(id, t);
    t->tv_sec = fixed_ms / 1000;
    t->tv_nsec = (fixed_ms % 1000) * 1000000;
    return 0;
}

time_t time(time_t *out) {
    struct timespec t;
    clock_gettime(CLOCK_REALTIME, &t);
    if (out) *out = t.tv_sec;
    return t.tv_sec;
}
