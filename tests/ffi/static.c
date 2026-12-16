#include "lexsift.h"
#include <assert.h>

int main(void) {
    assert(lexsift_abi_version() == 1);
    LexsiftSlice term = {"abc", 3};
    LexsiftSlice text = {"A B C", 5};
    LexsiftEngine *engine = NULL;
    unsigned char found = 0;
    assert(lexsift_new(&term, 1, NULL, 0, 39, &engine).code == 0);
    assert(lexsift_contains(engine, text, &found).code == 0);
    assert(found == 1);
    lexsift_free(engine);
    return 0;
}
