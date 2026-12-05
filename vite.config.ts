import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function resolveSafeFile(baseDir: string, relPath: string): string | null {
    if (!relPath) return null;
    let decoded: string;
    try {
        decoded = decodeURIComponent(relPath);
    } catch {
        return null;
    }
    const cleanRel = decoded.replace(/^\/+/, '');
    if (!cleanRel) return null;
    const rootResolved = path.resolve(baseDir);
    const targetResolved = path.resolve(rootResolved, cleanRel);
    if (!targetResolved.startsWith(rootResolved + path.sep)) {
        return null;
    }
    try {
        return fs.existsSync(targetResolved) && fs.statSync(targetResolved).isFile()
            ? targetResolved
            : null;
    } catch {
        return null;
    }
}

function isHtmlNavigation(method: string | undefined, acceptHeader: string | undefined): boolean {
    if (method !== 'GET' && method !== 'HEAD') return false;
    return (acceptHeader ?? '').includes('text/html');
}

function isViteInternalPath(pathname: string, relPath: string): boolean {
    return (
        pathname.startsWith('/@') ||
        pathname.startsWith('/__') ||
        pathname.startsWith('/src/') ||
        pathname.startsWith('/node_modules/') ||
        relPath.startsWith('@') ||
        relPath.startsWith('__') ||
        relPath.startsWith('src/') ||
        relPath.startsWith('node_modules/')
    );
}

function notFoundFallbackPlugin(): Plugin {
    return {
        name: 'solar-system-404-fallback',
        configureServer(server) {
            const rootDir = server.config.root;
            const publicDir = server.config.publicDir;
            const base = server.config.base.endsWith('/')
                ? server.config.base
                : `${server.config.base}/`;
            const baseNoSlash = base.length > 1 ? base.slice(0, -1) : '/';
            const notFoundTemplatePath = path.resolve(rootDir, '404.html');

            server.middlewares.use(async (req, res, next) => {
                if (!req.url || !isHtmlNavigation(req.method, req.headers.accept)) {
                    return next();
                }

                const queryIdx = req.url.indexOf('?');
                const pathname = queryIdx === -1 ? req.url : req.url.slice(0, queryIdx);
                const query = queryIdx === -1 ? '' : req.url.slice(queryIdx);

                if (baseNoSlash !== '/' && pathname === baseNoSlash) {
                    res.statusCode = 302;
                    res.setHeader('Location', `${base}${query}`);
                    res.end();
                    return;
                }

                if (!pathname.startsWith(base)) {
                    return next();
                }

                const relPath = pathname.slice(base.length);
                if (
                    relPath === '' ||
                    relPath === 'index.html' ||
                    relPath === '404.html' ||
                    isViteInternalPath(pathname, relPath) ||
                    resolveSafeFile(publicDir, relPath)
                ) {
                    return next();
                }

                try {
                    const rawHtml = fs.readFileSync(notFoundTemplatePath, 'utf-8');
                    const html = await server.transformIndexHtml(req.url, rawHtml);
                    res.statusCode = 404;
                    res.setHeader('Content-Type', 'text/html; charset=utf-8');
                    res.end(req.method === 'HEAD' ? undefined : html);
                } catch (err) {
                    next(err);
                }
            });
        },
        configurePreviewServer(server) {
            const outDir = path.resolve(server.config.root, server.config.build.outDir);
            const base = server.config.base.endsWith('/')
                ? server.config.base
                : `${server.config.base}/`;
            const baseNoSlash = base.length > 1 ? base.slice(0, -1) : '/';
            const builtNotFoundPath = path.join(outDir, '404.html');

            server.middlewares.use((req, res, next) => {
                if (!req.url || !isHtmlNavigation(req.method, req.headers.accept)) {
                    return next();
                }

                const queryIdx = req.url.indexOf('?');
                const pathname = queryIdx === -1 ? req.url : req.url.slice(0, queryIdx);
                const query = queryIdx === -1 ? '' : req.url.slice(queryIdx);

                if (baseNoSlash !== '/' && pathname === baseNoSlash) {
                    res.statusCode = 302;
                    res.setHeader('Location', `${base}${query}`);
                    res.end();
                    return;
                }

                if (!pathname.startsWith(base)) {
                    return next();
                }

                const relPath = pathname.slice(base.length);
                if (
                    relPath === '' ||
                    relPath === 'index.html' ||
                    relPath === '404.html' ||
                    resolveSafeFile(outDir, relPath)
                ) {
                    return next();
                }

                if (!fs.existsSync(builtNotFoundPath)) {
                    return next();
                }

                try {
                    const html = fs.readFileSync(builtNotFoundPath, 'utf-8');
                    res.statusCode = 404;
                    res.setHeader('Content-Type', 'text/html; charset=utf-8');
                    res.end(req.method === 'HEAD' ? undefined : html);
                } catch (err) {
                    next(err);
                }
            });
        }
    };
}

export default defineConfig({
    base: '/solar-system-3d/',
    plugins: [notFoundFallbackPlugin()],
    optimizeDeps: {
        entries: ['index.html']
    },
    build: {
        chunkSizeWarningLimit: 600,
        rollupOptions: {
            input: {
                main: path.resolve(__dirname, 'index.html'),
                notFound: path.resolve(__dirname, '404.html')
            },
            output: {
                manualChunks(id) {
                    if (id.includes('node_modules/three/examples') || id.includes('node_modules/three/addons')) {
                        return 'three-addons';
                    }
                    if (id.includes('node_modules/three')) {
                        return 'three-core';
                    }
                }
            }
        }
    }
});
