# Editable V3 runtime

The complete runtime lives under source-import/dist, preserving every original module, stylesheet, modular HTML file and runtime asset. All 23 hashes matched the recovered local originals. The standalone dist/index.html remains unchanged. Five original customer regression test files are under source-import/tests; account/admin and integrity tests are under tests.

From repository root, run npm run customer:dev -- --host 127.0.0.1 or npm run verify. The latter runs all tests, checks the source, packages the preview and compares bytes against the checked-in standalone file.

61 tests passed locally in the Git-hash-matched branch layout. Hosted CI has not run. Applied staging migration SQL is archived under supabase/migrations; do not replay it on the existing project. Live auth, online match acceptance, integrated customer account, secure admin backend and deployment are still gated. No monetary features or paid resources.
