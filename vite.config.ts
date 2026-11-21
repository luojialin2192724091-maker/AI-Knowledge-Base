import { defineConfig, loadEnv } from 'vite';
import path from 'path';

/**
 * Vite Configuration
 * 阶段 09: 动静分离 (Dynamic & Static Asset Separation & Optimization)
 */
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    root: '.',
    publicDir: 'public',
    server: {
      port: Number(env.VITE_PORT) || 5173,
      host: true,
      proxy: {
        '/api': {
          target: 'http://localhost:3000',
          changeOrigin: true
        },
        '/uploads': {
          target: 'http://localhost:3000',
          changeOrigin: true
        },
        '/storage': {
          target: 'http://localhost:3000',
          changeOrigin: true
        }
      }
    },
    resolve: {
      alias: {
        '@': path.resolve(process.cwd(), 'src'),
        '@assets': path.resolve(process.cwd(), 'src/assets'),
        '@styles': path.resolve(process.cwd(), 'src/assets/styles'),
        '@images': path.resolve(process.cwd(), 'src/assets/images'),
        '@utils': path.resolve(process.cwd(), 'src/utils'),
        '@api': path.resolve(process.cwd(), 'src/api'),
        '@mock': path.resolve(process.cwd(), 'src/mock'),
        '@types': path.resolve(process.cwd(), 'src/types')
      }
    },
    build: {
      outDir: 'dist',
      assetsDir: 'assets',
      sourcemap: mode === 'development',
      minify: 'esbuild',
      cssCodeSplit: true,
      rollupOptions: {
        input: {
          main: path.resolve(process.cwd(), 'index.html')
        },
        output: {
          // 静态资源文件名内容哈希，彻底规避浏览器缓存滞后
          entryFileNames: 'assets/js/[name].[hash].js',
          chunkFileNames: 'assets/js/[name].[hash].js',
          assetFileNames: (assetInfo) => {
            const name = assetInfo.name || '';
            if (/\.(css)$/i.test(name)) {
              return 'assets/css/[name].[hash][extname]';
            }
            if (/\.(png|jpe?g|gif|svg|webp|ico)$/i.test(name)) {
              return 'assets/img/[name].[hash][extname]';
            }
            if (/\.(woff2?|eot|ttf|otf)$/i.test(name)) {
              return 'assets/fonts/[name].[hash][extname]';
            }
            return 'assets/[name].[hash][extname]';
          },
          // 独立代码分包 (manualChunks)，避免首屏体积过大
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('marked')) {
                return 'vendor-marked';
              }
              if (id.includes('pdf-parse') || id.includes('pdfjs')) {
                return 'vendor-pdf';
              }
              return 'vendor-libs';
            }
          }
        }
      }
    }
  };
});
