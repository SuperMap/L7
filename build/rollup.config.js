import path from 'path';
import alias from '@rollup/plugin-alias';
import json from '@rollup/plugin-json';
import resolve from '@rollup/plugin-node-resolve';
import commonjs from '@rollup/plugin-commonjs';
import { terser } from 'rollup-plugin-terser';
import analyze from 'rollup-plugin-analyzer';
import babel from 'rollup-plugin-babel';
import glsl from './rollup-plugin-glsl';
import inlineWorker from './rollup-plugin-inline-worker';
import postcss from 'rollup-plugin-postcss';
import url from 'postcss-url';
// const { visualizer } = require('rollup-plugin-visualizer');
import banner from './banner';

const { BUILD, MINIFY, TYPE } = process.env;
const minified = MINIFY === 'true';
const production = BUILD === 'production';
const outputFile = !production
  ? 'packages/l7/dist/l7-dev.js'
  : minified
  ? 'packages/l7/dist/l7.js'
  : 'packages/l7/dist/l7-dev.js';

function resolveFile(filePath) {
  return path.join(__dirname, '..', filePath);
}

// 构建日志中有两类不反映真实问题的提示，这里定向收敛，其余信息照常输出。
const SUPPRESSED_WARNING_CODES = new Set([
  // 第三方包（如 web-worker-helper）的 TS 编译产物使用顶层 `this && this.__assign`
  // 辅助函数，在 ESM 中 this 为 undefined 时正好回退到 Object.assign，行为正确，
  // rollup 只是提示它做了重写。
  'THIS_IS_UNDEFINED',
  // node_modules（inversify）与 packages/maps 中既有的循环引用，属于提示级信息。
  'CIRCULAR_DEPENDENCY',
]);
const suppressedWarningCounts = new Map();

function onwarn(warning, warn) {
  if (SUPPRESSED_WARNING_CODES.has(warning.code)) {
    suppressedWarningCounts.set(
      warning.code,
      (suppressedWarningCounts.get(warning.code) || 0) + 1,
    );
    return;
  }
  warn(warning);
}

// babel-plugin-lodash@3.3.4 内置的 @babel/types 会把 isModuleDeclaration 的弃用提示
// 连同调用栈一起 console.warn 出来。该 API 目前仍可正常工作，构建结果不受影响，
// 这里只保留一行说明，避免堆栈淹没日志。
const BABEL_TYPES_DEPRECATION = /has been deprecated, please migrate to `isImportOrExportDeclaration`/;

function silenceBabelTypesDeprecation() {
  const originalWarn = console.warn;
  let reported = false;
  console.warn = (...args) => {
    if (typeof args[0] === 'string' && BABEL_TYPES_DEPRECATION.test(args[0])) {
      if (!reported) {
        reported = true;
        originalWarn.apply(console, [
          '[babel] 已忽略 babel-plugin-lodash 内部 @babel/types 的 isModuleDeclaration 弃用提示（不影响构建）',
        ]);
      }
      return;
    }
    originalWarn.apply(console, args);
  };
  return () => {
    console.warn = originalWarn;
  };
}

// 在构建期间收敛日志噪音，写盘后恢复 console 并汇报被忽略的告警数量。
function buildLogNoise() {
  let restoreConsoleWarn = null;
  return {
    name: 'build-log-noise',
    options() {
      restoreConsoleWarn = silenceBabelTypesDeprecation();
    },
    writeBundle() {
      if (restoreConsoleWarn) {
        restoreConsoleWarn();
        restoreConsoleWarn = null;
      }
      for (const [code, count] of suppressedWarningCounts) {
        console.log(`[rollup] 已忽略 ${count} 条 ${code} 告警`);
      }
    },
  };
}

module.exports = [
  {
    input: resolveFile(`build/bundle-${TYPE}.ts`),
    output: {
      file: resolveFile(`${TYPE}gl-l7-render/dist/index.js`),
      format: 'umd',
      name: `L7`,
      globals: {
        [`${TYPE}-gl`]: `${TYPE}gl`,
      },
      sourcemap: !production,
      banner,
    },
    external: [`${TYPE}-gl`],
    onwarn,
    treeshake: minified,
    plugins: [
      alias({
        resolve: ['.tsx', '.ts'],
        entries: [
          {
            find: /^@antv\/l7-maps\/src\/(.*)\/index/,
            replacement: resolveFile('packages/maps/src/$1/index'),
          },
          {
            find: /^@antv\/l7-maps\/src\/utils\/(.*)/,
            replacement: resolveFile('packages/maps/src/utils/$1'),
          },
          {
            find: /^@antv\/l7-(.*)/,
            replacement: resolveFile('packages/$1/src'),
          },
          {
            find: /^@antv\/l7$/,
            replacement: resolveFile('packages/l7/src'),
          },
        ],
      }),
      resolve({
        browser: true,
        preferBuiltins: false,
        extensions: ['.js', '.ts'],
      }),
      glsl(['**/*.glsl'], false),
      inlineWorker(['**/*.worker.js']),
      json(),
      postcss({
        extract: false,
        plugins: [url({ url: 'inline' })],
      }),
      // @see https://github.com/rollup/rollup-plugin-node-resolve#using-with-rollup-plugin-commonjs
      commonjs({
        namedExports: {
          eventemitter3: ['EventEmitter'],
          // inversify: [ 'inject', 'injectable', 'postConstruct', 'Container', 'decorate', 'interfaces' ],
          // @see https://github.com/rollup/rollup-plugin-commonjs/issues/266
          lodash: [
            'isNil',
            'uniq',
            'clamp',
            'isObject',
            'isFunction',
            'cloneDeep',
            'isString',
            'isNumber',
            'isPlainObject',
            'merge',
            'throttle'
          ],
        },
        dynamicRequireTargets: [
          'node_modules/inversify/lib/syntax/binding_{on,when}_syntax.js',
        ],
      }),
      babel({
        extensions: ['.js', '.ts']
      }),
      // terser(),
      minified ? terser() : false,
      analyze({
        summaryOnly: true,
        limit: 20,
      }),
      buildLogNoise(),
      // visualizer({
      //   open: true, // 注意这里要设置为true，否则无效
      //   gzipSize: true, // 分析图生成的文件名
      //   brotliSize: true, // 收集 brotli 大小并将其显示
      //   filename: 'stats.html', // 分析图生成的文件名
      // }),
    ],
  },
];
