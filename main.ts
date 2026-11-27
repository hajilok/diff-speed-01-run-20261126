process.getBuiltinModule('node:v8').setFlagsFromString('--no-incremental-marking --liftoff-only --no-wasm-tier-up --no-maglev --no-opt');

const req = typeof require === 'function'
  ? require
  : process.getBuiltinModule('node:module').createRequire(process.argv[1]);

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

req('./engine.cjs').runCasesFile(`${INPUT_DIR}/cases.json`, `${OUTPUT_DIR}/answers.json`);
