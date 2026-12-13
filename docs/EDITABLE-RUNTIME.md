# Editable V3 runtime

The complete runtime lives under source-import/dist, preserving every original module, stylesheet, modular HTML file and runtime asset. All 23 hashes matched the recovered local originals. The standalone dist/index.html remains unchanged. Five original customer regression test files are under source-import/tests; account/admin and integrity tests are under tests.

From repository root, run npm run customer:dev -- --host 127.0.0.1 or npm run verify. The latter runs all tests, checks the source, packages the preview and compares bytes against the checked-in standalone file.

The original recovery baseline had 61 passing tests. Current counts, online builds and deployment gates are recorded in TEST-RESULTS.md and CURRENT-STATE.md. Do not replay applied migrations.
