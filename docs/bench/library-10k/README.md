# 10,000-book benchmark

Throwaway scripts behind DECISIONS.md, "10,000 books". Not part of the app.

- Database: `python docs/bench/library-10k/sqlite_bench.py`
- Screen: `npx vite build -c docs/bench/library-10k/vite.config.ts`, then put 20
  cover images named `0.jpg` to `19.jpg` in `dist-bench/bench-covers/`, run
  `npx vite preview -c docs/bench/library-10k/vite.config.ts`, open
  `/docs/bench/library-10k/index.html` and run `await bench()` in the console.
  `?n=1000` changes the size, `?cv=1` adds `content-visibility`. Delete
  `dist-bench` afterwards.

The CPU slowdown was set through Chrome DevTools (rate 4).
